import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export const COVER_INSTRUMENTS = [
  'Guitarra eléctrica',
  'Guitarra acústica',
  'Piano',
  'Violín / Cuerdas',
  'Bajo',
  'Batería / Percusión',
  'Voz / Coro',
  'Sintetizador / Orquesta',
  'Otro instrumento',
] as const;

export type CoverInstrument = (typeof COVER_INSTRUMENTS)[number];

export const ALLOWED_AUDIO_MIMES = [
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/flac',
] as const;

export const MAX_TITLE_LENGTH = 80;
export const MAX_NOTES_LENGTH = 280;
export const MAX_URL_LENGTH = 300;
export const MAX_AUTHOR_LENGTH = 60;
export const MAX_CHUNKS = 18;
export const CHUNK_CHAR_SIZE = 240000;
export const MAX_AUDIO_BYTES = 3_100_000; // ~3.1 MB binary -> ~4.13M base64 chars -> <= 18 chunks

export interface CoverRecord {
  id: string;
  bossId: string;
  title: string;
  instrument: CoverInstrument;
  authorUid: string;
  authorName: string;
  bpm: number;
  notes: string;
  audioSource: 'upload' | 'external';
  externalUrl: string;
  mimeType: string;
  chunkCount: number;
  durationSec: number;
  likesCount: number;
  visibility: 'public';
  createdAtMs: number;
}

export interface CreateUploadCoverInput {
  bossId: string;
  title: string;
  instrument: CoverInstrument;
  authorName: string;
  bpm: number;
  notes: string;
  audioBlob: Blob;
  durationSec: number;
}

export interface CreateExternalCoverInput {
  bossId: string;
  title: string;
  instrument: CoverInstrument;
  authorName: string;
  bpm: number;
  notes: string;
  externalUrl: string;
  durationSec?: number;
}

const audioUrlCache = new Map<string, string>();

export function normalizeAudioMime(rawType: string, filename?: string): string {
  const clean = rawType.split(';')[0].trim().toLowerCase();
  if (clean === 'audio/mp3') return 'audio/mpeg';
  if (clean === 'audio/x-m4a' || clean === 'audio/m4a') return 'audio/mp4';
  if (clean === 'audio/x-wav' || clean === 'audio/wave') return 'audio/wav';
  if (clean === 'video/webm') return 'audio/webm';
  if ((ALLOWED_AUDIO_MIMES as readonly string[]).includes(clean)) return clean;

  if (filename) {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
    if (lower.endsWith('.webm')) return 'audio/webm';
    if (lower.endsWith('.aac')) return 'audio/aac';
    if (lower.endsWith('.flac')) return 'audio/flac';
  }
  return '';
}

export function validateHttpsUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  if (!/^https:\/\/[a-zA-Z0-9._\-/:?=&%+#~@]+$/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        const v = parsed.searchParams.get('v') || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function generateCoverId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `cov_${Date.now()}_${rand}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function docToCover(id: string, data: Record<string, unknown>): CoverRecord {
  const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
  return {
    id,
    bossId: String(data.bossId ?? ''),
    title: String(data.title ?? ''),
    instrument: (data.instrument as CoverInstrument) ?? 'Otro instrumento',
    authorUid: String(data.authorUid ?? ''),
    authorName: String(data.authorName ?? 'Jugador anónimo'),
    bpm: Number(data.bpm ?? 112),
    notes: String(data.notes ?? ''),
    audioSource: data.audioSource === 'external' ? 'external' : 'upload',
    externalUrl: String(data.externalUrl ?? ''),
    mimeType: String(data.mimeType ?? ''),
    chunkCount: Number(data.chunkCount ?? 0),
    durationSec: Number(data.durationSec ?? 0),
    likesCount: Number(data.likesCount ?? 0),
    visibility: 'public',
    createdAtMs: ts,
  };
}

export async function fetchPublicCovers(): Promise<CoverRecord[]> {
  const path = 'covers';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(60)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => docToCover(d.id, d.data() as Record<string, unknown>));
    return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserLikedCoverIds(
  coverIds: string[],
  userId: string
): Promise<Set<string>> {
  const liked = new Set<string>();
  if (!userId || coverIds.length === 0) return liked;
  await Promise.all(
    coverIds.slice(0, 30).map(async (coverId) => {
      const path = `covers/${coverId}/likes/${userId}`;
      try {
        const snap = await getDoc(doc(db, 'covers', coverId, 'likes', userId));
        if (snap.exists()) liked.add(coverId);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return liked;
}

export async function publishUploadedCover(input: CreateUploadCoverInput): Promise<CoverRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Debes iniciar sesión con Google para subir un cover.');

  const title = input.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (title.length < 2) throw new Error('El título debe tener al menos 2 caracteres.');

  const authorName = (input.authorName.trim() || user.displayName || 'Ceniza anónima').slice(
    0,
    MAX_AUTHOR_LENGTH
  );
  const notes = input.notes.trim().slice(0, MAX_NOTES_LENGTH);
  const bpm = Math.max(30, Math.min(300, Math.round(input.bpm)));
  const durationSec = Math.max(0, Math.min(600, Math.round(input.durationSec)));

  if (input.audioBlob.size === 0 || input.audioBlob.size > MAX_AUDIO_BYTES) {
    throw new Error('El archivo de audio supera el límite de 3 MB.');
  }

  const fileName = input.audioBlob instanceof File ? input.audioBlob.name : undefined;
  const mimeType = normalizeAudioMime(input.audioBlob.type, fileName);
  if (!mimeType) {
    throw new Error('Formato de audio no compatible. Usa MP3, WAV, OGG, M4A o WebM.');
  }

  const buffer = await input.audioBlob.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
    chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
  }

  if (chunks.length === 0 || chunks.length > MAX_CHUNKS) {
    throw new Error('El audio excede el tamaño máximo permitido.');
  }

  const coverId = generateCoverId();
  const coverPath = `covers/${coverId}`;
  const coverRef = doc(db, 'covers', coverId);

  try {
    await setDoc(coverRef, {
      bossId: input.bossId,
      title,
      instrument: input.instrument,
      authorUid: user.uid,
      authorName,
      bpm,
      notes,
      audioSource: 'upload',
      externalUrl: '',
      mimeType,
      chunkCount: chunks.length,
      durationSec,
      likesCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, coverPath);
  }

  try {
    const batch = writeBatch(db);
    chunks.forEach((chunkData, idx) => {
      const chunkRef = doc(db, 'covers', coverId, 'audioChunks', String(idx));
      batch.set(chunkRef, {
        coverId,
        authorUid: user.uid,
        index: idx,
        data: chunkData,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    // Roll back parent cover document if chunk batch fails
    await deleteDoc(coverRef).catch(() => {});
    handleFirestoreError(error, OperationType.CREATE, `${coverPath}/audioChunks`);
  }

  return {
    id: coverId,
    bossId: input.bossId,
    title,
    instrument: input.instrument,
    authorUid: user.uid,
    authorName,
    bpm,
    notes,
    audioSource: 'upload',
    externalUrl: '',
    mimeType,
    chunkCount: chunks.length,
    durationSec,
    likesCount: 0,
    visibility: 'public',
    createdAtMs: Date.now(),
  };
}

export async function publishExternalCover(input: CreateExternalCoverInput): Promise<CoverRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Debes iniciar sesión con Google para compartir un cover.');

  const title = input.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (title.length < 2) throw new Error('El título debe tener al menos 2 caracteres.');

  const validUrl = validateHttpsUrl(input.externalUrl);
  if (!validUrl) {
    throw new Error('Introduce una URL válida que empiece por https:// (sin espacios).');
  }

  const authorName = (input.authorName.trim() || user.displayName || 'Ceniza anónima').slice(
    0,
    MAX_AUTHOR_LENGTH
  );
  const notes = input.notes.trim().slice(0, MAX_NOTES_LENGTH);
  const bpm = Math.max(30, Math.min(300, Math.round(input.bpm)));
  const durationSec = Math.max(0, Math.min(600, Math.round(input.durationSec ?? 0)));

  const coverId = generateCoverId();
  const coverPath = `covers/${coverId}`;
  try {
    await setDoc(doc(db, 'covers', coverId), {
      bossId: input.bossId,
      title,
      instrument: input.instrument,
      authorUid: user.uid,
      authorName,
      bpm,
      notes,
      audioSource: 'external',
      externalUrl: validUrl,
      mimeType: '',
      chunkCount: 0,
      durationSec,
      likesCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, coverPath);
  }

  return {
    id: coverId,
    bossId: input.bossId,
    title,
    instrument: input.instrument,
    authorUid: user.uid,
    authorName,
    bpm,
    notes,
    audioSource: 'external',
    externalUrl: validUrl,
    mimeType: '',
    chunkCount: 0,
    durationSec,
    likesCount: 0,
    visibility: 'public',
    createdAtMs: Date.now(),
  };
}

export async function loadCoverAudioUrl(coverId: string, mimeType: string): Promise<string> {
  const cached = audioUrlCache.get(coverId);
  if (cached) return cached;

  const path = `covers/${coverId}/audioChunks`;
  try {
    const q = query(
      collection(db, 'covers', coverId, 'audioChunks'),
      orderBy('index', 'asc'),
      limit(MAX_CHUNKS)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('No se encontraron los fragmentos de audio de este cover.');
    }

    const sorted = snap.docs
      .map((d) => d.data() as { index: number; data: string })
      .sort((a, b) => a.index - b.index);
    const fullBase64 = sorted.map((c) => c.data).join('');
    const blob = base64ToBlob(fullBase64, mimeType || 'audio/webm');
    const url = URL.createObjectURL(blob);
    audioUrlCache.set(coverId, url);
    return url;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleCoverLike(
  coverId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión con Google para dar aplausos.');

  const coverRef = doc(db, 'covers', coverId);
  const likeRef = doc(db, 'covers', coverId, 'likes', user.uid);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(coverRef, { likesCount: increment(-1) });
  } else {
    batch.set(likeRef, {
      coverId,
      userId: user.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(coverRef, { likesCount: increment(1) });
  }

  try {
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `covers/${coverId}/likes/${user.uid}`);
  }
}

export async function deleteCoverById(cover: CoverRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== cover.authorUid) {
    throw new Error('Solo el autor puede eliminar este cover.');
  }

  const path = `covers/${cover.id}`;
  try {
    if (cover.audioSource === 'upload' && cover.chunkCount > 0) {
      const chunksSnap = await getDocs(
        query(collection(db, 'covers', cover.id, 'audioChunks'), limit(MAX_CHUNKS))
      );
      if (!chunksSnap.empty) {
        const batch = writeBatch(db);
        chunksSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'covers', cover.id));
    const cachedUrl = audioUrlCache.get(cover.id);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      audioUrlCache.delete(cover.id);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

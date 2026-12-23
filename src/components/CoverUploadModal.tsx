import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Mic, Square, Upload, X } from 'lucide-react';
import { BOSSES } from '../data/bosses';
import { User } from '../firebase';
import {
  COVER_INSTRUMENTS,
  CoverInstrument,
  CoverRecord,
  MAX_AUDIO_BYTES,
  MAX_AUTHOR_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
  normalizeAudioMime,
  publishExternalCover,
  publishUploadedCover,
  validateHttpsUrl,
} from '../services/coversService';
import { SoulSelect, SoulSelectOption } from './SoulSelect';

interface CoverUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultBossId?: string;
  user: User | null;
  onSignIn: () => Promise<void>;
  onPublished: (cover: CoverRecord) => void;
}

type InputMode = 'file' | 'record' | 'link';

export const CoverUploadModal: React.FC<CoverUploadModalProps> = ({
  isOpen,
  onClose,
  defaultBossId,
  user,
  onSignIn,
  onPublished,
}) => {
  const initialBoss = BOSSES.find((b) => b.id === defaultBossId) ?? BOSSES[0];

  const [bossId, setBossId] = useState(initialBoss.id);
  const [instrument, setInstrument] = useState<CoverInstrument>('Guitarra eléctrica');

  const bossOptions = useMemo<SoulSelectOption<string>[]>(
    () =>
      BOSSES.map((b) => ({
        value: b.id,
        label: `#${b.dexNumber} ${b.name}`,
      })),
    []
  );

  const instrumentOptions = useMemo<SoulSelectOption<CoverInstrument>[]>(
    () => COVER_INSTRUMENTS.map((inst) => ({ value: inst, label: inst })),
    []
  );
  const [title, setTitle] = useState('');
  const [authorName, setAuthorName] = useState(user?.displayName || '');
  const [bpm, setBpm] = useState<number>(initialBoss.phases[0].bpm);
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState<InputMode>('file');

  // File / Recording state
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [fileName, setFileName] = useState('');

  // Mic recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  // Link state
  const [externalUrl, setExternalUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (defaultBossId) {
      const found = BOSSES.find((b) => b.id === defaultBossId);
      if (found) {
        setBossId(found.id);
        setBpm(found.phases[0].bpm);
      }
    }
  }, [defaultBossId]);

  useEffect(() => {
    if (user?.displayName && !authorName) {
      setAuthorName(user.displayName.slice(0, MAX_AUTHOR_LENGTH));
    }
  }, [user, authorName]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const clearAudioSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setAudioBlob(null);
    setPreviewUrl(null);
    setDurationSec(0);
    setFileName('');
  };

  const handleBossChange = (nextId: string) => {
    setBossId(nextId);
    const found = BOSSES.find((b) => b.id === nextId);
    if (found) setBpm(found.phases[0].bpm);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_AUDIO_BYTES) {
      setErrorMsg('El archivo supera el máximo permitido de 3 MB.');
      return;
    }

    const mime = normalizeAudioMime(file.type, file.name);
    if (!mime) {
      setErrorMsg('Formato no soportado. Usa MP3, WAV, OGG, M4A, AAC, FLAC o WebM.');
      return;
    }

    clearAudioSelection();
    const url = URL.createObjectURL(file);
    setAudioBlob(file);
    setPreviewUrl(url);
    setFileName(file.name);

    const probe = new Audio(url);
    probe.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(probe.duration)) {
        setDurationSec(Math.round(probe.duration));
      }
    });
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Tu navegador no admite grabación directa por micrófono.');
      return;
    }

    try {
      clearAudioSelection();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const rawMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: rawMime.split(';')[0] });
        if (blob.size > MAX_AUDIO_BYTES) {
          setErrorMsg('La grabación superó los 3 MB. Graba un fragmento más corto.');
          return;
        }
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setPreviewUrl(url);
        setFileName('Grabación en vivo');
        setDurationSec(recordSeconds);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s + 1 >= 180) {
            stopRecording();
            return 180;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg('No se pudo acceder al micrófono. Revisa los permisos del navegador.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      setErrorMsg('Debes iniciar sesión con Google antes de publicar.');
      return;
    }

    if (title.trim().length < 2) {
      setErrorMsg('Escribe un título de al menos 2 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      let created: CoverRecord;
      if (mode === 'link') {
        const valid = validateHttpsUrl(externalUrl);
        if (!valid) {
          throw new Error('Introduce un enlace HTTPS válido (por ejemplo de YouTube o SoundCloud).');
        }
        created = await publishExternalCover({
          bossId,
          title,
          instrument,
          authorName,
          bpm,
          notes,
          externalUrl: valid,
        });
      } else {
        if (!audioBlob) {
          throw new Error(
            mode === 'record'
              ? 'Graba primero un fragmento de audio con tu micrófono.'
              : 'Selecciona un archivo de audio antes de publicar.'
          );
        }
        created = await publishUploadedCover({
          bossId,
          title,
          instrument,
          authorName,
          bpm,
          notes,
          audioBlob,
          durationSec,
        });
      }

      clearAudioSelection();
      setTitle('');
      setNotes('');
      setExternalUrl('');
      onPublished(created);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo publicar el cover.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2C2620] bg-[#151311] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#241F1B] pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#EDE7DC]">
              Compartir cover con la comunidad
            </h2>
            <p className="mt-1 text-xs text-[#9D9488]">
              Sube tu interpretación en guitarra, piano o cualquier instrumento para que otros jugadores la escuchen.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9D9488] hover:bg-[#211D1A] hover:text-[#EDE7DC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!user ? (
          <div className="mt-6 rounded-xl border border-[#2A241F] bg-[#12100E] p-6 text-center">
            <p className="text-sm text-[#C5BDB1]">
              Inicia sesión con tu cuenta de Google para publicar covers y gestionar tus grabaciones.
            </p>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#C89B54] px-5 py-2.5 text-sm font-semibold text-[#0B0A09] hover:bg-[#D8AD68]"
            >
              Iniciar sesión con Google
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="cover-boss" className="block text-xs font-medium text-[#C5BDB1]">
                  Jefe / Tema original
                </label>
                <SoulSelect
                  id="cover-boss"
                  ariaLabel="Jefe / Tema original"
                  menuAriaLabel="Elegir jefe"
                  value={bossId}
                  onChange={handleBossChange}
                  options={bossOptions}
                  className="mt-1.5 w-full"
                  buttonClassName="min-h-[42px] text-sm"
                  surfaceClassName="bg-[#110F0D] hover:bg-[#191613]"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="cover-instrument" className="block text-xs font-medium text-[#C5BDB1]">
                  Instrumento principal
                </label>
                <SoulSelect
                  id="cover-instrument"
                  ariaLabel="Instrumento principal"
                  menuAriaLabel="Elegir instrumento"
                  value={instrument}
                  onChange={setInstrument}
                  options={instrumentOptions}
                  className="mt-1.5 w-full"
                  buttonClassName="min-h-[42px] text-sm"
                  surfaceClassName="bg-[#110F0D] hover:bg-[#191613]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="cover-title" className="block text-xs font-medium text-[#C5BDB1]">
                  Título de tu cover
                </label>
                <input
                  id="cover-title"
                  type="text"
                  required
                  maxLength={MAX_TITLE_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Gwyn en guitarra fingerstyle (Drop D)"
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2A241F] bg-[#110F0D] px-3 text-sm text-[#EDE7DC] placeholder-[#6F675E] focus:border-[#C89B54] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cover-bpm" className="block text-xs font-medium text-[#C5BDB1]">
                  BPM interpretado
                </label>
                <input
                  id="cover-bpm"
                  type="number"
                  min={30}
                  max={300}
                  required
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2A241F] bg-[#110F0D] px-3 font-mono text-sm tabular-nums text-[#EDE7DC] focus:border-[#C89B54] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cover-author" className="block text-xs font-medium text-[#C5BDB1]">
                Nombre o alias público
              </label>
              <input
                id="cover-author"
                type="text"
                required
                maxLength={MAX_AUTHOR_LENGTH}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2A241F] bg-[#110F0D] px-3 text-sm text-[#EDE7DC] focus:border-[#C89B54] focus:outline-none"
              />
            </div>

            {/* Source Mode Tabs */}
            <div>
              <span className="block text-xs font-medium text-[#C5BDB1]">
                Fuente del cover
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg border border-[#26211D] bg-[#110F0D] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('file');
                    setErrorMsg(null);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors ${
                    mode === 'file'
                      ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                      : 'text-[#9D9488] hover:text-[#EDE7DC]'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Subir audio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('record');
                    setErrorMsg(null);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors ${
                    mode === 'record'
                      ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                      : 'text-[#9D9488] hover:text-[#EDE7DC]'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Grabar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('link');
                    setErrorMsg(null);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors ${
                    mode === 'link'
                      ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                      : 'text-[#9D9488] hover:text-[#EDE7DC]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Enlace
                </button>
              </div>
            </div>

            {mode === 'file' && (
              <div className="rounded-xl border border-dashed border-[#342D26] bg-[#110F0D] p-4">
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 text-center">
                  <Upload className="h-5 w-5 text-[#C89B54]" aria-hidden="true" />
                  <span className="text-xs font-medium text-[#EDE7DC]">
                    {fileName || 'Selecciona un archivo MP3, WAV, OGG, M4A o WebM (máx. 3 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm,.flac,.aac"
                    onChange={handleFilePick}
                    className="sr-only"
                  />
                </label>
                {previewUrl && (
                  <audio controls src={previewUrl} className="mt-3 w-full h-9" />
                )}
              </div>
            )}

            {mode === 'record' && (
              <div className="rounded-xl border border-[#2A241F] bg-[#110F0D] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#C5BDB1]">
                    {isRecording ? (
                      <span className="font-mono font-semibold text-[#D95338]">
                        Grabando · {recordSeconds}s / 180s
                      </span>
                    ) : (
                      <span>Graba directamente tu instrumento desde el micrófono</span>
                    )}
                  </div>
                  {isRecording ? (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D95338] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      Detener
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startRecording()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#C89B54]/60 bg-[#1B1713] px-3.5 py-1.5 text-xs font-semibold text-[#C89B54] hover:border-[#C89B54]"
                    >
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      Iniciar grabación
                    </button>
                  )}
                </div>
                {previewUrl && (
                  <audio controls src={previewUrl} className="mt-3 w-full h-9" />
                )}
              </div>
            )}

            {mode === 'link' && (
              <div>
                <label htmlFor="cover-url" className="block text-xs font-medium text-[#C5BDB1]">
                  Enlace HTTPS (YouTube, SoundCloud o audio directo)
                </label>
                <input
                  id="cover-url"
                  type="url"
                  maxLength={MAX_URL_LENGTH}
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2A241F] bg-[#110F0D] px-3 text-sm text-[#EDE7DC] placeholder-[#6F675E] focus:border-[#C89B54] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="cover-notes" className="block text-xs font-medium text-[#C5BDB1]">
                Notas o afinación (opcional)
              </label>
              <textarea
                id="cover-notes"
                rows={2}
                maxLength={MAX_NOTES_LENGTH}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Afinación, tono o detalle de cómo seguiste el compás del boss..."
                className="mt-1.5 w-full rounded-lg border border-[#2A241F] bg-[#110F0D] p-3 text-sm text-[#EDE7DC] placeholder-[#6F675E] focus:border-[#C89B54] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-[#D95338]/50 bg-[#D95338]/10 px-3.5 py-2.5 text-xs text-[#F2B89B]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-[#241F1B] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-lg border border-[#2D2722] px-4 py-2 text-xs font-medium text-[#9D9488] hover:text-[#EDE7DC]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || isRecording}
                className="min-h-[42px] rounded-lg bg-[#C89B54] px-5 py-2 text-xs font-semibold text-[#0B0A09] transition-colors hover:bg-[#D8AD68] disabled:opacity-50"
              >
                {submitting ? 'Publicando...' : 'Publicar cover'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

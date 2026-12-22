import React, { useState } from 'react';
import { ExternalLink, Heart, Loader2, Play, Trash2 } from 'lucide-react';
import { BOSSES } from '../data/bosses';
import { bossSynth } from '../audio/bossSynthEngine';
import {
  CoverRecord,
  extractYouTubeVideoId,
  loadCoverAudioUrl,
} from '../services/coversService';

interface CoverCardProps {
  cover: CoverRecord;
  currentUserId: string | null;
  isLiked: boolean;
  onToggleLike: (cover: CoverRecord) => Promise<void>;
  onDelete: (cover: CoverRecord) => Promise<void>;
  onJumpToBoss?: (bossId: string) => void;
}

export const CoverCard: React.FC<CoverCardProps> = ({
  cover,
  currentUserId,
  isLiked,
  onToggleLike,
  onDelete,
  onJumpToBoss,
}) => {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [showYoutubeEmbed, setShowYoutubeEmbed] = useState(false);
  const [busyLike, setBusyLike] = useState(false);
  const [busyDelete, setBusyDelete] = useState(false);

  const boss = BOSSES.find((b) => b.id === cover.bossId);
  const youtubeId =
    cover.audioSource === 'external' ? extractYouTubeVideoId(cover.externalUrl) : null;
  const isOwner = Boolean(currentUserId && currentUserId === cover.authorUid);

  const handleLoadAndPlay = async () => {
    setAudioError(null);
    setLoadingAudio(true);
    try {
      bossSynth.stop();
      const url = await loadCoverAudioUrl(cover.id, cover.mimeType);
      setAudioUrl(url);
    } catch {
      setAudioError('No se pudo cargar el audio de este cover.');
    } finally {
      setLoadingAudio(false);
    }
  };

  const handleLikeClick = async () => {
    if (busyLike) return;
    setBusyLike(true);
    try {
      await onToggleLike(cover);
    } finally {
      setBusyLike(false);
    }
  };

  const handleDeleteClick = async () => {
    if (busyDelete) return;
    setBusyDelete(true);
    try {
      await onDelete(cover);
    } finally {
      setBusyDelete(false);
    }
  };

  const dateLabel = new Date(cover.createdAtMs).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });

  return (
    <div className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-[#26211D] bg-[#151311] p-4 sm:p-5">
      <div className="min-w-0">
        {/* Zero-Pill metadata row */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9D9488]">
          <span className="font-medium text-[#C89B54]">{cover.instrument}</span>
          <span aria-hidden="true">·</span>
          {boss && onJumpToBoss ? (
            <button
              type="button"
              onClick={() => onJumpToBoss(boss.id)}
              className="hover:text-[#EDE7DC] underline-offset-2 hover:underline text-left break-words"
            >
              {boss.name}
            </button>
          ) : (
            <span className="break-words">{boss?.name ?? cover.bossId}</span>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{cover.bpm} BPM</span>
        </div>

        <h3 className="mt-1.5 font-display text-base font-semibold text-[#EDE7DC] break-words">
          {cover.title}
        </h3>

        <p className="mt-1 text-xs text-[#8D8478] break-words">
          Por {cover.authorName} · {dateLabel}
          {cover.durationSec > 0 ? ` · ${cover.durationSec}s` : ''}
        </p>

        {cover.notes && (
          <p className="mt-2.5 text-xs leading-relaxed text-[#B4ABA0] break-words">{cover.notes}</p>
        )}
      </div>

      {/* Audio Playback Area */}
      <div className="space-y-3 border-t border-[#231E1A] pt-3.5">
        {cover.audioSource === 'upload' ? (
          audioUrl ? (
            <audio
              controls
              autoPlay
              onPlay={() => bossSynth.stop()}
              src={audioUrl}
              className="h-9 w-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => void handleLoadAndPlay()}
              disabled={loadingAudio}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#322B24] bg-[#1A1714] px-4 py-2 text-xs font-semibold text-[#EDE7DC] transition-colors hover:border-[#C89B54]"
            >
              {loadingAudio ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C89B54]" aria-hidden="true" />
                  Cargando audio...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
                  Reproducir cover
                </>
              )}
            </button>
          )
        ) : youtubeId ? (
          <div className="space-y-2">
            {showYoutubeEmbed ? (
              <div className="aspect-video w-full overflow-hidden rounded-lg border border-[#2A241F] bg-black">
                <iframe
                  title={cover.title}
                  src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  bossSynth.stop();
                  setShowYoutubeEmbed(true);
                }}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#322B24] bg-[#1A1714] px-4 py-2 text-xs font-semibold text-[#EDE7DC] transition-colors hover:border-[#C89B54]"
              >
                <Play className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
                Reproducir vídeo en SoulDex
              </button>
            )}
          </div>
        ) : (
          <a
            href={cover.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#322B24] bg-[#1A1714] px-4 py-2 text-xs font-semibold text-[#EDE7DC] transition-colors hover:border-[#C89B54]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
            Abrir cover externo
          </a>
        )}

        {audioError && <p className="text-xs text-[#EB8570]">{audioError}</p>}

        {/* Footer Actions: Like & Owner Delete */}
        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={() => void handleLikeClick()}
            disabled={busyLike}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              isLiked
                ? 'bg-[#D95338]/15 text-[#F2B89B]'
                : 'text-[#9D9488] hover:bg-[#1D1916] hover:text-[#EDE7DC]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${isLiked ? 'fill-[#D95338] text-[#D95338]' : ''}`}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">{cover.likesCount}</span>
            <span>{cover.likesCount === 1 ? 'aplauso' : 'aplausos'}</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => void handleDeleteClick()}
              disabled={busyDelete}
              aria-label={`Eliminar ${cover.title}`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-[#8D8478] transition-colors hover:bg-[#241816] hover:text-[#EB8570]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busyDelete ? 'Eliminando...' : 'Eliminar'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Music, Pause, Play, X } from 'lucide-react';
import { BossEntry, BossPhase } from '../data/bosses';

interface FloatingMiniPlayerProps {
  boss: BossEntry;
  phase: BossPhase;
  isPlaying: boolean;
  metronomeOnly: boolean;
  onTogglePlay: () => void;
  onOpenBoss: () => void;
  onDismiss: () => void;
}

export const FloatingMiniPlayer: React.FC<FloatingMiniPlayerProps> = ({
  boss,
  phase,
  isPlaying,
  metronomeOnly,
  onTogglePlay,
  onOpenBoss,
  onDismiss,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [boss.id]);

  const imageSrc = boss.image
    ? boss.image.startsWith('/')
      ? `${import.meta.env.BASE_URL}${boss.image.slice(1)}`
      : boss.image
    : null;

  return (
    <aside
      aria-label="Reproductor flotante"
      className="fixed bottom-14 left-0 right-0 z-40 border-t border-[#2E2721] bg-[#141210]/95 backdrop-blur-md shadow-2xl md:bottom-5 md:left-1/2 md:right-auto md:w-[calc(100%-3rem)] md:max-w-3xl md:-translate-x-1/2 md:rounded-xl md:border"
    >
      <div className="flex items-center justify-between gap-2.5 px-3 py-2 sm:gap-3.5 sm:px-4 sm:py-2.5">
        {/* Clickable boss info area -> returns straight to boss page */}
        <button
          type="button"
          onClick={onOpenBoss}
          className="group flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89B54] sm:gap-3"
        >
          {/* Compact artwork thumb or emblem fallback */}
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#2C2620] bg-[#0E0C0A]"
            aria-hidden="true"
          >
            {imageSrc && !imgFailed ? (
              <img
                src={imageSrc}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-[center_20%]"
              />
            ) : (
              <Music className="h-4 w-4 text-[#C89B54]" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EDE7DC] transition-colors group-hover:text-[#C89B54]">
              <span className="truncate">{boss.name}</span>
              <span className="hidden font-mono text-xs font-normal tabular-nums text-[#8D8478] sm:inline shrink-0">
                #{boss.dexNumber}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#9D9488] sm:text-xs">
              <span className="min-w-0 truncate">
                {metronomeOnly ? 'Solo metrónomo' : boss.trackTitle}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#C89B54] whitespace-nowrap shrink-0">
                {phase.bpm} BPM · {phase.timeSignature}
              </span>
              {boss.phases.length > 1 && (
                <>
                  <span className="hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden font-mono tabular-nums sm:inline shrink-0">
                    F{phase.phaseNumber}
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Playback & Navigation Controls */}
        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          <button
            type="button"
            onClick={onOpenBoss}
            className="hidden min-h-[38px] items-center gap-1 rounded-lg border border-[#2C2620] bg-[#1A1714] px-3 py-1.5 text-xs font-medium text-[#C5BDB1] transition-colors hover:border-[#C89B54] hover:text-[#EDE7DC] whitespace-nowrap sm:inline-flex"
          >
            <span>Ir al jefe</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? `Pausar ${boss.name}` : `Reanudar ${boss.name}`}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EDE7DC] text-[#0B0A09] transition-colors hover:bg-white active:scale-[0.97]"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Detener y cerrar reproductor flotante"
            title="Detener y cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#8D8478] transition-colors hover:border-[#2C2620] hover:bg-[#1B1815] hover:text-[#EDE7DC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
};

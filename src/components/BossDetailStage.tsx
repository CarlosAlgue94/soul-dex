import React, { useState } from 'react';
import {
  Check,
  ExternalLink,
  Music,
  Pause,
  Play,
  Plus,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BossEntry, BossPhase } from '../data/bosses';
import { CoverRecord } from '../services/coversService';
import { BossCrest } from './BossCrest';
import { CoverCard } from './CoverCard';
import { TempoBeatWheel } from './TempoBeatWheel';

interface BossDetailStageProps {
  boss: BossEntry;
  activePhaseIndex: number;
  onSelectPhase: (index: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  metronomeOnly: boolean;
  onToggleMetronomeOnly: () => void;
  speedMultiplier: number;
  onChangeSpeed: (speed: number) => void;
  volume: number;
  onChangeVolume: (vol: number) => void;
  isMastered: boolean;
  onToggleMastered: (bossId: string) => void;
  bossCovers: CoverRecord[];
  currentUserId: string | null;
  likedIds: Set<string>;
  onOpenUploadForBoss: (bossId: string) => void;
  onToggleLike: (cover: CoverRecord) => Promise<void>;
  onDeleteCover: (cover: CoverRecord) => Promise<void>;
}

const SPEED_OPTIONS = [0.75, 0.9, 1, 1.15];

export const BossDetailStage: React.FC<BossDetailStageProps> = ({
  boss,
  activePhaseIndex,
  onSelectPhase,
  isPlaying,
  onTogglePlay,
  metronomeEnabled,
  onToggleMetronome,
  metronomeOnly,
  onToggleMetronomeOnly,
  speedMultiplier,
  onChangeSpeed,
  volume,
  onChangeVolume,
  isMastered,
  onToggleMastered,
  bossCovers,
  currentUserId,
  likedIds,
  onOpenUploadForBoss,
  onToggleLike,
  onDeleteCover,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const phase: BossPhase = boss.phases[activePhaseIndex] ?? boss.phases[0];

  // Reset image fallback state when changing boss
  React.useEffect(() => {
    setImgFailed(false);
  }, [boss.id]);

  return (
    <article className="space-y-6">
      {/* Hero Visual & Track Control Header */}
      <div className="overflow-hidden rounded-2xl border border-[#28221D] bg-[#151311]">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          {/* Artwork / Heraldic Crest */}
          <div className="relative aspect-[4/3] w-full min-w-0 overflow-hidden bg-[#0E0C0A] lg:col-span-5 lg:aspect-auto lg:min-h-[300px]">
            {boss.image && !imgFailed ? (
              <img
                src={
                  boss.image.startsWith('/')
                    ? `${import.meta.env.BASE_URL}${boss.image.slice(1)}`
                    : boss.image
                }
                alt={`Ilustración de ${boss.name}`}
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-[center_20%]"
              />
            ) : (
              <BossCrest
                crestType={boss.crestType}
                accentHex={boss.accentHex}
                game={boss.game}
                bossId={boss.id}
                dexNumber={boss.dexNumber}
                bossName={boss.name}
                composer={boss.composer}
                className="h-full w-full"
              />
            )}
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#151311] via-black/25 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-black/20 lg:to-[#151311]"
              aria-hidden="true"
            />
          </div>

          {/* Primary Info + Audio Player Controls */}
          <div className="flex min-w-0 flex-col justify-between gap-5 p-4 sm:p-6 lg:col-span-7">
            <div className="min-w-0">
              {/* Clean unboxed metadata per Zero-Pill rule */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9D9488]">
                <span className="font-mono font-semibold tabular-nums text-[#C89B54]">
                  #{boss.dexNumber}
                </span>
                <span aria-hidden="true">·</span>
                <span>{boss.game}</span>
                <span aria-hidden="true">·</span>
                <span>{boss.area}</span>
                <span aria-hidden="true">·</span>
                <span>{boss.difficulty}</span>
              </div>

              <div className="mt-2 flex flex-wrap items-start justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[#EDE7DC] sm:text-3xl text-balance break-words">
                    {boss.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#8D8478]">
                    {boss.englishName} · Compositor: {boss.composer}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleMastered(boss.id)}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isMastered
                      ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#F2C97D]'
                      : 'border-[#2E2822] bg-[#1A1714] text-[#9D9488] hover:text-[#EDE7DC]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {isMastered ? 'Dominado' : 'Marcar dominado'}
                </button>
              </div>

              {/* Phase Selector if boss has 2 phases */}
              {boss.phases.length > 1 && (
                <div className="mt-4 flex flex-wrap items-stretch gap-1.5 rounded-lg border border-[#26211D] bg-[#110F0D] p-1">
                  {boss.phases.map((p, idx) => (
                    <button
                      key={p.phaseNumber}
                      type="button"
                      onClick={() => onSelectPhase(idx)}
                      className={`min-w-[130px] flex-1 rounded-md px-3 py-2 text-center text-xs font-medium leading-tight transition-colors ${
                        activePhaseIndex === idx
                          ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                          : 'text-[#9D9488] hover:text-[#EDE7DC]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Audio Deck */}
            <div className="space-y-3.5 border-t border-[#25201B] pt-4">
              {/* Row 1: Full track title & tempo (never truncated) */}
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <div className="flex min-w-0 items-start gap-2 text-sm font-medium text-[#EDE7DC]">
                  <Music
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#C89B54]"
                    aria-hidden="true"
                  />
                  <span className="break-words leading-snug">{boss.trackTitle}</span>
                </div>
                <p className="pl-6 font-mono text-xs tabular-nums text-[#9D9488] whitespace-nowrap shrink-0 sm:pl-0">
                  {phase.bpm} BPM · Compás {phase.timeSignature}
                </p>
              </div>

              {/* Row 2: Play & Metronome controls */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#EDE7DC] px-5 py-2.5 text-sm font-semibold text-[#0B0A09] transition-colors hover:bg-white active:scale-[0.98] whitespace-nowrap shrink-0 sm:w-auto"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      {metronomeOnly ? 'Pausar metrónomo' : 'Pausar tema'}
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {metronomeOnly ? 'Iniciar metrónomo' : 'Reproducir tema'}
                    </>
                  )}
                </button>

                {/* Metronome & Solo Metronome Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleMetronome}
                    disabled={metronomeOnly}
                    className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:flex-none ${
                      metronomeEnabled || metronomeOnly
                        ? 'border-[#C89B54]/60 bg-[#C89B54]/10 text-[#F2C97D]'
                        : 'border-[#2B2520] bg-[#191613] text-[#9D9488] hover:text-[#EDE7DC]'
                    } disabled:opacity-60`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Pulso guía {metronomeEnabled || metronomeOnly ? 'activo' : 'apagado'}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMetronomeOnly}
                    className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:flex-none ${
                      metronomeOnly
                        ? 'border-[#D95338] bg-[#D95338]/15 text-[#F2B89B]'
                        : 'border-[#2B2520] bg-[#191613] text-[#9D9488] hover:text-[#EDE7DC]'
                    }`}
                  >
                    Solo metrónomo
                  </button>
                </div>
              </div>

              {/* Speed & Volume row */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[#8D8478] mr-1">Velocidad:</span>
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => onChangeSpeed(sp)}
                      className={`min-h-[32px] rounded-md px-2.5 py-1 font-mono text-xs tabular-nums transition-colors ${
                        speedMultiplier === sp
                          ? 'bg-[#2D261F] text-[#C89B54] font-semibold'
                          : 'text-[#8D8478] hover:text-[#EDE7DC]'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeVolume(volume > 0 ? 0 : 0.78)}
                    aria-label={volume > 0 ? 'Silenciar audio' : 'Activar audio'}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-[#9D9488] hover:text-[#EDE7DC]"
                  >
                    {volume > 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  </button>
                  <input
                    type="range"
                    aria-label="Volumen de reproducción"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
                    className="h-1.5 w-24 cursor-pointer accent-[#C89B54]"
                  />
                </div>
              </div>

              {/* Original OST Shortcuts (YouTube / Spotify) paired with Metronome */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#211C18] pt-3">
                <span className="text-xs text-[#9D9488]">
                  OST original + metrónomo ({phase.bpm} BPM):
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                      `${boss.trackTitle} ${boss.game} OST`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (!metronomeOnly) onToggleMetronomeOnly();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#322B24] bg-[#1A1714] px-3 py-1.5 text-xs font-medium text-[#EDE7DC] transition-colors hover:border-[#D95338] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#D95338]" aria-hidden="true" />
                    YouTube
                  </a>
                  <a
                    href={`https://open.spotify.com/search/${encodeURIComponent(
                      `${boss.trackTitle} ${boss.game}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (!metronomeOnly) onToggleMetronomeOnly();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#322B24] bg-[#1A1714] px-3 py-1.5 text-xs font-medium text-[#EDE7DC] transition-colors hover:border-[#C89B54] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
                    Spotify
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Tempo & Dodge Trainer Stage */}
      <TempoBeatWheel
        phase={phase}
        accentHex={boss.accentHex}
        isPlaying={isPlaying}
        onTogglePlay={onTogglePlay}
      />

      {/* Musical Secret & Attack Cadence Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-xl border border-[#26211D] bg-[#151311] p-4 sm:p-5 lg:col-span-6">
          <h3 className="font-display text-base font-semibold text-[#EDE7DC]">
            El secreto musical del combate
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-[#C5BDB1]">
            {boss.tempoInsight}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-[#26211D] bg-[#151311] p-4 sm:p-5 lg:col-span-6">
          <h3 className="font-display text-base font-semibold text-[#EDE7DC]">
            Patrones de golpeo en {phase.timeSignature}
          </h3>
          <div className="mt-3 divide-y divide-[#231E1A]">
            {phase.signatureMoves.map((move) => (
              <div key={move.name} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-[#EDE7DC]">{move.name}</span>
                  <span className="font-mono text-xs tabular-nums text-[#C89B54]">
                    {move.beats}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#9D9488]">{move.hint}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Community Covers for this Boss */}
      <section className="rounded-xl border border-[#26211D] bg-[#12100E] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#231E1A] pb-4">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[#EDE7DC] break-words">
              Covers de la comunidad para {boss.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#9D9488]">
              Versiones grabadas o subidas por otros jugadores en guitarra, piano y más instrumentos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUploadForBoss(boss.id)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C89B54] px-4 py-2 text-xs font-semibold text-[#0B0A09] transition-colors hover:bg-[#D8AD68] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Subir cover de este jefe
          </button>
        </div>

        {bossCovers.length === 0 ? (
          <p className="mt-4 text-xs text-[#8D8478]">
            Todavía no hay covers publicados para este tema. Anímate a grabar o subir el primero.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {bossCovers.map((cover) => (
              <CoverCard
                key={cover.id}
                cover={cover}
                currentUserId={currentUserId}
                isLiked={likedIds.has(cover.id)}
                onToggleLike={onToggleLike}
                onDelete={onDeleteCover}
              />
            ))}
          </div>
        )}
      </section>
    </article>
  );
};

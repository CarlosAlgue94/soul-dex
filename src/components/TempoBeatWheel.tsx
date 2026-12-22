import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Shield, Square, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { BossPhase } from '../data/bosses';
import { bossSynth } from '../audio/bossSynthEngine';

interface TempoBeatWheelProps {
  phase: BossPhase;
  accentHex: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

type HitGrade = 'perfect' | 'clean' | 'miss';

interface HitFeedback {
  grade: HitGrade;
  label: string;
  deltaMs: number;
  timestamp: number;
}

export const TempoBeatWheel: React.FC<TempoBeatWheelProps> = ({
  phase,
  accentHex,
  isPlaying,
  onTogglePlay,
}) => {
  const [beatInMeasure, setBeatInMeasure] = useState(0);
  const [currentBeat, setCurrentBeat] = useState(1);
  const [effectiveBpm, setEffectiveBpm] = useState(phase.bpm);
  const [feedback, setFeedback] = useState<HitFeedback | null>(null);
  const [stats, setStats] = useState({ hits: 0, attempts: 0, streak: 0, bestStreak: 0 });
  const rafRef = useRef<number | null>(null);

  // Reset stats when boss phase changes
  useEffect(() => {
    setFeedback(null);
    setStats({ hits: 0, attempts: 0, streak: 0, bestStreak: 0 });
  }, [phase.label, phase.bpm, phase.timeSignature]);

  useEffect(() => {
    const loop = () => {
      const snap = bossSynth.getSnapshot();
      setBeatInMeasure(snap.beatInMeasure);
      setCurrentBeat(snap.currentBeat);
      setEffectiveBpm(snap.effectiveBpm);
      rafRef.current = window.requestAnimationFrame(loop);
    };
    rafRef.current = window.requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleDodgeAttempt = useCallback(() => {
    if (!isPlaying) {
      onTogglePlay();
      return;
    }

    const snap = bossSynth.getSnapshot();
    const beatDurMs = (60 / Math.max(1, snap.effectiveBpm)) * 1000;
    const measureBeats = phase.beatsPerMeasure;
    const pos = snap.beatInMeasure; // 0 .. beatsPerMeasure

    // Find smallest circular distance (in beats) to any strike beat (1-based -> 0-based)
    let minBeatDiff = Infinity;
    let signedBeatDiff = 0;

    for (const strike1Based of phase.strikeBeats) {
      const target = strike1Based - 1;
      let diff = pos - target;
      // Wrap around measure boundary
      if (diff > measureBeats / 2) diff -= measureBeats;
      if (diff < -measureBeats / 2) diff += measureBeats;
      if (Math.abs(diff) < Math.abs(minBeatDiff)) {
        minBeatDiff = Math.abs(diff);
        signedBeatDiff = diff;
      }
    }

    const deltaMs = Math.round(signedBeatDiff * beatDurMs);
    const absMs = Math.abs(deltaMs);

    let grade: HitGrade = 'miss';
    let label = 'Golpe recibido';
    if (absMs <= 80) {
      grade = 'perfect';
      label = 'Parry perfecto';
    } else if (absMs <= 165) {
      grade = 'clean';
      label = 'Esquiva limpia';
    }

    setFeedback({
      grade,
      label,
      deltaMs,
      timestamp: Date.now(),
    });

    setStats((prev) => {
      const isHit = grade !== 'miss';
      const nextStreak = isHit ? prev.streak + 1 : 0;
      return {
        hits: prev.hits + (isHit ? 1 : 0),
        attempts: prev.attempts + 1,
        streak: nextStreak,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
      };
    });
  }, [isPlaying, onTogglePlay, phase.beatsPerMeasure, phase.strikeBeats]);

  // Spacebar support for desktop practice
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        handleDodgeAttempt();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDodgeAttempt]);

  const totalBeats = phase.beatsPerMeasure;
  const angleDeg = isPlaying ? (beatInMeasure / totalBeats) * 360 : 0;
  const accuracy = stats.attempts > 0 ? Math.round((stats.hits / stats.attempts) * 100) : 0;

  return (
    <div className="min-w-0 rounded-xl border border-[#2A241F] bg-[#12100E] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#241F1B] pb-4">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold text-[#EDE7DC]">
            Entrenador de compás y esquiva
          </h3>
          <p className="mt-0.5 text-xs text-[#9D9488]">
            Pulsa en los nodos dorados para esquivar al ritmo exacto del tema ({phase.timeSignature}).
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-[#C5BDB1]">
          <span>
            Racha <strong className="text-[#EDE7DC]">{stats.streak}</strong>
          </span>
          <span aria-hidden="true" className="text-[#4A423A]">·</span>
          <span>
            Precisión <strong className="text-[#EDE7DC]">{accuracy}%</strong>
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
        {/* SVG Tempo Compass Wheel */}
        <div className="flex min-w-0 flex-col items-center justify-center md:col-span-5">
          <div className="relative h-48 w-48 sm:h-52 sm:w-52">
            <svg viewBox="0 0 220 220" className="h-full w-full">
              {/* Background Track */}
              <circle
                cx="110"
                cy="110"
                r="82"
                fill="none"
                stroke="#26211D"
                strokeWidth="3"
              />
              <circle
                cx="110"
                cy="110"
                r="58"
                fill="none"
                stroke="#211C18"
                strokeWidth="1"
                strokeDasharray="3 5"
              />

              {/* Rotating Sweep Hand */}
              <g transform={`rotate(${angleDeg} 110 110)`}>
                <line
                  x1="110"
                  y1="110"
                  x2="110"
                  y2="30"
                  stroke={isPlaying ? accentHex : '#574E45'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle
                  cx="110"
                  cy="30"
                  r="4.5"
                  fill={isPlaying ? '#EDE7DC' : '#574E45'}
                />
              </g>

              {/* Beat Markers around Perimeter */}
              {Array.from({ length: totalBeats }).map((_, i) => {
                const beatNum = i + 1;
                const deg = (i / totalBeats) * 360 - 90;
                const rad = (deg * Math.PI) / 180;
                const x = 110 + 82 * Math.cos(rad);
                const y = 110 + 82 * Math.sin(rad);
                const isStrike = phase.strikeBeats.some((sb) => Math.floor(sb) === beatNum);
                const isActive = isPlaying && currentBeat === beatNum;

                return (
                  <g key={beatNum}>
                    <circle
                      cx={x}
                      cy={y}
                      r={isActive ? 15 : 12}
                      fill={
                        isActive
                          ? isStrike
                            ? '#D95338'
                            : accentHex
                          : isStrike
                          ? '#2E1F18'
                          : '#191613'
                      }
                      stroke={isStrike ? '#D95338' : isActive ? '#EDE7DC' : '#3E362E'}
                      strokeWidth={isStrike ? '2' : '1.5'}
                    />
                    <text
                      x={x}
                      y={y + 4}
                      textAnchor="middle"
                      className="font-mono text-[11px] font-semibold"
                      fill={isActive ? '#0B0A09' : isStrike ? '#F2B89B' : '#9D9488'}
                    >
                      {beatNum}
                    </text>
                  </g>
                );
              })}

              {/* Half-beat strike markers (e.g. 2.5) */}
              {phase.strikeBeats
                .filter((sb) => sb % 1 !== 0)
                .map((sb) => {
                  const deg = ((sb - 1) / totalBeats) * 360 - 90;
                  const rad = (deg * Math.PI) / 180;
                  const x = 110 + 82 * Math.cos(rad);
                  const y = 110 + 82 * Math.sin(rad);
                  return (
                    <polygon
                      key={sb}
                      points={`${x},${y - 6} ${x + 6},${y} ${x},${y + 6} ${x - 6},${y}`}
                      fill="#D95338"
                      stroke="#EDE7DC"
                      strokeWidth="1"
                    />
                  );
                })}

              {/* Center Readout */}
              <circle cx="110" cy="110" r="36" fill="#151311" stroke="#2D2722" strokeWidth="1.5" />
              <text
                x="110"
                y="107"
                textAnchor="middle"
                className="font-mono text-[20px] font-semibold"
                fill="#EDE7DC"
              >
                {effectiveBpm}
              </text>
              <text
                x="110"
                y="124"
                textAnchor="middle"
                className="font-mono text-[10px]"
                fill="#9D9488"
              >
                BPM · {phase.timeSignature}
              </text>
            </svg>
          </div>
        </div>

        {/* Linear Beat Strip + Dodge Action + Live Feedback */}
        <div className="flex min-w-0 flex-col gap-4 md:col-span-7">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9D9488]">
              <span>Pulsos de ataque del jefe</span>
              <span className="font-mono tabular-nums text-[#C5BDB1]">
                Golpes en: {phase.strikeBeats.join(' · ')}
              </span>
            </div>
            <div
              className="mt-2 grid gap-1.5 sm:gap-2"
              style={{ gridTemplateColumns: `repeat(${totalBeats}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: totalBeats }).map((_, i) => {
                const beatNum = i + 1;
                const isStrike = phase.strikeBeats.some((sb) => Math.floor(sb) === beatNum);
                const isActive = isPlaying && currentBeat === beatNum;
                return (
                  <div
                    key={beatNum}
                    className={`flex min-w-0 flex-col items-center justify-center rounded-lg border py-2 sm:py-2.5 transition-transform duration-100 ${
                      isActive
                        ? isStrike
                          ? 'scale-[1.03] border-[#D95338] bg-[#D95338]/20 text-[#EDE7DC]'
                          : 'scale-[1.03] border-[#C89B54] bg-[#C89B54]/15 text-[#EDE7DC]'
                        : isStrike
                        ? 'border-[#D95338]/40 bg-[#1B1412] text-[#E6A896]'
                        : 'border-[#25201B] bg-[#161412] text-[#7D756B]'
                    }`}
                  >
                    <span className="font-mono text-sm font-semibold tabular-nums">{beatNum}</span>
                    <span className="mt-0.5 text-[9px] sm:text-[10px]">
                      {isStrike ? 'Golpe' : 'Pausa'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#B4ABA0]">
            {phase.attackCadenceSummary}
          </p>

          {/* Interactive Dodge / Play Controls */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={handleDodgeAttempt}
              className="inline-flex min-h-[46px] min-w-[180px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C89B54] px-4 py-2.5 text-center text-sm font-semibold text-[#0B0A09] transition-colors hover:bg-[#D9AD6A] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89B54] sm:px-5"
            >
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isPlaying ? 'Esquivar / Parry (Espacio)' : 'Iniciar música y practicar'}</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#322B24] bg-[#1A1714] px-4 py-2.5 text-xs font-medium text-[#EDE7DC] transition-colors hover:border-[#C89B54]/60 whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Square className="h-3.5 w-3.5 text-[#D95338]" aria-hidden="true" />
                  Detener
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
                  Escuchar
                </>
              )}
            </button>
          </div>

          {/* Non-hue-only timing feedback */}
          <div className="min-h-[44px] rounded-lg border border-[#241F1B] bg-[#161311] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            {feedback ? (
              <>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {feedback.grade === 'perfect' && (
                    <CheckCircle2 className="h-4 w-4 text-[#C89B54]" aria-hidden="true" />
                  )}
                  {feedback.grade === 'clean' && (
                    <AlertTriangle className="h-4 w-4 text-[#E0B453]" aria-hidden="true" />
                  )}
                  {feedback.grade === 'miss' && (
                    <XCircle className="h-4 w-4 text-[#D95338]" aria-hidden="true" />
                  )}
                  <span
                    className={
                      feedback.grade === 'perfect'
                        ? 'text-[#F2C97D]'
                        : feedback.grade === 'clean'
                        ? 'text-[#EDE7DC]'
                        : 'text-[#EB8570]'
                    }
                  >
                    {feedback.label}
                  </span>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#9D9488]">
                  {feedback.deltaMs === 0
                    ? '0 ms exacto'
                    : feedback.deltaMs > 0
                    ? `+${feedback.deltaMs} ms tarde`
                    : `${feedback.deltaMs} ms pronto`}
                </span>
              </>
            ) : (
              <span className="text-xs text-[#7F776D]">
                Pulsa «Esquivar» o la barra espaciadora sincronizado con cada pulso de ataque.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

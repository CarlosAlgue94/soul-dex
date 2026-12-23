import React, { useMemo, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { BOSSES, BossEntry, SOULS_GAMES, SoulsGame } from '../data/bosses';
import { SoulSelect, SoulSelectOption } from './SoulSelect';

interface BpmComparatorProps {
  activeBossId: string;
  isPlaying: boolean;
  onSelectAndPlay: (boss: BossEntry, phaseIndex?: number) => void;
}

type MeterFilter = 'all' | '3/4' | '4/4' | '6/8';

const GAME_OPTIONS: SoulSelectOption<'all' | SoulsGame>[] = [
  { value: 'all', label: 'Todas las entregas' },
  ...SOULS_GAMES.map((g) => ({ value: g, label: g })),
];

const SORT_OPTIONS: SoulSelectOption<'bpm-desc' | 'bpm-asc' | 'dex'>[] = [
  { value: 'bpm-desc', label: 'Más rápidos primero (BPM)' },
  { value: 'bpm-asc', label: 'Más lentos primero (BPM)' },
  {
    value: 'dex',
    label: `Orden del Códice (#001–#${String(BOSSES.length).padStart(3, '0')})`,
  },
];

export const BpmComparator: React.FC<BpmComparatorProps> = ({
  activeBossId,
  isPlaying,
  onSelectAndPlay,
}) => {
  const [meterFilter, setMeterFilter] = useState<MeterFilter>('all');
  const [gameFilter, setGameFilter] = useState<'all' | SoulsGame>('all');
  const [sortOrder, setSortOrder] = useState<'bpm-desc' | 'bpm-asc' | 'dex'>('bpm-desc');

  const rows = useMemo(() => {
    const flattened = BOSSES.flatMap((boss) =>
      boss.phases.map((phase, idx) => ({
        boss,
        phase,
        phaseIdx: idx,
      }))
    );

    const filtered = flattened.filter((r) => {
      if (meterFilter !== 'all' && r.phase.timeSignature !== meterFilter) return false;
      if (gameFilter !== 'all' && r.boss.game !== gameFilter) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === 'bpm-desc') return b.phase.bpm - a.phase.bpm;
      if (sortOrder === 'bpm-asc') return a.phase.bpm - b.phase.bpm;
      return a.boss.dexNumber.localeCompare(b.boss.dexNumber);
    });
  }, [gameFilter, meterFilter, sortOrder]);

  const maxBpm = 165;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#25201C] pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#EDE7DC] sm:text-3xl">
            Comparador de tempo y compás
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#9D9488]">
            La mayoría de jefes siguen un compás binario (4/4). Los combates en 3/4 o 6/8 alteran la cadencia natural de esquiva del jugador.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto">
          <div className="flex min-h-[44px] flex-wrap items-center gap-1 rounded-lg border border-[#28221D] bg-[#151311] p-1">
            {(['all', '3/4', '4/4', '6/8'] as MeterFilter[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMeterFilter(m)}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  meterFilter === m
                    ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                    : 'text-[#9D9488] hover:text-[#EDE7DC]'
                }`}
              >
                {m === 'all' ? 'Todos' : m}
              </button>
            ))}
          </div>

          <SoulSelect
            ariaLabel="Filtrar por entrega"
            menuAriaLabel="Opciones de entrega"
            value={gameFilter}
            onChange={setGameFilter}
            options={GAME_OPTIONS}
            className="w-full max-w-full sm:w-[190px]"
            buttonClassName="min-h-[44px]"
          />

          <SoulSelect
            ariaLabel="Ordenar lista de tempos"
            menuAriaLabel="Opciones de orden"
            value={sortOrder}
            onChange={setSortOrder}
            options={SORT_OPTIONS}
            className="w-full max-w-full sm:w-[240px]"
            buttonClassName="min-h-[44px]"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#25201C] bg-[#13110F]">
        <div className="divide-y divide-[#201C18]">
          {rows.map(({ boss, phase, phaseIdx }) => {
            const isActive = activeBossId === boss.id && isPlaying;
            const widthPct = Math.min(100, Math.round((phase.bpm / maxBpm) * 100));
            return (
              <div
                key={`${boss.id}-${phase.phaseNumber}`}
                className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[#191613] sm:px-5 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex items-center gap-3.5 min-w-0 md:w-5/12">
                  <button
                    type="button"
                    onClick={() => onSelectAndPlay(boss, phaseIdx)}
                    aria-label={`Reproducir ${boss.name} (${phase.label})`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#2F2923] bg-[#1A1714] text-[#C89B54] transition-colors hover:border-[#C89B54]"
                  >
                    {isActive ? (
                      <Square className="h-4 w-4 text-[#D95338]" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#8D8478]">
                      <span className="font-mono tabular-nums">#{boss.dexNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{boss.game}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectAndPlay(boss, phaseIdx)}
                      className="mt-0.5 text-left font-display text-sm font-semibold text-[#EDE7DC] hover:text-[#C89B54] truncate block w-full"
                    >
                      {boss.name}
                    </button>
                    <p className="text-xs text-[#9D9488] truncate">{phase.label}</p>
                  </div>
                </div>

                {/* Visual Tempo Bar */}
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#221E1A]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor:
                          phase.timeSignature === '3/4'
                            ? '#D95338'
                            : phase.timeSignature === '6/8'
                            ? '#6EA8B8'
                            : '#C89B54',
                      }}
                    />
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-2 font-mono text-xs tabular-nums sm:w-36 sm:gap-3">
                    <span className="text-[#EDE7DC] font-semibold">{phase.bpm} BPM</span>
                    <span aria-hidden="true" className="text-[#4A423A]">·</span>
                    <span className="text-[#9D9488]">{phase.timeSignature}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Play, Square } from 'lucide-react';
import { BOSSES, BossEntry, BossPhase, SOULS_GAMES } from '../data/bosses';
import { SoulSelect, SoulSelectOption } from './SoulSelect';

interface RhythmGuideViewProps {
  activeBossId: string;
  activePhaseIndex: number;
  isPlaying: boolean;
  onPreviewPhase: (boss: BossEntry, phaseIndex: number) => void;
  onOpenBossPage: (boss: BossEntry, phaseIndex: number, autoPlay: boolean) => void;
}

interface PhaseOption {
  key: string;
  boss: BossEntry;
  phase: BossPhase;
  phaseIndex: number;
}

type MeterType = '4/4' | '3/4' | '6/8';

const METER_META: Record<
  MeterType,
  {
    kicker: string;
    title: string;
    description: string;
    accentHex: string;
    defaultBossId: string;
    beatLabels: { label: string; strong: boolean }[];
  }
> = {
  '4/4': {
    kicker: '4/4 · Compás binario',
    title: 'La marcha estándar',
    description:
      'El pulso binario entrena la memoria muscular para esquivar en grupos pares de cuatro negras, concentrando los impactos pesados en los tiempos 1 y 3.',
    accentHex: '#C89B54',
    defaultBossId: 'gwyn-lord-of-cinder',
    beatLabels: [
      { label: '1', strong: true },
      { label: '2', strong: false },
      { label: '3', strong: true },
      { label: '4', strong: false },
    ],
  },
  '3/4': {
    kicker: '3/4 · Vals engañoso',
    title: 'Ruptura de cadencia',
    description:
      'Al contar en tres tiempos en lugar de cuatro, tu instinto binario te hace rodar demasiado pronto. Muchos golpes retardados caen justo en el tercer pulso.',
    accentHex: '#D95338',
    defaultBossId: 'dancer-boreal-valley',
    beatLabels: [
      { label: '1', strong: true },
      { label: '2', strong: false },
      { label: '3', strong: true },
    ],
  },
  '6/8': {
    kicker: '6/8 · Compuesto bestial',
    title: 'Ráfagas en tresillos',
    description:
      'Dos bloques ágiles de tres corcheas (1-2-3 · 4-5-6). Se usa para zarpazos continuos, giros múltiples o cambios bruscos de ritmo entre bestias y duelos.',
    accentHex: '#6EA8B8',
    defaultBossId: 'ludwig-holy-blade',
    beatLabels: [
      { label: '1', strong: true },
      { label: '2', strong: false },
      { label: '3', strong: false },
      { label: '4', strong: true },
      { label: '5', strong: false },
      { label: '6', strong: false },
    ],
  },
};

export const RhythmGuideView: React.FC<RhythmGuideViewProps> = ({
  activeBossId,
  activePhaseIndex,
  isPlaying,
  onPreviewPhase,
  onOpenBossPage,
}) => {
  const analytics = useMemo(() => {
    const allPhases: PhaseOption[] = BOSSES.flatMap((boss) =>
      boss.phases.map((phase, phaseIndex) => ({
        key: `${boss.id}::${phaseIndex}`,
        boss,
        phase,
        phaseIndex,
      }))
    );

    const byMeter: Record<MeterType, PhaseOption[]> = {
      '4/4': allPhases.filter((p) => p.phase.timeSignature === '4/4'),
      '3/4': allPhases.filter((p) => p.phase.timeSignature === '3/4'),
      '6/8': allPhases.filter((p) => p.phase.timeSignature === '6/8'),
    };

    const meterShifters = BOSSES.filter(
      (b) =>
        b.phases.length > 1 &&
        b.phases[0].timeSignature !== b.phases[1].timeSignature
    );

    const gameStats = SOULS_GAMES.map((game) => {
      const gameBosses = BOSSES.filter((b) => b.game === game);
      const gamePhases = gameBosses.flatMap((b) =>
        b.phases.map((p, idx) => ({ boss: b, phase: p, phaseIndex: idx }))
      );
      const total = gamePhases.length || 1;
      const count44 = gamePhases.filter((x) => x.phase.timeSignature === '4/4').length;
      const count34 = gamePhases.filter((x) => x.phase.timeSignature === '3/4').length;
      const count68 = gamePhases.filter((x) => x.phase.timeSignature === '6/8').length;

      const bpms = gamePhases.map((x) => x.phase.bpm);
      const avgBpm = Math.round(bpms.reduce((acc, v) => acc + v, 0) / total);
      const minBpm = Math.min(...bpms);
      const maxBpm = Math.max(...bpms);

      const fastest = [...gamePhases].sort((a, b) => b.phase.bpm - a.phase.bpm)[0];

      return {
        game,
        bossCount: gameBosses.length,
        phaseCount: gamePhases.length,
        avgBpm,
        minBpm,
        maxBpm,
        pct44: Math.round((count44 / total) * 100),
        pct34: Math.round((count34 / total) * 100),
        pct68: Math.round((count68 / total) * 100),
        count44,
        count34,
        count68,
        fastest,
      };
    });

    const totalPhases = allPhases.length;
    const pct = (n: number) => Math.round((n / Math.max(1, totalPhases)) * 100);

    return {
      totalBosses: BOSSES.length,
      totalPhases,
      byMeter,
      pct44: pct(byMeter['4/4'].length),
      pct34: pct(byMeter['3/4'].length),
      pct68: pct(byMeter['6/8'].length),
      pctNonBinary: pct(byMeter['3/4'].length + byMeter['6/8'].length),
      meterShifters,
      gameStats,
    };
  }, []);

  const [selectedByMeter, setSelectedByMeter] = useState<Record<MeterType, string>>(() => {
    const pickDefault = (meter: MeterType): string => {
      const list = analytics.byMeter[meter];
      const preferred = list.find(
        (item) => item.boss.id === METER_META[meter].defaultBossId
      );
      return (preferred ?? list[0])?.key ?? '';
    };
    return {
      '4/4': pickDefault('4/4'),
      '3/4': pickDefault('3/4'),
      '6/8': pickDefault('6/8'),
    };
  });

  const [selectedShifterId, setSelectedShifterId] = useState<string>(() => {
    const ludwig = analytics.meterShifters.find((b) => b.id === 'ludwig-holy-blade');
    return (ludwig ?? analytics.meterShifters[0])?.id ?? '';
  });

  const activeShifter = useMemo(
    () =>
      analytics.meterShifters.find((b) => b.id === selectedShifterId) ??
      analytics.meterShifters[0],
    [analytics.meterShifters, selectedShifterId]
  );

  const selectOptionsByMeter = useMemo<Record<MeterType, SoulSelectOption<string>[]>>(() => {
    const mapOptions = (items: PhaseOption[]) =>
      items.map((opt) => ({
        value: opt.key,
        label: `#${opt.boss.dexNumber} ${opt.boss.name} · ${opt.phase.bpm} BPM${
          opt.boss.phases.length > 1 ? ` (F${opt.phase.phaseNumber})` : ''
        }`,
      }));
    return {
      '4/4': mapOptions(analytics.byMeter['4/4']),
      '3/4': mapOptions(analytics.byMeter['3/4']),
      '6/8': mapOptions(analytics.byMeter['6/8']),
    };
  }, [analytics.byMeter]);

  const shifterOptions = useMemo<SoulSelectOption<string>[]>(
    () =>
      analytics.meterShifters.map((b) => ({
        value: b.id,
        label: `#${b.dexNumber} ${b.name} (${b.phases[0].timeSignature} → ${b.phases[1].timeSignature}) · ${b.game}`,
      })),
    [analytics.meterShifters]
  );

  const isPhaseCurrentlyPlaying = (bossId: string, phaseIndex: number) =>
    isPlaying && activeBossId === bossId && activePhaseIndex === phaseIndex;

  return (
    <section className="mx-auto max-w-7xl space-y-8">
      {/* Header + Real Codex Summary */}
      <div className="space-y-5 border-b border-[#25201C] pb-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#EDE7DC] sm:text-3xl">
            Guía y Estadísticas de Compás
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#9D9488]">
            Radiografía rítmica real de los {analytics.totalBosses} jefes del códice ({analytics.totalPhases} fases analizadas). Selecciona cualquier jefe en los desplegables para escuchar el compás al instante sin salir de la guía.
          </p>
        </div>

        {/* 4-column KPI Strip */}
        <div className="grid grid-cols-2 gap-4 border-t border-[#201C18] pt-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-[#8D8478]">Códice completo</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#EDE7DC]">
              {analytics.totalBosses} jefes
            </div>
            <div className="text-xs tabular-nums text-[#9D9488]">
              {analytics.totalPhases} fases totales
            </div>
          </div>

          <div>
            <div className="text-xs text-[#8D8478]">Binario (4/4)</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#C89B54]">
              {analytics.pct44}%
            </div>
            <div className="text-xs tabular-nums text-[#9D9488]">
              {analytics.byMeter['4/4'].length} fases
            </div>
          </div>

          <div>
            <div className="text-xs text-[#8D8478]">Vals (3/4)</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#D95338]">
              {analytics.pct34}%
            </div>
            <div className="text-xs tabular-nums text-[#9D9488]">
              {analytics.byMeter['3/4'].length} fases
            </div>
          </div>

          <div>
            <div className="text-xs text-[#8D8478]">Compuesto (6/8)</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#6EA8B8]">
              {analytics.pct68}%
            </div>
            <div className="text-xs tabular-nums text-[#9D9488]">
              {analytics.byMeter['6/8'].length} fases · {analytics.meterShifters.length} mutan en F2
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: 3 Meter Cards with Interactive Boss Dropdown + Audition */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {(['4/4', '3/4', '6/8'] as MeterType[]).map((meter) => {
          const meta = METER_META[meter];
          const options = analytics.byMeter[meter];
          const selectedOpt =
            options.find((o) => o.key === selectedByMeter[meter]) ?? options[0];
          const playingThis =
            selectedOpt &&
            isPhaseCurrentlyPlaying(selectedOpt.boss.id, selectedOpt.phaseIndex);

          return (
            <div
              key={meter}
              className="flex flex-col justify-between gap-5 rounded-xl border border-[#26211D] bg-[#151311] p-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className="font-mono font-semibold"
                    style={{ color: meta.accentHex }}
                  >
                    {meta.kicker}
                  </span>
                  <span className="font-mono tabular-nums text-[#8D8478]">
                    {options.length} fases ({Math.round((options.length / analytics.totalPhases) * 100)}%)
                  </span>
                </div>

                <h2 className="font-display text-lg font-semibold text-[#EDE7DC]">
                  {meta.title}
                </h2>

                <p className="text-sm leading-relaxed text-[#B4ABA0]">
                  {meta.description}
                </p>

                {/* Beat Accent Pattern Diagram */}
                <div className="pt-1">
                  <div className="mb-1.5 text-[11px] text-[#8D8478]">
                    Acentos del pulso ({meter})
                  </div>
                  <div className="grid grid-flow-col gap-1.5">
                    {meta.beatLabels.map((b) => (
                      <div
                        key={b.label}
                        className="flex h-8 items-center justify-center rounded border font-mono text-xs tabular-nums"
                        style={
                          b.strong
                            ? {
                                borderColor: meta.accentHex,
                                backgroundColor: `${meta.accentHex}1F`,
                                color: '#EDE7DC',
                                fontWeight: 700,
                              }
                            : {
                                borderColor: '#2A241F',
                                backgroundColor: '#100E0C',
                                color: '#7D7469',
                              }
                        }
                      >
                        {b.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Boss Dropdown + Quick Controls */}
              {selectedOpt && (
                <div className="space-y-2.5 border-t border-[#231E1A] pt-4">
                  <label
                    htmlFor={`meter-select-${meter}`}
                    className="block text-xs font-medium text-[#9D9488]"
                  >
                    Probar {meter} con un jefe del códice
                  </label>

                  <SoulSelect
                    id={`meter-select-${meter}`}
                    ariaLabel={`Probar ${meter} con un jefe del códice`}
                    menuAriaLabel={`Jefes en compás ${meter}`}
                    value={selectedOpt.key}
                    onChange={(nextKey) =>
                      setSelectedByMeter((prev) => ({
                        ...prev,
                        [meter]: nextKey,
                      }))
                    }
                    options={selectOptionsByMeter[meter]}
                    className="w-full"
                    buttonClassName="min-h-[40px]"
                    surfaceClassName="bg-[#0F0D0B] hover:bg-[#191512]"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewPhase(selectedOpt.boss, selectedOpt.phaseIndex)
                      }
                      className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        playingThis
                          ? 'border-[#D95338] bg-[#D95338]/15 text-[#EDE7DC]'
                          : 'border-[#322B24] bg-[#1A1714] text-[#EDE7DC] hover:border-[#C89B54]'
                      }`}
                    >
                      {playingThis ? (
                        <>
                          <Square className="h-3.5 w-3.5 text-[#D95338]" aria-hidden="true" />
                          <span>Detener ({selectedOpt.phase.bpm} BPM)</span>
                        </>
                      ) : (
                        <>
                          <Play
                            className="h-3.5 w-3.5"
                            style={{ color: meta.accentHex }}
                            aria-hidden="true"
                          />
                          <span>Probar ({selectedOpt.phase.bpm} BPM)</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenBossPage(selectedOpt.boss, selectedOpt.phaseIndex, true)
                      }
                      title={`Abrir ficha de ${selectedOpt.boss.name}`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#2C2620] bg-[#100E0C] px-3 py-2 text-xs font-medium text-[#C5BDB1] transition-colors hover:border-[#C89B54] hover:text-[#EDE7DC] whitespace-nowrap shrink-0"
                    >
                      <span>Ficha</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Section 2: Meter Shifts in Phase 2 */}
      {activeShifter && (
        <div className="rounded-xl border border-[#26211D] bg-[#151311] p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-2">
              <div className="font-mono text-xs text-[#C89B54] tabular-nums">
                Mutación entre fases · {analytics.meterShifters.length} jefes detectados
              </div>
              <h2 className="font-display text-xl font-semibold text-[#EDE7DC]">
                Jefes que cambian de compás en Fase 2
              </h2>
              <p className="text-sm leading-relaxed text-[#9D9488]">
                Algunos combates alteran su métrica a mitad de batalla (como pasar de un vals 3/4 a un 4/4 marcial o de 6/8 a 3/4). Compara ambas fases seguidas para entrenar el cambio de chip rítmico.
              </p>
            </div>

            <div className="w-full space-y-2.5 lg:w-[430px] shrink-0">
              <label
                htmlFor="shifter-select"
                className="block text-xs font-medium text-[#9D9488]"
              >
                Elegir jefe con cambio de compás
              </label>
              <SoulSelect
                id="shifter-select"
                ariaLabel="Elegir jefe con cambio de compás"
                menuAriaLabel="Jefes con cambio de compás en Fase 2"
                value={activeShifter.id}
                onChange={setSelectedShifterId}
                options={shifterOptions}
                className="w-full"
                buttonClassName="min-h-[40px]"
                surfaceClassName="bg-[#0F0D0B] hover:bg-[#191512]"
              />

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[0, 1].map((idx) => {
                  const p = activeShifter.phases[idx];
                  if (!p) return null;
                  const playing = isPhaseCurrentlyPlaying(activeShifter.id, idx);
                  return (
                    <button
                      key={p.phaseNumber}
                      type="button"
                      onClick={() => onPreviewPhase(activeShifter, idx)}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        playing
                          ? 'border-[#D95338] bg-[#D95338]/15 text-[#EDE7DC]'
                          : 'border-[#322B24] bg-[#1A1714] text-[#EDE7DC] hover:border-[#C89B54]'
                      }`}
                    >
                      {playing ? (
                        <Square className="h-3.5 w-3.5 text-[#D95338]" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
                      )}
                      <span className="tabular-nums">
                        F{p.phaseNumber}: {p.timeSignature} · {p.bpm}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => onOpenBossPage(activeShifter, 0, true)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#2C2620] bg-[#100E0C] px-3 py-2 text-xs font-medium text-[#C5BDB1] transition-colors hover:border-[#C89B54] hover:text-[#EDE7DC] whitespace-nowrap"
                >
                  <span>Abrir ficha</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Saga Breakdown (Chronological) */}
      <div className="overflow-hidden rounded-xl border border-[#25201C] bg-[#13110F]">
        <div className="border-b border-[#201C18] px-4 py-4 sm:px-6">
          <h2 className="font-display text-lg font-semibold text-[#EDE7DC]">
            Evolución rítmica por entrega (2009–2024)
          </h2>
          <p className="mt-1 text-xs text-[#9D9488]">
            Proporción de compases y tempo medio en orden cronológico de lanzamiento.
          </p>
        </div>

        <div className="divide-y divide-[#201C18]">
          {analytics.gameStats.map((stat) => (
            <div
              key={stat.game}
              className="flex flex-col gap-3.5 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:gap-6"
            >
              <div className="min-w-0 lg:w-[285px] lg:shrink-0">
                <div className="font-display text-sm font-semibold text-[#EDE7DC]">
                  {stat.game}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#8D8478] tabular-nums">
                  <span>{stat.bossCount} jefes</span>
                  <span aria-hidden="true">·</span>
                  <span>{stat.phaseCount} fases</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {stat.minBpm}–{stat.maxBpm} BPM (media {stat.avgBpm})
                  </span>
                </div>
              </div>

              {/* Stacked Proportional Meter Bar */}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#221E1A]">
                  {stat.pct44 > 0 && (
                    <div
                      style={{ width: `${stat.pct44}%`, backgroundColor: '#C89B54' }}
                      title={`4/4: ${stat.count44} fases (${stat.pct44}%)`}
                    />
                  )}
                  {stat.pct34 > 0 && (
                    <div
                      style={{ width: `${stat.pct34}%`, backgroundColor: '#D95338' }}
                      title={`3/4: ${stat.count34} fases (${stat.pct34}%)`}
                    />
                  )}
                  {stat.pct68 > 0 && (
                    <div
                      style={{ width: `${stat.pct68}%`, backgroundColor: '#6EA8B8' }}
                      title={`6/8: ${stat.count68} fases (${stat.pct68}%)`}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#9D9488]">
                  <span className="text-[#C89B54]">4/4 {stat.pct44}%</span>
                  <span className="text-[#D95338]">3/4 {stat.pct34}%</span>
                  <span className="text-[#6EA8B8]">6/8 {stat.pct68}%</span>
                </div>
              </div>

              {/* Fastest Boss Quick Jump */}
              {stat.fastest && (
                <div className="flex items-center lg:w-[330px] lg:shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBossPage(stat.fastest.boss, stat.fastest.phaseIndex, true)
                    }
                    className="group flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-[#2C2620] bg-[#181512] px-3 py-2 text-left text-xs text-[#C5BDB1] transition-colors duration-150 hover:border-[#C89B54]/70 hover:bg-[#1F1B17] hover:text-[#EDE7DC]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Play className="h-3 w-3 shrink-0 text-[#C89B54]" aria-hidden="true" />
                      <span className="leading-snug">
                        <span className="text-[#8D8478]">Pico:</span> {stat.fastest.boss.name}
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#C89B54] shrink-0">
                      {stat.fastest.phase.bpm}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Play, Search, Square } from 'lucide-react';
import { BOSSES, BossEntry, SOULS_GAMES, SoulsGame } from '../data/bosses';
import { BossCrest } from './BossCrest';
import { SoulSelect, SoulSelectOption } from './SoulSelect';

interface CodexGridViewProps {
  activeBossId: string;
  isPlaying: boolean;
  masteredIds: string[];
  onOpenBossPage: (boss: BossEntry, autoPlay?: boolean) => void;
  onTogglePlayBoss: (boss: BossEntry) => void;
}

const GAME_FILTERS: ('Todos' | SoulsGame)[] = ['Todos', ...SOULS_GAMES];

const METER_OPTIONS: SoulSelectOption<'all' | '3/4' | '4/4' | '6/8'>[] = [
  { value: 'all', label: 'Todos los compases' },
  { value: '3/4', label: '3/4 (Vals)' },
  { value: '4/4', label: '4/4 (Binario)' },
  { value: '6/8', label: '6/8 (Compuesto)' },
];

const PAGE_SIZE = 12;

export const CodexGridView: React.FC<CodexGridViewProps> = ({
  activeBossId,
  isPlaying,
  masteredIds,
  onOpenBossPage,
  onTogglePlayBoss,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [gameFilter, setGameFilter] = useState<'Todos' | SoulsGame>('Todos');
  const [meterFilter, setMeterFilter] = useState<'all' | '3/4' | '4/4' | '6/8'>('all');
  const [page, setPage] = useState(1);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const masteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);

  const scopeBosses = useMemo(
    () =>
      BOSSES.filter((b) => {
        if (gameFilter !== 'Todos' && b.game !== gameFilter) return false;
        if (meterFilter !== 'all' && !b.phases.some((p) => p.timeSignature === meterFilter)) {
          return false;
        }
        return true;
      }),
    [gameFilter, meterFilter]
  );

  const scopeMasteredCount = useMemo(
    () => scopeBosses.filter((b) => masteredSet.has(b.id)).length,
    [scopeBosses, masteredSet]
  );

  const scopeLabels = useMemo(() => {
    const labels: string[] = [];
    if (gameFilter !== 'Todos') labels.push(gameFilter);
    if (meterFilter !== 'all') labels.push(meterFilter);
    return labels;
  }, [gameFilter, meterFilter]);

  const filteredBosses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dexQuery = q.replace(/^#+/, '').trim();
    const isHashOnly = q.startsWith('#') && dexQuery === '';
    return BOSSES.filter((b) => {
      if (gameFilter !== 'Todos' && b.game !== gameFilter) return false;
      if (meterFilter !== 'all' && !b.phases.some((p) => p.timeSignature === meterFilter)) {
        return false;
      }
      if (!q || isHashOnly) return true;
      const matchesDex = dexQuery.length > 0 && b.dexNumber.includes(dexQuery);
      return (
        matchesDex ||
        b.name.toLowerCase().includes(q) ||
        b.englishName.toLowerCase().includes(q) ||
        b.area.toLowerCase().includes(q)
      );
    });
  }, [gameFilter, meterFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredBosses.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [searchQuery, gameFilter, meterFilter]);

  const currentPage = Math.min(page, totalPages);
  const paginatedBosses = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredBosses.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredBosses]);

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Header & Progress */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#25201C] pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#EDE7DC] sm:text-3xl">
            Códice de Jefes ({BOSSES.length})
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#9D9488]">
            Explora la página individual de cada jefe para escuchar su tema, activar el metrónomo sincronizado y practicar sus ventanas de esquiva.
          </p>
        </div>

        <div className="font-mono text-xs tabular-nums text-[#C89B54]">
          {scopeMasteredCount} / {scopeBosses.length} dominados
          {scopeLabels.length > 0 && (
            <span className="ml-1.5 text-[#8D8478]">· {scopeLabels.join(' · ')}</span>
          )}
        </div>
      </div>

      {/* Search + Game & Meter Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D756B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar jefe, zona o número (#001-#${String(BOSSES.length).padStart(3, '0')})...`}
              className="min-h-[44px] w-full rounded-lg border border-[#28221D] bg-[#151311] pl-10 pr-4 text-sm text-[#EDE7DC] placeholder-[#7D756B] focus:border-[#C89B54] focus:outline-none"
            />
          </div>

          <SoulSelect
            ariaLabel="Filtrar por compás"
            menuAriaLabel="Opciones de compás"
            value={meterFilter}
            onChange={setMeterFilter}
            options={METER_OPTIONS}
            className="w-full max-w-full sm:w-auto sm:min-w-[205px]"
            buttonClassName="min-h-[44px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 max-w-full">
          {GAME_FILTERS.map((game) => (
            <button
              key={game}
              type="button"
              onClick={() => setGameFilter(game)}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                gameFilter === game
                  ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                  : 'border border-[#25201C] bg-[#151311] text-[#9D9488] hover:text-[#EDE7DC]'
              }`}
            >
              {game}
            </button>
          ))}
        </div>
      </div>

      {/* Boss Grid */}
      {paginatedBosses.length === 0 ? (
        <div className="rounded-xl border border-[#26211D] bg-[#151311] p-10 text-center">
          <p className="text-sm text-[#9D9488]">
            Ningún jefe coincide con los filtros actuales.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {paginatedBosses.map((boss) => {
            const isSelectedPlaying = activeBossId === boss.id && isPlaying;
            const p1 = boss.phases[0];
            const p2 = boss.phases[1];
            const isMastered = masteredSet.has(boss.id);

            return (
              <div
                key={boss.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#26211D] bg-[#151311] transition-colors hover:border-[#C89B54]/50"
              >
                {/* Artwork / Crest */}
                <button
                  type="button"
                  onClick={() => onOpenBossPage(boss, false)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#0E0C0A] text-left focus-visible:outline-2 focus-visible:outline-[#C89B54]"
                >
                  {boss.image && !failedImages[boss.id] ? (
                    <img
                      src={
                        boss.image.startsWith('/')
                          ? `${import.meta.env.BASE_URL}${boss.image.slice(1)}`
                          : boss.image
                      }
                      alt={`Ilustración de ${boss.name}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [boss.id]: true }))
                      }
                      className="h-full w-full object-cover object-[center_20%] transition-transform duration-300 group-hover:scale-[1.03]"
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
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#151311] via-transparent to-transparent"
                    aria-hidden="true"
                  />
                </button>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8D8478]">
                      <span className="font-mono font-semibold tabular-nums text-[#C89B54]">
                        #{boss.dexNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{boss.game}</span>
                      {isMastered && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#C89B54]">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Dominado
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenBossPage(boss, false)}
                      className="mt-1 block w-full text-left font-display text-base font-semibold text-[#EDE7DC] transition-colors group-hover:text-[#C89B54]"
                    >
                      {boss.name}
                    </button>

                    <p className="mt-0.5 text-xs text-[#9D9488] truncate">{boss.area}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#221D19] pt-3">
                    <div className="min-w-0 font-mono text-xs tabular-nums text-[#C5BDB1]">
                      <span>
                        {p1.bpm} BPM · {p1.timeSignature}
                      </span>
                      {p2 && (
                        <span className="text-[#8D8478]">
                          {' '}
                          → {p2.bpm} ({p2.timeSignature})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePlayBoss(boss)}
                        aria-label={
                          isSelectedPlaying
                            ? `Pausar tema de ${boss.name}`
                            : `Reproducir tema de ${boss.name}`
                        }
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                          isSelectedPlaying
                            ? 'border-[#D95338] bg-[#D95338]/15 text-[#D95338]'
                            : 'border-[#2D2722] bg-[#1A1714] text-[#C89B54] hover:border-[#C89B54]'
                        }`}
                      >
                        {isSelectedPlaying ? (
                          <Square className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenBossPage(boss, false)}
                        className="min-h-[36px] rounded-lg border border-[#2D2722] bg-[#1A1714] px-3 py-1.5 text-xs font-medium text-[#EDE7DC] transition-colors hover:border-[#C89B54]"
                      >
                        Abrir página
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex flex-col items-start justify-between gap-3 border-t border-[#25201C] pt-5 sm:flex-row sm:items-center">
          <span className="font-mono text-xs tabular-nums text-[#8D8478]">
            Página {currentPage} de {totalPages} · {filteredBosses.length} jefes
          </span>

          <div className="flex w-full flex-wrap items-center justify-center gap-1.5 sm:w-auto sm:justify-end">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#28221D] bg-[#151311] px-2.5 py-1.5 text-xs font-medium text-[#EDE7DC] disabled:opacity-40 hover:border-[#C89B54] sm:min-h-[38px] sm:px-3"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Anterior
            </button>

            {Array.from({ length: totalPages }).map((_, idx) => {
              const pNum = idx + 1;
              return (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`min-h-[36px] min-w-[34px] rounded-lg font-mono text-xs tabular-nums transition-colors sm:min-h-[38px] sm:min-w-[38px] ${
                    pNum === currentPage
                      ? 'bg-[#C89B54] text-[#0B0A09] font-semibold'
                      : 'border border-[#28221D] bg-[#151311] text-[#9D9488] hover:text-[#EDE7DC]'
                  }`}
                >
                  {pNum}
                </button>
              );
            })}

            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#28221D] bg-[#151311] px-2.5 py-1.5 text-xs font-medium text-[#EDE7DC] disabled:opacity-40 hover:border-[#C89B54] sm:min-h-[38px] sm:px-3"
            >
              Siguiente
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

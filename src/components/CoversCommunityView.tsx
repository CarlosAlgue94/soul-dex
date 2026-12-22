import React, { useMemo, useState } from 'react';
import { LogIn, LogOut, Plus } from 'lucide-react';
import { BOSSES } from '../data/bosses';
import { User } from '../firebase';
import {
  COVER_INSTRUMENTS,
  CoverInstrument,
  CoverRecord,
} from '../services/coversService';
import { CoverCard } from './CoverCard';

interface CoversCommunityViewProps {
  covers: CoverRecord[];
  loading: boolean;
  errorMsg: string | null;
  user: User | null;
  likedIds: Set<string>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenUpload: (defaultBossId?: string) => void;
  onToggleLike: (cover: CoverRecord) => Promise<void>;
  onDelete: (cover: CoverRecord) => Promise<void>;
  onJumpToBoss: (bossId: string) => void;
}

export const CoversCommunityView: React.FC<CoversCommunityViewProps> = ({
  covers,
  loading,
  errorMsg,
  user,
  likedIds,
  onSignIn,
  onSignOut,
  onOpenUpload,
  onToggleLike,
  onDelete,
  onJumpToBoss,
}) => {
  const [bossFilter, setBossFilter] = useState<string>('all');
  const [instrumentFilter, setInstrumentFilter] = useState<'all' | CoverInstrument>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'likes'>('recent');

  const visibleCovers = useMemo(() => {
    const filtered = covers.filter((c) => {
      if (bossFilter !== 'all' && c.bossId !== bossFilter) return false;
      if (instrumentFilter !== 'all' && c.instrument !== instrumentFilter) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'likes') return b.likesCount - a.likesCount;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [bossFilter, covers, instrumentFilter, sortBy]);

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      {/* Header & Account Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#25201C] pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#EDE7DC] sm:text-3xl">
            Covers de la Comunidad
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#9D9488]">
            Escucha interpretaciones en guitarra, piano, violín y otros instrumentos compartidas por jugadores de SoulDex, o sube tu propia versión.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2 text-xs text-[#C5BDB1]">
              <span className="max-w-[160px] truncate">{user.displayName || user.email}</span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2C2620] bg-[#151311] px-3 py-1.5 text-xs text-[#9D9488] hover:text-[#EDE7DC] whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Salir
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2E2822] bg-[#151311] px-4 py-2 text-xs font-medium text-[#EDE7DC] hover:border-[#C89B54] whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
              Entrar con Google
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenUpload()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#C89B54] px-4 py-2 text-xs font-semibold text-[#0B0A09] transition-colors hover:bg-[#D8AD68] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Subir o grabar cover
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <select
            aria-label="Filtrar por jefe"
            value={bossFilter}
            onChange={(e) => setBossFilter(e.target.value)}
            className="min-h-[40px] w-full max-w-full rounded-lg border border-[#26211D] bg-[#151311] px-3 text-xs text-[#EDE7DC] focus:border-[#C89B54] focus:outline-none sm:w-auto sm:max-w-[260px]"
          >
            <option value="all">Todos los jefes</option>
            {BOSSES.map((b) => (
              <option key={b.id} value={b.id}>
                #{b.dexNumber} {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por instrumento"
            value={instrumentFilter}
            onChange={(e) => setInstrumentFilter(e.target.value as 'all' | CoverInstrument)}
            className="min-h-[40px] w-full max-w-full rounded-lg border border-[#26211D] bg-[#151311] px-3 text-xs text-[#EDE7DC] focus:border-[#C89B54] focus:outline-none sm:w-auto"
          >
            <option value="all">Todos los instrumentos</option>
            {COVER_INSTRUMENTS.map((inst) => (
              <option key={inst} value={inst}>
                {inst}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#25201C] bg-[#151311] p-1">
          <button
            type="button"
            onClick={() => setSortBy('recent')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sortBy === 'recent'
                ? 'bg-[#28221D] text-[#EDE7DC]'
                : 'text-[#8D8478] hover:text-[#EDE7DC]'
            }`}
          >
            Recientes
          </button>
          <button
            type="button"
            onClick={() => setSortBy('likes')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sortBy === 'likes'
                ? 'bg-[#28221D] text-[#EDE7DC]'
                : 'text-[#8D8478] hover:text-[#EDE7DC]'
            }`}
          >
            Más aplaudidos
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#D95338]/40 bg-[#D95338]/10 px-4 py-3 text-xs text-[#F2B89B]"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-44 rounded-xl border border-[#241F1B] bg-[#13110F] p-5"
            >
              <div className="h-3 w-1/3 rounded bg-[#221D19]" />
              <div className="mt-3 h-5 w-2/3 rounded bg-[#221D19]" />
              <div className="mt-8 h-9 w-full rounded bg-[#1D1916]" />
            </div>
          ))}
        </div>
      ) : visibleCovers.length === 0 ? (
        <div className="rounded-xl border border-[#26211D] bg-[#151311] p-10 text-center">
          <h2 className="font-display text-lg font-semibold text-[#EDE7DC]">
            Aún no hay covers en esta categoría
          </h2>
          <p className="mt-2 text-sm text-[#9D9488]">
            Sé el primero en grabar o subir tu versión con guitarra, piano o cualquier instrumento.
          </p>
          <button
            type="button"
            onClick={() => onOpenUpload(bossFilter === 'all' ? undefined : bossFilter)}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#C89B54] px-5 py-2.5 text-xs font-semibold text-[#0B0A09] hover:bg-[#D8AD68]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Subir primer cover
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {visibleCovers.map((cover) => (
            <CoverCard
              key={cover.id}
              cover={cover}
              currentUserId={user?.uid ?? null}
              isLiked={likedIds.has(cover.id)}
              onToggleLike={onToggleLike}
              onDelete={onDelete}
              onJumpToBoss={onJumpToBoss}
            />
          ))}
        </div>
      )}
    </section>
  );
};

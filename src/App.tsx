import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Disc3,
  Music2,
} from 'lucide-react';
import { BOSSES, BossEntry } from './data/bosses';
import { bossSynth } from './audio/bossSynthEngine';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutUser,
  User,
} from './firebase';
import {
  CoverRecord,
  deleteCoverById,
  fetchPublicCovers,
  fetchUserLikedCoverIds,
  toggleCoverLike,
} from './services/coversService';
import { BossDetailStage } from './components/BossDetailStage';
import { BpmComparator } from './components/BpmComparator';
import { CodexGridView } from './components/CodexGridView';
import { CoversCommunityView } from './components/CoversCommunityView';
import { CoverUploadModal } from './components/CoverUploadModal';
import { FloatingMiniPlayer } from './components/FloatingMiniPlayer';
import { RhythmGuideView } from './components/RhythmGuideView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type AppRoute =
  | { view: 'codex' }
  | { view: 'boss'; bossId: string }
  | { view: 'covers' }
  | { view: 'comparator' }
  | { view: 'guide' };

const MASTERED_STORAGE_KEY = 'souldex-mastered-bosses-v1';
const ACTIVE_BOSS_STORAGE_KEY = 'souldex-active-boss-v1';

function parseHashRoute(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash.startsWith('boss/')) {
    const id = hash.slice('boss/'.length).trim();
    if (BOSSES.some((b) => b.id === id)) {
      return { view: 'boss', bossId: id };
    }
  }
  if (hash === 'covers') return { view: 'covers' };
  if (hash === 'comparador') return { view: 'comparator' };
  if (hash === 'guia') return { view: 'guide' };
  return { view: 'codex' };
}

function writeHashRoute(route: AppRoute) {
  let target = '#/codice';
  if (route.view === 'boss') target = `#/boss/${route.bossId}`;
  else if (route.view === 'covers') target = '#/covers';
  else if (route.view === 'comparator') target = '#/comparador';
  else if (route.view === 'guide') target = '#/guia';

  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

export default function App() {
  const [initialRoute] = useState<AppRoute>(() => parseHashRoute());
  const [view, setView] = useState<'codex' | 'boss' | 'covers' | 'comparator' | 'guide'>(
    initialRoute.view
  );

  const [selectedBossId, setSelectedBossId] = useState<string>(() => {
    if (initialRoute.view === 'boss') return initialRoute.bossId;
    try {
      const saved = localStorage.getItem(ACTIVE_BOSS_STORAGE_KEY);
      if (saved && BOSSES.some((b) => b.id === saved)) return saved;
    } catch {
      // Ignore storage failures
    }
    return BOSSES[0].id;
  });

  const [activePhaseIndex, setActivePhaseIndex] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [hasSessionPlayback, setHasSessionPlayback] = useState(false);
  const [metronomeEnabled, setMetronomeEnabled] = useState(true);
  const [metronomeOnly, setMetronomeOnly] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [volume, setVolume] = useState(0.78);

  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(MASTERED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  // Firebase Auth & Community Covers state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [covers, setCovers] = useState<CoverRecord[]>([]);
  const [coversLoading, setCoversLoading] = useState(true);
  const [coversError, setCoversError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDefaultBossId, setUploadDefaultBossId] = useState<string | undefined>(undefined);

  const selectedBossIndex = useMemo(() => {
    const idx = BOSSES.findIndex((b) => b.id === selectedBossId);
    return idx >= 0 ? idx : 0;
  }, [selectedBossId]);

  const selectedBoss = BOSSES[selectedBossIndex] ?? BOSSES[0];
  const prevBoss = BOSSES[(selectedBossIndex - 1 + BOSSES.length) % BOSSES.length];
  const nextBoss = BOSSES[(selectedBossIndex + 1) % BOSSES.length];

  const activePhase = selectedBoss.phases[activePhaseIndex] ?? selectedBoss.phases[0];

  // Sync with browser back/forward hash navigation
  useEffect(() => {
    const handleHashChange = () => {
      const route = parseHashRoute();
      setView(route.view);
      if (route.view === 'boss') {
        setSelectedBossId(route.bossId);
        setActivePhaseIndex(0);
        const targetBoss = BOSSES.find((b) => b.id === route.bossId);
        if (targetBoss && bossSynth.getIsPlaying()) {
          bossSynth.playPhase(targetBoss.phases[0], true);
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateTo = useCallback((route: AppRoute) => {
    setView(route.view);
    if (route.view === 'boss') {
      setSelectedBossId(route.bossId);
    }
    writeHashRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Subscribe to Firebase Auth readiness
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshCovers = useCallback(async () => {
    setCoversLoading(true);
    setCoversError(null);
    try {
      const list = await fetchPublicCovers();
      setCovers(list);
      if (auth.currentUser) {
        const liked = await fetchUserLikedCoverIds(
          list.map((c) => c.id),
          auth.currentUser.uid
        );
        setLikedIds(liked);
      } else {
        setLikedIds(new Set());
      }
    } catch {
      setCoversError('No se pudieron cargar los covers compartidos en este momento.');
    } finally {
      setCoversLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    void refreshCovers();
  }, [authReady, user?.uid, refreshCovers]);

  useEffect(() => {
    return bossSynth.subscribe(() => {
      const playing = bossSynth.getIsPlaying();
      setIsPlaying(playing);
      if (playing) {
        setHasSessionPlayback(true);
      }
      setMetronomeEnabled(bossSynth.getMetronome());
      setMetronomeOnly(bossSynth.getMetronomeOnly());
      setSpeedMultiplier(bossSynth.getSpeedMultiplier());
      setVolume(bossSynth.getVolume());
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MASTERED_STORAGE_KEY, JSON.stringify(masteredIds));
    } catch {
      // Ignore storage errors
    }
  }, [masteredIds]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_BOSS_STORAGE_KEY, selectedBossId);
    } catch {
      // Ignore storage errors
    }
  }, [selectedBossId]);

  const selectedBossCovers = useMemo(
    () => covers.filter((c) => c.bossId === selectedBoss.id),
    [covers, selectedBoss.id]
  );

  const openBossPage = useCallback(
    (boss: BossEntry, phaseIndex = 0, autoPlay = false) => {
      const safePhaseIdx = Math.min(phaseIndex, boss.phases.length - 1);
      setSelectedBossId(boss.id);
      setActivePhaseIndex(safePhaseIdx);
      const nextPhase = boss.phases[safePhaseIdx] ?? boss.phases[0];

      if (autoPlay || bossSynth.getIsPlaying()) {
        bossSynth.playPhase(nextPhase, true);
      }
      navigateTo({ view: 'boss', bossId: boss.id });
    },
    [navigateTo]
  );

  const handleQuickToggleBoss = useCallback(
    (boss: BossEntry) => {
      if (selectedBossId === boss.id && isPlaying) {
        bossSynth.stop();
        return;
      }
      setSelectedBossId(boss.id);
      setActivePhaseIndex(0);
      bossSynth.playPhase(boss.phases[0], true);
    },
    [isPlaying, selectedBossId]
  );

  const handleQuickTogglePhase = useCallback(
    (boss: BossEntry, phaseIndex: number) => {
      const safeIdx = Math.min(phaseIndex, boss.phases.length - 1);
      if (selectedBossId === boss.id && activePhaseIndex === safeIdx && isPlaying) {
        bossSynth.stop();
        return;
      }
      setSelectedBossId(boss.id);
      setActivePhaseIndex(safeIdx);
      const targetPhase = boss.phases[safeIdx] ?? boss.phases[0];
      bossSynth.playPhase(targetPhase, true);
    },
    [activePhaseIndex, isPlaying, selectedBossId]
  );

  const handleSelectPhase = useCallback(
    (index: number) => {
      setActivePhaseIndex(index);
      const nextPhase = selectedBoss.phases[index] ?? selectedBoss.phases[0];
      if (bossSynth.getIsPlaying()) {
        bossSynth.updatePhaseLive(nextPhase);
      }
    },
    [selectedBoss]
  );

  const handleTogglePlay = useCallback(() => {
    bossSynth.toggle(activePhase);
  }, [activePhase]);

  const handleDismissMiniPlayer = useCallback(() => {
    bossSynth.stop();
    setHasSessionPlayback(false);
  }, []);

  const handleOpenActiveBoss = useCallback(() => {
    navigateTo({ view: 'boss', bossId: selectedBoss.id });
  }, [navigateTo, selectedBoss.id]);

  const handleToggleMetronome = useCallback(() => {
    bossSynth.setMetronome(!metronomeEnabled);
  }, [metronomeEnabled]);

  const handleToggleMetronomeOnly = useCallback(() => {
    bossSynth.setMetronomeOnly(!metronomeOnly);
  }, [metronomeOnly]);

  const handleChangeSpeed = useCallback((speed: number) => {
    bossSynth.setSpeedMultiplier(speed);
  }, []);

  const handleChangeVolume = useCallback((vol: number) => {
    bossSynth.setVolume(vol);
  }, []);

  const handleToggleMastered = useCallback((bossId: string) => {
    setMasteredIds((prev) =>
      prev.includes(bossId) ? prev.filter((id) => id !== bossId) : [...prev, bossId]
    );
  }, []);

  const handleSignIn = useCallback(async () => {
    setCoversError(null);
    try {
      await signInWithGoogle();
    } catch {
      setCoversError('No se pudo completar el inicio de sesión con Google.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const handleOpenUpload = useCallback((bossId?: string) => {
    setUploadDefaultBossId(bossId);
    setUploadModalOpen(true);
  }, []);

  const handleCoverPublished = useCallback((newCover: CoverRecord) => {
    setCovers((prev) => [newCover, ...prev]);
  }, []);

  const handleToggleLike = useCallback(
    async (cover: CoverRecord) => {
      if (!auth.currentUser) {
        await handleSignIn();
        return;
      }
      const currentlyLiked = likedIds.has(cover.id);
      try {
        const nextLiked = await toggleCoverLike(cover.id, currentlyLiked);
        setLikedIds((prev) => {
          const copy = new Set(prev);
          if (nextLiked) copy.add(cover.id);
          else copy.delete(cover.id);
          return copy;
        });
        setCovers((prev) =>
          prev.map((c) =>
            c.id === cover.id
              ? { ...c, likesCount: Math.max(0, c.likesCount + (nextLiked ? 1 : -1)) }
              : c
          )
        );
      } catch {
        setCoversError('No se pudo registrar tu aplauso.');
      }
    },
    [handleSignIn, likedIds]
  );

  const handleDeleteCover = useCallback(async (cover: CoverRecord) => {
    try {
      await deleteCoverById(cover);
      setCovers((prev) => prev.filter((c) => c.id !== cover.id));
    } catch {
      setCoversError('No se pudo eliminar el cover.');
    }
  }, []);

  const handleJumpToBossFromCover = useCallback(
    (bossId: string) => {
      const boss = BOSSES.find((b) => b.id === bossId);
      if (boss) openBossPage(boss, 0, false);
    },
    [openBossPage]
  );

  const showMiniPlayer = hasSessionPlayback && view !== 'boss';

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip bg-[#0B0A09] text-[#EDE7DC] ${
        showMiniPlayer ? 'pb-36 md:pb-24' : 'pb-20 md:pb-8'
      }`}
    >
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#221D19] bg-[#0B0A09]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
          {/* Zone 1: Single text element Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo({ view: 'codex' })}
            title="Volver al Códice"
            aria-label="SoulDex — Volver al inicio del Códice"
            className="group relative inline-flex cursor-pointer items-center py-1 font-display text-lg font-bold tracking-wide text-[#EDE7DC] transition-colors duration-200 hover:text-[#C89B54] hover:[text-shadow:0_0_14px_rgba(200,155,84,0.3)] active:scale-95 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C89B54]"
          >
            SoulDex
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-[1.5px] origin-center scale-x-0 bg-[#C89B54] transition-transform duration-200 ease-out group-hover:scale-x-100"
            />
          </button>

          {/* Zone 2: 4 concise single-line text navigation links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => navigateTo({ view: 'codex' })}
              className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                view === 'codex' || view === 'boss'
                  ? 'border-[#C89B54] text-[#EDE7DC]'
                  : 'border-transparent text-[#9D9488] hover:text-[#EDE7DC]'
              }`}
            >
              Códice
            </button>
            <button
              type="button"
              onClick={() => navigateTo({ view: 'covers' })}
              className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                view === 'covers'
                  ? 'border-[#C89B54] text-[#EDE7DC]'
                  : 'border-transparent text-[#9D9488] hover:text-[#EDE7DC]'
              }`}
            >
              Covers
            </button>
            <button
              type="button"
              onClick={() => navigateTo({ view: 'comparator' })}
              className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                view === 'comparator'
                  ? 'border-[#C89B54] text-[#EDE7DC]'
                  : 'border-transparent text-[#9D9488] hover:text-[#EDE7DC]'
              }`}
            >
              Comparador BPM
            </button>
            <button
              type="button"
              onClick={() => navigateTo({ view: 'guide' })}
              className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                view === 'guide'
                  ? 'border-[#C89B54] text-[#EDE7DC]'
                  : 'border-transparent text-[#9D9488] hover:text-[#EDE7DC]'
              }`}
            >
              Guía de Compás
            </button>
          </nav>

          {/* Zone 3: Primary Action (PWA Install) */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-3.5 py-5 sm:px-6 sm:py-6 lg:py-8">
        {view === 'codex' && (
          <CodexGridView
            activeBossId={selectedBoss.id}
            isPlaying={isPlaying}
            masteredIds={masteredIds}
            onOpenBossPage={(boss, autoPlay) => openBossPage(boss, 0, autoPlay)}
            onTogglePlayBoss={handleQuickToggleBoss}
          />
        )}

        {view === 'boss' && (
          <div className="mx-auto w-full max-w-6xl space-y-6">
            {/* Dedicated Boss Page Navigation Header */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#241F1B] pb-4">
              <button
                type="button"
                onClick={() => navigateTo({ view: 'codex' })}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2C2620] bg-[#151311] px-3 py-2 text-xs font-medium text-[#EDE7DC] transition-colors hover:border-[#C89B54]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
                Volver al Códice
              </button>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => openBossPage(prevBoss, 0, false)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#2C2620] bg-[#151311] px-2.5 py-2 text-xs text-[#C5BDB1] transition-colors hover:border-[#C89B54] hover:text-[#EDE7DC] sm:gap-1.5 sm:px-3"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="font-mono tabular-nums">#{prevBoss.dexNumber}</span>
                  <span className="hidden sm:inline truncate max-w-[140px]">
                    {prevBoss.name}
                  </span>
                </button>

                <span className="font-mono text-xs tabular-nums text-[#8D8478] px-1">
                  {selectedBossIndex + 1} / {BOSSES.length}
                </span>

                <button
                  type="button"
                  onClick={() => openBossPage(nextBoss, 0, false)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#2C2620] bg-[#151311] px-2.5 py-2 text-xs text-[#C5BDB1] transition-colors hover:border-[#C89B54] hover:text-[#EDE7DC] sm:gap-1.5 sm:px-3"
                >
                  <span className="hidden sm:inline truncate max-w-[140px]">
                    {nextBoss.name}
                  </span>
                  <span className="font-mono tabular-nums">#{nextBoss.dexNumber}</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <BossDetailStage
              boss={selectedBoss}
              activePhaseIndex={activePhaseIndex}
              onSelectPhase={handleSelectPhase}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              metronomeEnabled={metronomeEnabled}
              onToggleMetronome={handleToggleMetronome}
              metronomeOnly={metronomeOnly}
              onToggleMetronomeOnly={handleToggleMetronomeOnly}
              speedMultiplier={speedMultiplier}
              onChangeSpeed={handleChangeSpeed}
              volume={volume}
              onChangeVolume={handleChangeVolume}
              isMastered={masteredIds.includes(selectedBoss.id)}
              onToggleMastered={handleToggleMastered}
              bossCovers={selectedBossCovers}
              currentUserId={user?.uid ?? null}
              likedIds={likedIds}
              onOpenUploadForBoss={(bossId) => handleOpenUpload(bossId)}
              onToggleLike={handleToggleLike}
              onDeleteCover={handleDeleteCover}
            />
          </div>
        )}

        {view === 'covers' && (
          <CoversCommunityView
            covers={covers}
            loading={coversLoading}
            errorMsg={coversError}
            user={user}
            likedIds={likedIds}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onOpenUpload={handleOpenUpload}
            onToggleLike={handleToggleLike}
            onDelete={handleDeleteCover}
            onJumpToBoss={handleJumpToBossFromCover}
          />
        )}

        {view === 'comparator' && (
          <BpmComparator
            activeBossId={selectedBoss.id}
            isPlaying={isPlaying}
            onSelectAndPlay={(boss, phaseIdx) => openBossPage(boss, phaseIdx ?? 0, true)}
          />
        )}

        {view === 'guide' && (
          <RhythmGuideView
            activeBossId={selectedBoss.id}
            activePhaseIndex={activePhaseIndex}
            isPlaying={isPlaying}
            onPreviewPhase={handleQuickTogglePhase}
            onOpenBossPage={(boss, phaseIdx, autoPlay) =>
              openBossPage(boss, phaseIdx, autoPlay)
            }
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#25201C] bg-[#0B0A09]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => navigateTo({ view: 'codex' })}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              view === 'codex' ? 'text-[#C89B54]' : 'text-[#8D8478]'
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Códice</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ view: 'boss', bossId: selectedBoss.id })}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              view === 'boss' ? 'text-[#C89B54]' : 'text-[#8D8478]'
            }`}
          >
            <Disc3 className="h-4 w-4" aria-hidden="true" />
            <span>Jefe</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ view: 'covers' })}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              view === 'covers' ? 'text-[#C89B54]' : 'text-[#8D8478]'
            }`}
          >
            <Music2 className="h-4 w-4" aria-hidden="true" />
            <span>Covers</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ view: 'comparator' })}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              view === 'comparator' ? 'text-[#C89B54]' : 'text-[#8D8478]'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>BPM</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ view: 'guide' })}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              view === 'guide' ? 'text-[#C89B54]' : 'text-[#8D8478]'
            }`}
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Guía</span>
          </button>
        </div>
      </nav>

      <CoverUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        defaultBossId={uploadDefaultBossId}
        user={user}
        onSignIn={handleSignIn}
        onPublished={handleCoverPublished}
      />

      {showMiniPlayer && (
        <FloatingMiniPlayer
          boss={selectedBoss}
          phase={activePhase}
          isPlaying={isPlaying}
          metronomeOnly={metronomeOnly}
          onTogglePlay={handleTogglePlay}
          onOpenBoss={handleOpenActiveBoss}
          onDismiss={handleDismissMiniPlayer}
        />
      )}

      <OfflineIndicator hasMiniPlayer={showMiniPlayer} />
    </div>
  );
}

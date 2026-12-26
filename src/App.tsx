import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { io, type Socket } from 'socket.io-client';
import { CheckCircle2, Download, Gamepad2, ShieldCheck, X } from 'lucide-react';
import {
  apiFetch,
  auth,
  logOutFirebase,
  setSessionToken,
} from './lib/firebase';
import { TopNav, type AppRoute } from './components/TopNav';
import { HomeView } from './components/HomeView';
import { StoreView } from './components/StoreView';
import { GameDetailView } from './components/GameDetailView';
import { LibraryDashboardView } from './components/LibraryDashboardView';
import { ProfileView } from './components/ProfileView';
import { CoplayWorkspaceView } from './components/CoplayWorkspaceView';
import { CommsHubView } from './components/CommsHubView';
import { CommunityNewsSupportView } from './components/CommunityNewsSupportView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { LauncherInstallModal } from './components/LauncherInstallModal';
import { AnimeGamePlayerModal } from './components/AnimeGamePlayerModal';
import { BrowserGamePlayerModal } from './components/BrowserGamePlayerModal';
import { Splice3DGameModal } from './components/Splice3DGameModal';
import { AiConciergeDrawer } from './components/AiConciergeDrawer';
import { MtpLogo } from './components/BrandMark';
import { CurrencySelector } from './components/CurrencySelector';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CurrencyProvider } from './context/CurrencyContext';
import type { CatalogueQuery } from './utils/catalogueLogic';
import {
  ANIME_GAME_SLUG,
  SPLICE_3D_SLUG,
  isSplice3DGame,
} from './utils/animeGameEngine';
import { parseCallRoomFromSearch } from './utils/webrtcHelpers';
import {
  DEFAULT_COPLAY_ROOM_CODE,
  formatCoplayInviteSummary,
  parseCoplayParamsFromSearch,
  sanitizeCoplayRoomCode,
  type IncomingCoplayInvite,
} from './utils/coplayRoom';
import type {
  AchievementItem,
  FriendRecord,
  GameItem,
  GamingEventItem,
  LibraryEntry,
  NewsArticleItem,
  SupportTicketItem,
  UserProfile,
} from './types/mtp';

interface LeaderboardPlayer {
  id: number;
  username: string;
  displayName: string;
  avatarColor: string;
  xp: number;
  level: number;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem('mtp_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // default to dark
    }
    return 'dark';
  });

  const [initialCoplayParams] = useState(() => parseCoplayParamsFromSearch(window.location.search));
  const [initialCallRoom] = useState<string | null>(() => {
    try {
      return parseCallRoomFromSearch(window.location.search);
    } catch {
      return null;
    }
  });
  const [coplayRoomCode, setCoplayRoomCode] = useState<string>(
    () => initialCoplayParams.roomCode || DEFAULT_COPLAY_ROOM_CODE,
  );
  const [coplayGameSlug, setCoplayGameSlug] = useState<string | null>(
    () => initialCoplayParams.gameSlug,
  );
  const [route, setRoute] = useState<AppRoute>(() =>
    initialCoplayParams.roomCode || initialCoplayParams.autostart
      ? 'coplay'
      : initialCallRoom
        ? 'comms'
        : 'home',
  );
  const [selectedGame, setSelectedGame] = useState<GameItem | null>(null);
  const [preferTrailer, setPreferTrailer] = useState(false);
  const [storeSearch, setStoreSearch] = useState('');
  const [storeGenre, setStoreGenre] = useState('All');
  const [storePlatform, setStorePlatform] = useState('All');
  const [storePriceFilter, setStorePriceFilter] =
    useState<CatalogueQuery['priceFilter']>('all');

  const [games, setGames] = useState<GameItem[]>([]);
  const [loadingGames, setLoadingGames] = useState(true);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);

  const [news, setNews] = useState<NewsArticleItem[]>([]);
  const [events, setEvents] = useState<GamingEventItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPlayer[]>([]);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [installGame, setInstallGame] = useState<GameItem | null>(null);
  const [playableGame, setPlayableGame] = useState<GameItem | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [coplayLaunchNonce, setCoplayLaunchNonce] = useState(0);
  const [pendingCoplayInvite, setPendingCoplayInvite] = useState<{
    userId?: number | null;
    socketId?: string | null;
    displayName: string;
  } | null>(null);
  const [incomingCoplayInvite, setIncomingCoplayInvite] = useState<IncomingCoplayInvite | null>(null);

  const appSocketRef = useRef<Socket | null>(null);
  const activeInviteResponderRef = useRef<
    ((payload: {
      toSocketId: string;
      inviteId?: string;
      roomCode: string;
      status: 'accepted' | 'declined';
    }) => void) | null
  >(null);

  const handleRegisterInviteResponder = useCallback(
    (
      responder: ((payload: {
        toSocketId: string;
        inviteId?: string;
        roomCode: string;
        status: 'accepted' | 'declined';
      }) => void) | null,
    ) => {
      activeInviteResponderRef.current = responder;
    },
    [],
  );

  const handleClearPendingCoplayInvite = useCallback(() => {
    setPendingCoplayInvite(null);
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Global Socket.IO listener for live Co-Play invites when browsing Store/Home/Library/Hub/Admin
  useEffect(() => {
    if (route === 'coplay' || route === 'comms') {
      appSocketRef.current?.disconnect();
      appSocketRef.current = null;
      return;
    }

    const socket = io({
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
    });
    appSocketRef.current = socket;

    const identify = () => {
      socket.emit('presence:identify', {
        userId: user?.id ?? null,
        displayName: user?.displayName || 'Player',
        avatarColor: user?.avatarColor || '#0071e3',
        status: 'online',
      });
    };

    socket.on('connect', identify);
    socket.on('coplay:invite', (invite: IncomingCoplayInvite) => {
      setIncomingCoplayInvite(invite);
    });

    return () => {
      socket.disconnect();
      if (appSocketRef.current === socket) {
        appSocketRef.current = null;
      }
    };
  }, [route, user?.id, user?.displayName, user?.avatarColor]);

  // Apply Tailwind v4 dark class to documentElement
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('mtp_theme', theme);
    } catch {
      // ignore storage restrictions
    }
  }, [theme]);

  const fetchCatalogue = useCallback(async () => {
    setCatalogueError(null);
    try {
      const res = await fetch('/api/games');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load catalogue.');
      if (Array.isArray(data.games)) {
        setGames(data.games);
      }
    } catch (err) {
      setCatalogueError(
        err instanceof Error ? err.message : 'Unable to reach MTP Games catalogue.',
      );
    } finally {
      setLoadingGames(false);
    }
  }, []);

  const fetchContentHub = useCallback(async () => {
    try {
      const res = await fetch('/api/content/hub');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.news)) setNews(data.news);
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
    } catch {
      // non-fatal
    }
  }, []);

  const fetchUserData = useCallback(async () => {
    try {
      const [libRes, ticketRes, meRes] = await Promise.all([
        apiFetch('/api/library'),
        apiFetch('/api/support/tickets'),
        apiFetch('/api/auth/me'),
      ]);
      if (libRes.ok) {
        const libData = await libRes.json();
        if (Array.isArray(libData.library)) setLibrary(libData.library);
        if (Array.isArray(libData.wishlistIds)) setWishlistIds(libData.wishlistIds);
        if (Array.isArray(libData.achievements)) setAchievements(libData.achievements);
      }
      if (ticketRes.ok) {
        const tData = await ticketRes.json();
        if (Array.isArray(tData.tickets)) setTickets(tData.tickets);
      }
      if (meRes.ok) {
        const mData = await meRes.json();
        if (mData.user) setUser(mData.user);
      }
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    fetchCatalogue();
    fetchContentHub();
  }, [fetchCatalogue, fetchContentHub]);

  useEffect(() => {
    if (!games.length || playableGame) return;
    try {
      const auto = new URLSearchParams(window.location.search).get('autostart');
      if (auto === '3d') {
        const game3d = games.find((g) => g.slug === SPLICE_3D_SLUG);
        if (game3d) setPlayableGame(game3d);
      } else if (auto === '1') {
        const animeGame = games.find((g) => g.slug === ANIME_GAME_SLUG);
        if (animeGame) setPlayableGame(animeGame);
      }
    } catch {
      // ignore invalid query params
    }
  }, [games, playableGame]);

  // Hydrate Firebase Auth user if signed in with Google
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) return;
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            await fetchUserData();
          }
        }
      } catch {
        // ignore transient auth check error
      }
    });
    return () => unsub();
  }, [fetchUserData]);

  const handleAuthenticated = useCallback(
    async (authedUser: UserProfile) => {
      setUser(authedUser);
      await fetchUserData();
      notify(`Welcome back, ${authedUser.displayName}.`);
    },
    [fetchUserData, notify],
  );

  const handleSignOut = async () => {
    try {
      await logOutFirebase();
    } catch {
      // ignore if local session only
    }
    setSessionToken(null);
    setUser(null);
    setLibrary([]);
    setWishlistIds([]);
    setAchievements([]);
    setTickets([]);
    notify('Signed out of MTP Games.');
  };

  const handleNavigate = (nextRoute: AppRoute, presetFilter?: string) => {
    if (nextRoute === 'store') {
      if (
        presetFilter === 'all' ||
        presetFilter === 'free' ||
        presetFilter === 'paid' ||
        presetFilter === 'open-source' ||
        presetFilter === 'upcoming' ||
        presetFilter === 'specials' ||
        presetFilter === 'under-500' ||
        presetFilter === 'under-250'
      ) {
        setStorePriceFilter(presetFilter);
        setStoreGenre('All');
        setStorePlatform('All');
      } else if (presetFilter && presetFilter.startsWith('genre:')) {
        setStorePriceFilter('all');
        setStoreGenre(presetFilter.slice(6));
        setStorePlatform('All');
      } else if (presetFilter && presetFilter.startsWith('platform:')) {
        setStorePriceFilter('all');
        setStoreGenre('All');
        setStorePlatform(presetFilter.slice(9));
      } else if (!presetFilter) {
        setStorePriceFilter('all');
        setStoreGenre('All');
        setStorePlatform('All');
      }
      setStoreSearch('');
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectGame = (game: GameItem, autoTrailer = false) => {
    setSelectedGame(game);
    setPreferTrailer(autoTrailer);
    setRoute('game-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlayTogether = (game?: GameItem, customRoom?: string, inviteFriend?: FriendRecord) => {
    if (customRoom) {
      setCoplayRoomCode(sanitizeCoplayRoomCode(customRoom, DEFAULT_COPLAY_ROOM_CODE));
    }
    setCoplayGameSlug(game?.slug ?? null);
    setPendingCoplayInvite(
      inviteFriend
        ? {
            userId: inviteFriend.userId,
            displayName: inviteFriend.displayName,
          }
        : null,
    );
    setCoplayLaunchNonce((n) => n + 1);
    setPlayableGame(null);
    setRoute('coplay');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRespondCoplayInvite = (status: 'accepted' | 'declined') => {
    const invite = incomingCoplayInvite;
    if (!invite) return;

    const payload = {
      toSocketId: invite.fromSocketId,
      inviteId: invite.inviteId,
      roomCode: invite.roomCode,
      fromName: user?.displayName || 'Player',
      status,
    };

    if (appSocketRef.current?.connected) {
      appSocketRef.current.emit('coplay:invite-response', payload);
    } else if (activeInviteResponderRef.current) {
      activeInviteResponderRef.current({
        toSocketId: invite.fromSocketId,
        inviteId: invite.inviteId,
        roomCode: invite.roomCode,
        status,
      });
    }

    setIncomingCoplayInvite(null);

    if (status === 'accepted') {
      setCoplayRoomCode(sanitizeCoplayRoomCode(invite.roomCode, DEFAULT_COPLAY_ROOM_CODE));
      setCoplayGameSlug(invite.gameSlug || null);
      setPendingCoplayInvite(null);
      setCoplayLaunchNonce((n) => n + 1);
      setPlayableGame(null);
      setRoute('coplay');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      notify(`Declined ${invite.fromName}'s Co-Play invite.`);
    }
  };

  const handleQuickSearch = (query: string) => {
    setStoreSearch(query);
    setStoreGenre('All');
    setStorePriceFilter('all');
    setRoute('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSearch = () => {
    setRoute('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>(
        'input[aria-label="Filter store games"]',
      );
      input?.focus();
    }, 80);
  };

  const handleAddToLibrary = async (gameId: number) => {
    if (!user) {
      setAuthModalOpen(true);
      notify('Sign in to add titles to your MTP Library.');
      return;
    }
    const res = await apiFetch(`/api/library/${gameId}`, { method: 'POST' });
    if (res.ok) {
      await fetchUserData();
      notify('Added to your MTP Library.');
    }
  };

  const handleToggleWishlist = async (gameId: number) => {
    if (!user) {
      setAuthModalOpen(true);
      notify('Sign in to save titles to your wishlist.');
      return;
    }
    const res = await apiFetch(`/api/wishlist/${gameId}`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setWishlistIds((prev) =>
        data.wishlisted
          ? prev.includes(gameId)
            ? prev
            : [...prev, gameId]
          : prev.filter((id) => id !== gameId),
      );
      notify(data.wishlisted ? 'Saved to your wishlist.' : 'Removed from wishlist.');
    }
  };

  const handleOpenInstall = (game: GameItem) => {
    if (game.isOpenSource && !user) {
      setAuthModalOpen(true);
      notify('Sign in to install and track open-source packages in your MTP Library.');
      return;
    }
    setInstallGame(game);
  };

  const handleInstallCompleted = useCallback(
    async (gameId: number, installPath: string) => {
      if (!user) return;
      await apiFetch(`/api/library/${gameId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'installed', installPath }),
      });
      await Promise.all([fetchUserData(), fetchCatalogue()]);
      notify('Open-source package verified via SHA-256 and installed to Library.');
    },
    [user, fetchUserData, fetchCatalogue, notify],
  );

  const selectedLibraryEntry = selectedGame
    ? library.find((entry) => entry.gameId === selectedGame.id)
    : undefined;

  return (
    <CurrencyProvider>
    <div className="mtp-canvas min-h-screen flex flex-col bg-[#f5f5f7] text-[#1d1d1f] transition-colors dark:bg-[#050507] dark:text-[#f5f5f7]">
      <TopNav
        activeRoute={route}
        onNavigate={(r) => handleNavigate(r)}
        user={user}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
        onOpenSearch={handleOpenSearch}
        onOpenAi={() => setAiDrawerOpen(true)}
      />

      <main className="flex-1">
        {loadingGames && route === 'home' ? (
          <div className="mx-auto max-w-[1320px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
            <div className="h-14 animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.05]" />
            <div className="h-[440px] animate-pulse rounded-[24px] bg-black/[0.05] dark:bg-white/[0.05]" />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-[20px] bg-black/[0.05] dark:bg-white/[0.05]"
                />
              ))}
            </div>
          </div>
        ) : catalogueError && games.length === 0 ? (
          <div className="mx-auto max-w-lg px-4 py-20 text-center">
            <div className="luxury-surface rounded-[22px] border border-black/[0.08] bg-white p-8 dark:border-white/[0.1] dark:bg-[#111318]">
              <h1 className="font-display text-xl font-bold dark:text-white">Catalogue Temporarily Unavailable</h1>
              <p className="mt-2 text-sm text-[#6e6e73] dark:text-[#86868b]">{catalogueError}</p>
              <button
                type="button"
                onClick={fetchCatalogue}
                className="mt-5 h-10 rounded-full bg-[#1d1d1f] px-6 text-xs font-semibold text-white hover:bg-[#323236] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
              >
                Retry Connection
              </button>
            </div>
          </div>
        ) : (
          <>
            {route === 'home' && (
              <HomeView
                games={games}
                news={news}
                events={events}
                wishlistIds={wishlistIds}
                libraryCount={library.length}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                onSelectGame={handleSelectGame}
                onPlayBrowserGame={setPlayableGame}
                onToggleWishlist={handleToggleWishlist}
                onNavigate={handleNavigate}
                onQuickSearch={handleQuickSearch}
              />
            )}

            {route === 'store' && (
              <StoreView
                games={games}
                wishlistIds={wishlistIds}
                libraryCount={library.length}
                initialSearch={storeSearch}
                initialGenre={storeGenre}
                initialPriceFilter={storePriceFilter}
                initialPlatform={storePlatform}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                onSelectGame={handleSelectGame}
                onToggleWishlist={handleToggleWishlist}
                onNavigate={handleNavigate}
                onQuickSearch={handleQuickSearch}
              />
            )}

            {route === 'game-detail' && selectedGame && (
              <GameDetailView
                game={selectedGame}
                user={user}
                libraryEntry={selectedLibraryEntry}
                wishlisted={wishlistIds.includes(selectedGame.id)}
                wishlistCount={wishlistIds.length}
                libraryCount={library.length}
                preferTrailer={preferTrailer}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                onBack={() => handleNavigate('store')}
                onSelectGame={handleSelectGame}
                onAddToLibrary={handleAddToLibrary}
                onToggleWishlist={handleToggleWishlist}
                onOpenInstall={handleOpenInstall}
                onPlayBrowserGame={setPlayableGame}
                onPlayTogether={(g) => handlePlayTogether(g)}
                onOpenAuth={() => setAuthModalOpen(true)}
                onNavigate={handleNavigate}
                onQuickSearch={handleQuickSearch}
              />
            )}

            {route === 'library' && (
              <LibraryDashboardView
                user={user}
                games={games}
                library={library}
                wishlistIds={wishlistIds}
                achievements={achievements}
                tickets={tickets}
                onOpenAuth={() => setAuthModalOpen(true)}
                onSelectGame={handleSelectGame}
                onOpenInstall={handleOpenInstall}
                onPlayBrowserGame={setPlayableGame}
                onPlayTogether={(g) => handlePlayTogether(g)}
                onRefreshLibrary={fetchUserData}
                onUserUpdated={setUser}
                onNotify={notify}
              />
            )}

            {route === 'profile' && (
              <ProfileView
                user={user}
                games={games}
                library={library}
                wishlistIds={wishlistIds}
                achievements={achievements}
                onOpenAuth={() => setAuthModalOpen(true)}
                onSelectGame={handleSelectGame}
                onPlayBrowserGame={setPlayableGame}
                onPlayTogether={handlePlayTogether}
                onNavigate={handleNavigate}
                onUserUpdated={setUser}
                onNotify={notify}
              />
            )}

            {route === 'coplay' && (
              <CoplayWorkspaceView
                games={games}
                user={user}
                initialRoomCode={coplayRoomCode}
                initialGameSlug={coplayGameSlug}
                launchNonce={coplayLaunchNonce}
                pendingInviteTarget={pendingCoplayInvite}
                onClearPendingInvite={handleClearPendingCoplayInvite}
                onIncomingCoplayInvite={setIncomingCoplayInvite}
                onRegisterInviteResponder={handleRegisterInviteResponder}
                onSelectGameDetail={(g) => handleSelectGame(g)}
                onNotify={notify}
              />
            )}

            {route === 'comms' && (
              <CommsHubView
                user={user}
                initialMode={initialCallRoom ? 'call' : undefined}
                initialRoomCode={initialCallRoom || undefined}
                onOpenAuth={() => setAuthModalOpen(true)}
                onOpenCoplay={(room, friend) => handlePlayTogether(undefined, room, friend)}
                onIncomingCoplayInvite={setIncomingCoplayInvite}
                onRegisterInviteResponder={handleRegisterInviteResponder}
                onNotify={notify}
              />
            )}

            {route === 'hub' && (
              <CommunityNewsSupportView
                news={news}
                events={events}
                leaderboard={leaderboard}
                user={user}
                onNotify={notify}
              />
            )}

            {route === 'admin' && (
              <AdminDashboardView
                user={user}
                games={games}
                onAuthenticated={handleAuthenticated}
                onRefreshCatalogue={async () => {
                  await Promise.all([fetchCatalogue(), fetchContentHub()]);
                }}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Apple-Style Minimal Luxury Enterprise Footer */}
      <footer className="mt-20 border-t border-black/[0.06] bg-white/80 dark:border-white/[0.08] dark:bg-[#090a0f]">
        <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="space-y-4 md:col-span-4">
              <div className="flex items-center gap-2.5">
                <MtpLogo className="h-7 w-7" />
                <span className="font-display text-base font-bold tracking-[-0.02em] text-[#1d1d1f] dark:text-white">
                  MTP Games
                </span>
              </div>
              <p className="max-w-sm text-xs leading-relaxed text-[#6e6e73] dark:text-[#86868b]">
                © {new Date().getFullYear()} MTP Games Platform. All rights reserved. Commercial trademarks belong to their respective publishers. Regional Indian Rupee (₹) and global pricing included.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <CurrencySelector />
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0071e3] dark:text-[#0a84ff]" />
                  <span>DTLS-SRTP WebRTC</span>
                </span>
              </div>
            </div>

            <div className="space-y-3 md:col-span-2">
              <h3 className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Store
              </h3>
              <ul className="space-y-2.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
                <li>
                  <button type="button" onClick={() => handleNavigate('store', 'all')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Browse All ({games.length}+)
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavigate('store', 'specials')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Curated Offers
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavigate('store', 'under-500')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Under ₹500
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavigate('store', 'open-source')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Open Source
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3 md:col-span-2">
              <h3 className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Platform
              </h3>
              <ul className="space-y-2.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
                <li>
                  <button type="button" onClick={() => handleNavigate('library')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Library &amp; Wishlist
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handlePlayTogether()} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Play Together (Video + Chat)
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavigate('comms')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Voice &amp; Video Comms
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavigate('hub')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Community &amp; News
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavigate('admin')} className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white">
                    Admin Console
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3 md:col-span-4">
              <h3 className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Bundle &amp; Appearance
              </h3>
              <p className="text-xs leading-relaxed text-[#6e6e73] dark:text-[#86868b]">
                Download the complete MTP Games source bundle or switch between Obsidian Dark and Ceramic Light display modes.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <PWAInstallButton variant="footer" />
                <a
                  href="/api/deliverables/zip"
                  download="MTP-GAMES-COMPLETE-PROJECT.zip"
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-black/[0.08] bg-[#f5f5f7] px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Project ZIP</span>
                </a>
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="inline-flex h-9 items-center rounded-full border border-black/[0.08] bg-[#f5f5f7] px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
                >
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <LauncherInstallModal
        game={installGame}
        onClose={() => {
          const wasOpen = Boolean(installGame);
          setInstallGame(null);
          if (wasOpen && route === 'game-detail') {
            fetchUserData();
          }
        }}
        onInstallCompleted={handleInstallCompleted}
      />

      <AnimeGamePlayerModal
        open={Boolean(playableGame) && playableGame?.slug === ANIME_GAME_SLUG}
        gameTitle={playableGame?.title || 'Sakura Clash: Heartbeat Academy'}
        onClose={() => setPlayableGame(null)}
        onSessionComplete={async ({ endingTitle }) => {
          notify(`Unlocked: ${endingTitle}`);
          if (user && playableGame) {
            try {
              await apiFetch(`/api/library/${playableGame.id}`, { method: 'POST' });
              await apiFetch(`/api/library/${playableGame.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ addPlaytimeMinutes: 15 }),
              });
              await fetchUserData();
            } catch {
              // ignore tracking failure
            }
          }
        }}
      />

      <Splice3DGameModal
        open={Boolean(playableGame) && isSplice3DGame(playableGame?.slug || '')}
        gameTitle={playableGame?.title || 'SpliceDex 3D: Chimera Arena'}
        onClose={() => setPlayableGame(null)}
        onSessionComplete={async ({ captures }) => {
          notify(`SpliceDex Progress Saved (${captures}/30 Species Unlocked)`);
          if (user && playableGame) {
            try {
              await apiFetch(`/api/library/${playableGame.id}`, { method: 'POST' });
              await apiFetch(`/api/library/${playableGame.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ addPlaytimeMinutes: 15 }),
              });
              await fetchUserData();
            } catch {
              // ignore tracking failure
            }
          }
        }}
      />

      <BrowserGamePlayerModal
        open={
          Boolean(playableGame) &&
          playableGame?.slug !== ANIME_GAME_SLUG &&
          !isSplice3DGame(playableGame?.slug || '') &&
          Boolean(playableGame?.browserGameUrl)
        }
        gameTitle={playableGame?.title || 'Browser Game'}
        browserGameUrl={playableGame?.browserGameUrl || ''}
        onClose={() => setPlayableGame(null)}
        onPlayTogether={playableGame ? () => handlePlayTogether(playableGame) : undefined}
        onSessionComplete={async () => {
          if (user && playableGame) {
            try {
              await apiFetch(`/api/library/${playableGame.id}`, { method: 'POST' });
              await apiFetch(`/api/library/${playableGame.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ addPlaytimeMinutes: 5 }),
              });
              await fetchUserData();
            } catch {
              // ignore tracking failure
            }
          }
        }}
      />

      <AiConciergeDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        onSelectGame={(game) => handleSelectGame(game)}
        onPlayBrowserGame={(game) => setPlayableGame(game)}
      />

      {/* Global Real-Time Co-Play Game Invite Notification */}
      {incomingCoplayInvite && (
        <div
          role="alertdialog"
          aria-modal="false"
          aria-label="Incoming Co-Play game invite"
          data-testid="incoming-coplay-invite"
          className="fixed bottom-6 right-4 z-50 w-[min(92vw,390px)] rounded-2xl border border-[#0071e3]/35 bg-white/95 p-4 text-[#1d1d1f] shadow-2xl backdrop-blur-md dark:border-[#0a84ff]/40 dark:bg-[#101420]/95 dark:text-white"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold text-white shadow"
                style={{ backgroundColor: incomingCoplayInvite.fromAvatarColor || '#0071e3' }}
              >
                {incomingCoplayInvite.fromName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0071e3] dark:text-[#66b3ff]">
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>Live Co-Play Invite</span>
                </div>
                <p className="mt-0.5 text-xs font-semibold leading-snug text-[#1d1d1f] dark:text-white">
                  {formatCoplayInviteSummary(
                    incomingCoplayInvite.fromName,
                    incomingCoplayInvite.gameTitle,
                    incomingCoplayInvite.roomCode,
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIncomingCoplayInvite(null)}
              aria-label="Dismiss game invite"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#86868b] hover:bg-black/[0.06] hover:text-[#1d1d1f] dark:hover:bg-white/[0.1] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3.5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleRespondCoplayInvite('declined')}
              className="h-9 rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.06] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.12]"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => handleRespondCoplayInvite('accepted')}
              data-testid="accept-coplay-invite-btn"
              className="h-9 rounded-xl bg-[#0071e3] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed]"
            >
              Join Game
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="luxury-glass fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/[0.14] bg-[#14161c]/90 px-5 py-3 text-xs font-medium text-white shadow-2xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0a84ff]" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-[#86868b] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <OfflineIndicator />
    </div>
    </CurrencyProvider>
  );
}

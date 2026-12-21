import { useEffect, useState, useMemo } from 'react';
import {
  Library,
  HardDrive,
  Heart,
  Trophy,
  Settings,
  Play,
  Download,
  Trash2,
  Star,
  ExternalLink,
  Shield,
  LifeBuoy,
  Clock,
  Video,
} from 'lucide-react';
import { ResilientImage } from './BrandMark';
import { apiFetch } from '../lib/firebase';
import { computeXpLevel, validateSafeUrl, verifyLicenseForInstall } from '../utils/catalogueLogic';
import { isPlayableBrowserGame } from '../utils/animeGameEngine';
import { getPackageFileExt, isValidDownloadPackageUrl } from '../utils/browserGameZip';
import type {
  AchievementItem,
  GameItem,
  LibraryEntry,
  SupportTicketItem,
  UserProfile,
} from '../types/mtp';

type DashboardTab =
  | 'overview'
  | 'library'
  | 'installed'
  | 'wishlist'
  | 'achievements'
  | 'tickets'
  | 'settings';

interface LibraryDashboardViewProps {
  user: UserProfile | null;
  games: GameItem[];
  library: LibraryEntry[];
  wishlistIds: number[];
  achievements: AchievementItem[];
  tickets: SupportTicketItem[];
  onOpenAuth: () => void;
  onSelectGame: (game: GameItem) => void;
  onOpenInstall: (game: GameItem) => void;
  onPlayBrowserGame?: (game: GameItem) => void;
  onPlayTogether?: (game: GameItem) => void;
  onRefreshLibrary: () => Promise<void>;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
}

export function LibraryDashboardView({
  user,
  games,
  library,
  wishlistIds,
  achievements,
  tickets,
  onOpenAuth,
  onSelectGame,
  onOpenInstall,
  onPlayBrowserGame,
  onPlayTogether,
  onRefreshLibrary,
  onUserUpdated,
  onNotify,
}: LibraryDashboardViewProps) {
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [libFilter, setLibFilter] = useState<'all' | 'installed' | 'favorites'>('all');
  const [libSearch, setLibSearch] = useState('');

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [status, setStatus] = useState(user?.status || 'online');
  const [showOnline, setShowOnline] = useState(user?.privacySettings?.showOnlineStatus ?? true);
  const [allowCalls, setAllowCalls] = useState(user?.privacySettings?.allowIncomingCalls ?? true);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setBio(user.bio || '');
    setStatus(user.status || 'online');
    setShowOnline(user.privacySettings?.showOnlineStatus ?? true);
    setAllowCalls(user.privacySettings?.allowIncomingCalls ?? true);
  }, [user]);

  const wishlistGames = useMemo(
    () => games.filter((g) => wishlistIds.includes(g.id)),
    [games, wishlistIds],
  );

  const installedEntries = useMemo(
    () => library.filter((l) => l.status === 'installed'),
    [library],
  );

  const totalPlaytimeHours = useMemo(
    () => (library.reduce((acc, item) => acc + item.playtimeMinutes, 0) / 60).toFixed(1),
    [library],
  );

  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return library.filter((entry) => {
      if (libFilter === 'installed' && entry.status !== 'installed') return false;
      if (libFilter === 'favorites' && !entry.isFavorite) return false;
      if (q && !entry.game.title.toLowerCase().includes(q) && !entry.game.genre.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [library, libFilter, libSearch]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 dark:border-zinc-800 dark:bg-[#10101A]">
          <Library className="mx-auto h-10 w-10 text-violet-500" />
          <h1 className="font-display mt-4 text-2xl font-bold text-zinc-950 dark:text-white">
            Your MTP Library & Player Dashboard
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Sign in with Google or create an MTP Games account to sync owned games, track open-source launcher installs, earn XP achievements, and manage privacy settings.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-6 h-11 rounded-lg bg-violet-600 px-6 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Sign In or Create Account
          </button>
        </div>
      </div>
    );
  }

  const xpInfo = computeXpLevel(user.xp);

  const handleToggleFavorite = async (entry: LibraryEntry) => {
    await apiFetch(`/api/library/${entry.gameId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFavorite: !entry.isFavorite }),
    });
    await onRefreshLibrary();
  };

  const handleLaunchGame = async (entry: LibraryEntry) => {
    if (isPlayableBrowserGame(entry.game.slug, entry.game.browserGameUrl) && onPlayBrowserGame) {
      onPlayBrowserGame(entry.game);
      return;
    }
    await apiFetch(`/api/library/${entry.gameId}`, {
      method: 'PATCH',
      body: JSON.stringify({ addPlaytimeMinutes: 30 }),
    });
    await onRefreshLibrary();
    onNotify(`Launched ${entry.game.title} — +30 min session tracked in MTP Library.`);
  };

  const handleUninstall = async (entry: LibraryEntry) => {
    await apiFetch(`/api/library/${entry.gameId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'uninstalled', installPath: '' }),
    });
    await onRefreshLibrary();
    onNotify(`Uninstalled ${entry.game.title} from local library.`);
  };

  const handleRemoveFromLibrary = async (entry: LibraryEntry) => {
    await apiFetch(`/api/library/${entry.gameId}`, { method: 'DELETE' });
    await onRefreshLibrary();
    onNotify(`Removed ${entry.game.title} from your library.`);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          bio,
          status,
          privacySettings: {
            showOnlineStatus: showOnline,
            allowFriendRequests: true,
            allowIncomingCalls: allowCalls,
            publicLibrary: true,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onUserUpdated(data.user);
        onNotify('Profile and privacy preferences saved.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const sidebarItems: Array<{ id: DashboardTab; label: string; icon: typeof Library; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: Clock },
    { id: 'library', label: 'My Library', icon: Library, count: library.length },
    { id: 'installed', label: 'Installed Games', icon: HardDrive, count: installedEntries.length },
    { id: 'wishlist', label: 'Wishlist', icon: Heart, count: wishlistGames.length },
    { id: 'achievements', label: 'Achievements', icon: Trophy, count: achievements.filter((a) => a.unlocked).length },
    { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy, count: tickets.length },
    { id: 'settings', label: 'Profile & Privacy', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sidebar */}
        <aside className="lg:col-span-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#10101A]">
            <div className="flex items-center gap-3.5 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-lg font-bold text-white"
                style={{ backgroundColor: user.avatarColor || '#7C3AED' }}
              >
                {user.displayName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-base font-bold text-zinc-950 dark:text-white">
                  {user.displayName}
                </p>
                <p className="truncate text-xs text-zinc-500">
                  @{user.username} · Level {xpInfo.level}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-xs text-zinc-500">
                <span>XP Progress</span>
                <span className="font-mono-tabular">
                  {user.xp} XP ({xpInfo.progressPct}%)
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full bg-violet-600"
                  style={{ width: `${xpInfo.progressPct}%` }}
                />
              </div>
            </div>

            <nav aria-label="Dashboard modules" className="mt-5 space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-violet-600/10 text-violet-600 dark:text-violet-400'
                        : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span className="font-mono-tabular text-xs opacity-75">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <section className="space-y-6 lg:col-span-9">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: 'Owned Games', value: String(library.length) },
                  { label: 'Installed Packages', value: String(installedEntries.length) },
                  { label: 'Tracked Playtime', value: `${totalPlaytimeHours} hrs` },
                  { label: 'Wishlist Saved', value: String(wishlistGames.length) },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#10101A]"
                  >
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                    <p className="font-mono-tabular mt-2 text-2xl font-bold text-zinc-950 dark:text-white">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]">
                <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  Recent Library Activity
                </h2>
                {library.length === 0 ? (
                  <p className="mt-3 text-sm text-zinc-500">
                    Your library is currently empty. Add any game from the Store to track playtime and installations.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
                    {library.slice(0, 6).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                      >
                        <div className="flex items-center gap-3.5">
                          <ResilientImage
                            src={entry.game.coverArt}
                            fallbackSrc={entry.game.heroBanner}
                            alt={entry.game.title}
                            variant="card"
                            className="h-12 w-20 rounded-lg object-cover"
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() => onSelectGame(entry.game)}
                              className="font-display text-sm font-semibold text-zinc-950 hover:text-violet-500 dark:text-white"
                            >
                              {entry.game.title}
                            </button>
                            <p className="font-mono-tabular text-xs text-zinc-500">
                              {entry.status} · {(entry.playtimeMinutes / 60).toFixed(1)} hrs played ·{' '}
                              {entry.game.sizeGb} GB
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {entry.status === 'installed' || isPlayableBrowserGame(entry.game.slug, entry.game.browserGameUrl) ? (
                            <button
                              type="button"
                              onClick={() => handleLaunchGame(entry)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Play</span>
                            </button>
                          ) : verifyLicenseForInstall(entry.game).canDirectInstall ? (
                            <button
                              type="button"
                              onClick={() => onOpenInstall(entry.game)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Install</span>
                            </button>
                          ) : isValidDownloadPackageUrl(entry.game.downloadPackageUrl || '') ? (
                            <a
                              href={entry.game.downloadPackageUrl}
                              download
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Download (.{getPackageFileExt(entry.game.downloadPackageUrl || '')})</span>
                            </a>
                          ) : validateSafeUrl(entry.game.officialStoreUrl) ? (
                            <a
                              href={entry.game.officialStoreUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300"
                            >
                              <span>Official Store</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {(tab === 'library' || tab === 'installed') && (
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                  {tab === 'installed' ? 'Installed Packages' : 'My Game Library'}
                </h2>
                <div className="flex items-center gap-2">
                  <input
                    type="search"
                    value={libSearch}
                    onChange={(e) => setLibSearch(e.target.value)}
                    placeholder="Filter library..."
                    className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-[#07070B] dark:text-white"
                  />
                  {tab === 'library' && (
                    <select
                      aria-label="Filter owned library"
                      value={libFilter}
                      onChange={(e) => setLibFilter(e.target.value as 'all' | 'installed' | 'favorites')}
                      className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-[#07070B] dark:text-white"
                    >
                      <option value="all">All Owned</option>
                      <option value="installed">Installed</option>
                      <option value="favorites">Favorites</option>
                    </select>
                  )}
                </div>
              </div>

              {(tab === 'installed' ? installedEntries : filteredLibrary).length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No games match this library view yet.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {(tab === 'installed' ? installedEntries : filteredLibrary).map((entry) => {
                    const canInstall = verifyLicenseForInstall(entry.game).canDirectInstall;
                    return (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-4"
                      >
                        <div className="flex items-center gap-3.5">
                          <ResilientImage
                            src={entry.game.coverArt}
                            fallbackSrc={entry.game.heroBanner}
                            alt={entry.game.title}
                            variant="card"
                            className="h-14 w-24 rounded-lg object-cover"
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() => onSelectGame(entry.game)}
                              className="font-display text-sm font-bold text-zinc-950 hover:text-violet-500 dark:text-white"
                            >
                              {entry.game.title}
                            </button>
                            <p className="font-mono-tabular mt-0.5 text-xs text-zinc-500">
                              {entry.game.genre} · Status: {entry.status} · v{entry.installedVersion || entry.game.version} ·{' '}
                              {(entry.playtimeMinutes / 60).toFixed(1)}h
                            </p>
                            {entry.installPath && (
                              <p className="font-mono-tabular mt-0.5 text-[11px] text-zinc-400">
                                {entry.installPath}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(entry)}
                            aria-label={`Favorite ${entry.game.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:text-amber-500 dark:border-zinc-800"
                          >
                            <Star
                              className={`h-4 w-4 ${entry.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
                            />
                          </button>
                          {entry.status === 'installed' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleLaunchGame(entry)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>Play</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUninstall(entry)}
                                className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300"
                              >
                                Uninstall
                              </button>
                            </>
                          ) : isPlayableBrowserGame(entry.game.slug, entry.game.browserGameUrl) ? (
                            <button
                              type="button"
                              onClick={() => handleLaunchGame(entry)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Play in Browser</span>
                            </button>
                          ) : canInstall ? (
                            <button
                              type="button"
                              onClick={() => onOpenInstall(entry.game)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Install</span>
                            </button>
                          ) : isValidDownloadPackageUrl(entry.game.downloadPackageUrl || '') ? (
                            <a
                              href={entry.game.downloadPackageUrl}
                              download
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Download (.{getPackageFileExt(entry.game.downloadPackageUrl || '')})</span>
                            </a>
                          ) : validateSafeUrl(entry.game.officialStoreUrl) ? (
                            <a
                              href={entry.game.officialStoreUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                            >
                              <span>Official Store</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                          {onPlayTogether && isPlayableBrowserGame(entry.game.slug, entry.game.browserGameUrl) && (
                            <button
                              type="button"
                              onClick={() => onPlayTogether(entry.game)}
                              aria-label={`Play ${entry.game.title} together with video and chat`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0071e3]/35 bg-[#0071e3]/10 px-3 text-xs font-semibold text-[#0071e3] hover:bg-[#0071e3]/20 dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/15 dark:text-[#66b3ff]"
                            >
                              <Video className="h-3.5 w-3.5" />
                              <span>Co-Play</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveFromLibrary(entry)}
                            aria-label={`Remove ${entry.game.title} from library`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-500 dark:border-zinc-800"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                Saved Wishlist ({wishlistGames.length})
              </h2>
              {wishlistGames.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No titles wishlisted yet. Click the heart icon on any game in the store.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {wishlistGames.map((g) => (
                    <div key={g.id} className="flex items-center justify-between gap-4 py-3.5">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectGame(g)}
                          className="font-display text-sm font-bold text-zinc-950 hover:text-violet-500 dark:text-white"
                        >
                          {g.title}
                        </button>
                        <p className="text-xs text-zinc-500">
                          {g.genre} · {g.developer}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectGame(g)}
                        className="h-9 rounded-lg border border-zinc-300 px-3.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
                      >
                        View Title
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                Verified Gaming Achievements
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {achievements.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-4 ${
                      a.unlocked
                        ? 'border-violet-500/40 bg-violet-600/5'
                        : 'border-zinc-200 opacity-70 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                        {a.title}
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold text-violet-500">
                        +{a.xpReward} XP
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {a.description}
                    </p>
                    <p className="mt-2 text-[11px] font-medium text-zinc-500">
                      {a.unlocked ? `Unlocked · ${a.category}` : `Locked · ${a.category}`}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'tickets' && (
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                My Support Tickets
              </h2>
              {tickets.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No support tickets submitted yet. Visit Community & Support to open a ticket.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {tickets.map((t) => (
                    <div key={t.id} className="py-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-950 dark:text-white">
                          #{t.id} · {t.subject}
                        </span>
                        <span className="font-mono-tabular text-violet-500">{t.status}</span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{t.message}</p>
                      {t.adminReply && (
                        <p className="mt-2 rounded-lg bg-zinc-100 p-2.5 text-xs text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                          Support Reply: {t.adminReply}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <form
              onSubmit={handleSaveProfile}
              className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]"
            >
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-violet-500" />
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
                  Profile, Privacy & Communication Security
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-name" className="mb-1 block text-xs font-medium text-zinc-500">
                    Display Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-status" className="mb-1 block text-xs font-medium text-zinc-500">
                    Presence Status
                  </label>
                  <select
                    id="prof-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  >
                    <option value="online">Online</option>
                    <option value="in-game">In Game</option>
                    <option value="away">Away</option>
                    <option value="offline">Appear Offline</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prof-bio" className="mb-1 block text-xs font-medium text-zinc-500">
                  Player Biography
                </label>
                <textarea
                  id="prof-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                />
              </div>

              <div className="space-y-2.5 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={showOnline}
                    onChange={(e) => setShowOnline(e.target.checked)}
                    className="h-4 w-4 accent-violet-600"
                  />
                  <span>Show online and active game status to friends</span>
                </label>
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={allowCalls}
                    onChange={(e) => setAllowCalls(e.target.checked)}
                    className="h-4 w-4 accent-violet-600"
                  />
                  <span>Allow incoming WebRTC voice & video call invitations (requires explicit accept)</span>
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-10 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

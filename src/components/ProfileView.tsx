import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Check,
  Clock,
  Gamepad2,
  Heart,
  ImagePlus,
  Library,
  Lock,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ResilientImage } from './BrandMark';
import { apiFetch } from '../lib/firebase';
import { computeXpLevel } from '../utils/catalogueLogic';
import { isPlayableBrowserGame } from '../utils/animeGameEngine';
import { buildFriendCoplayRoomCode } from '../utils/coplayRoom';
import {
  MAX_FAVORITE_GAMES,
  PROFILE_AVATAR_COLORS,
  PROFILE_STATUS_OPTIONS,
  computeProfileStats,
  formatMemberSince,
  formatPlaytimeHours,
  getStatusMeta,
  resolveFavoriteShowcaseGames,
  sanitizeAvatarColor,
  sanitizeFavoriteGameIds,
  sanitizePrivacySettings,
  sanitizeProfileStatus,
  type ProfileStatusValue,
} from '../utils/profileHelpers';
import type {
  AchievementItem,
  FriendRecord,
  GameItem,
  LibraryEntry,
  UserProfile,
} from '../types/mtp';
import type { AppRoute } from './TopNav';

interface ProfileViewProps {
  user: UserProfile | null;
  games: GameItem[];
  library: LibraryEntry[];
  wishlistIds: number[];
  achievements: AchievementItem[];
  onOpenAuth: () => void;
  onSelectGame: (game: GameItem) => void;
  onPlayBrowserGame?: (game: GameItem) => void;
  onPlayTogether: (game?: GameItem, customRoom?: string, inviteFriend?: FriendRecord) => void;
  onNavigate: (route: AppRoute) => void;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
}

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function ProfileView({
  user,
  games,
  library,
  wishlistIds,
  achievements,
  onOpenAuth,
  onSelectGame,
  onPlayBrowserGame,
  onPlayTogether,
  onNavigate,
  onUserUpdated,
  onNotify,
}: ProfileViewProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [status, setStatus] = useState<ProfileStatusValue>('online');
  const [avatarColor, setAvatarColor] = useState('#F97316');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [privacy, setPrivacy] = useState<UserProfile['privacySettings']>({
    showOnlineStatus: true,
    allowFriendRequests: true,
    allowIncomingCalls: true,
    publicLibrary: true,
  });

  const [draftFavorites, setDraftFavorites] = useState<number[]>([]);
  const [savingFavorites, setSavingFavorites] = useState(false);

  const [roster, setRoster] = useState<FriendRecord[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [friendBusyId, setFriendBusyId] = useState<number | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const syncDraftFromUser = () => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setBio(user.bio || '');
    setStatus(sanitizeProfileStatus(user.status, 'online'));
    setAvatarColor(sanitizeAvatarColor(user.avatarColor, '#F97316'));
    setAvatarUrl(user.avatarUrl || '');
    setBannerUrl(user.bannerUrl || '');
    setPrivacy(sanitizePrivacySettings(user.privacySettings));
  };

  useEffect(() => {
    syncDraftFromUser();
  }, [user]);

  useEffect(() => {
    if (!user) {
      setRoster([]);
      return;
    }
    let active = true;
    const loadRoster = async () => {
      setLoadingRoster(true);
      try {
        const res = await apiFetch('/api/social/overview');
        if (!res.ok) return;
        const data = (await res.json()) as { friends?: FriendRecord[] };
        if (active && Array.isArray(data.friends)) {
          setRoster(data.friends);
        }
      } catch {
        // Non-fatal: keep friends card quiet on transient fetch failure
      } finally {
        if (active) setLoadingRoster(false);
      }
    };
    loadRoster();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const stats = useMemo(
    () => computeProfileStats(library, wishlistIds, achievements, 6),
    [library, wishlistIds, achievements],
  );

  const xpInfo = useMemo(() => computeXpLevel(user?.xp ?? 0), [user?.xp]);

  const favoriteGames = useMemo(
    () => resolveFavoriteShowcaseGames(user?.favoriteGameIds, games, library, MAX_FAVORITE_GAMES),
    [user?.favoriteGameIds, games, library],
  );

  const libraryByGameId = useMemo(
    () => new Map(library.map((entry) => [entry.gameId, entry])),
    [library],
  );

  const acceptedFriends = useMemo(
    () => roster.filter((f) => f.friendshipStatus === 'accepted'),
    [roster],
  );

  const visiblePlayers = useMemo(() => {
    if (acceptedFriends.length > 0) return acceptedFriends.slice(0, 8);
    return roster.filter((f) => f.friendshipStatus !== 'blocked').slice(0, 6);
  }, [acceptedFriends, roster]);

  const pickerCandidates = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const ownedSet = new Set(library.map((e) => e.gameId));
    const list = games.filter((g) => {
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.genre.toLowerCase().includes(q) ||
        g.developer.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const aSelected = draftFavorites.includes(a.id) ? 1 : 0;
      const bSelected = draftFavorites.includes(b.id) ? 1 : 0;
      if (aSelected !== bSelected) return bSelected - aSelected;
      const aOwned = ownedSet.has(a.id) ? 1 : 0;
      const bOwned = ownedSet.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      return b.rating - a.rating;
    });
  }, [games, library, pickerSearch, draftFavorites]);

  const persistProfilePatch = async (
    payload: Record<string, unknown>,
    successMsg?: string,
  ): Promise<boolean> => {
    const res = await apiFetch('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { user?: UserProfile; error?: string };
    if (!res.ok || !data.user) {
      onNotify(data.error || 'Could not update profile.');
      return false;
    }
    onUserUpdated(data.user);
    if (successMsg) onNotify(successMsg);
    return true;
  };

  const handleUploadImage = async (file: File, kind: 'avatar' | 'banner') => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onNotify('Please select a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onNotify('Images must be 10 MB or smaller.');
      return;
    }

    const setBusy = kind === 'avatar' ? setUploadingAvatar : setUploadingBanner;
    setBusy(true);
    try {
      const res = await apiFetch('/api/profile/upload', {
        method: 'POST',
        headers: {
          'Content-Type': file.type,
          'x-filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        onNotify(data.error || `Failed to upload ${kind}.`);
        return;
      }

      if (kind === 'avatar') {
        setAvatarUrl(data.url);
      } else {
        setBannerUrl(data.url);
      }

      await persistProfilePatch(
        kind === 'avatar' ? { avatarUrl: data.url } : { bannerUrl: data.url },
        kind === 'avatar' ? 'Profile photo updated.' : 'Profile banner updated.',
      );
    } catch {
      onNotify(`Network error while uploading ${kind}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, kind: 'avatar' | 'banner') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void handleUploadImage(file, kind);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      onNotify('Display name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const ok = await persistProfilePatch(
        {
          displayName: displayName.trim(),
          bio: bio.trim(),
          status,
          avatarColor,
          avatarUrl,
          bannerUrl,
          privacySettings: privacy,
        },
        'Profile saved.',
      );
      if (ok) setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenFavoritePicker = () => {
    setDraftFavorites(sanitizeFavoriteGameIds(user?.favoriteGameIds || []));
    setPickerSearch('');
    setPickerOpen(true);
  };

  const handleToggleDraftFavorite = (gameId: number) => {
    setDraftFavorites((prev) => {
      if (prev.includes(gameId)) return prev.filter((id) => id !== gameId);
      if (prev.length >= MAX_FAVORITE_GAMES) {
        onNotify(`You can pin up to ${MAX_FAVORITE_GAMES} favorite games.`);
        return prev;
      }
      return [...prev, gameId];
    });
  };

  const handleSaveFavorites = async () => {
    setSavingFavorites(true);
    try {
      const ok = await persistProfilePatch(
        { favoriteGameIds: sanitizeFavoriteGameIds(draftFavorites) },
        'Favorite games showcase updated.',
      );
      if (ok) setPickerOpen(false);
    } finally {
      setSavingFavorites(false);
    }
  };

  const handleUnpinFavorite = async (gameId: number) => {
    const next = sanitizeFavoriteGameIds(user?.favoriteGameIds || []).filter((id) => id !== gameId);
    await persistProfilePatch({ favoriteGameIds: next }, 'Removed from favorites showcase.');
  };

  const handleAddFriend = async (targetUserId: number) => {
    setFriendBusyId(targetUserId);
    try {
      const res = await apiFetch(`/api/social/friends/${targetUserId}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'add' }),
      });
      if (!res.ok) {
        onNotify('Could not send friend request.');
        return;
      }
      setRoster((prev) =>
        prev.map((f) => (f.userId === targetUserId ? { ...f, friendshipStatus: 'accepted' } : f)),
      );
      onNotify('Added to your friends list.');
    } finally {
      setFriendBusyId(null);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
        <div className="luxury-surface rounded-[24px] border border-black/[0.08] bg-white p-10 dark:border-white/[0.1] dark:bg-[#111318]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0071e3]/10 text-[#0071e3] dark:bg-[#0a84ff]/15 dark:text-[#66b3ff]">
            <Users className="h-7 w-7" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold tracking-[-0.02em] text-[#1d1d1f] dark:text-white">
            Your Player Profile
          </h1>
          <p className="mt-2 text-sm text-[#6e6e73] dark:text-[#86868b]">
            Sign in to customize your avatar and banner, showcase up to four favorite games, track playtime stats, and connect with friends.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-6 h-11 rounded-full bg-[#1d1d1f] px-8 text-xs font-semibold text-white transition-colors hover:bg-[#323236] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
          >
            Sign In to Continue
          </button>
        </div>
      </div>
    );
  }

  const statusMeta = getStatusMeta(user.status);
  const accentColor = sanitizeAvatarColor(user.avatarColor, '#F97316');

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Hidden File Inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        data-testid="profile-avatar-file-input"
        onChange={(e) => handleFileChange(e, 'avatar')}
      />
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        data-testid="profile-banner-file-input"
        onChange={(e) => handleFileChange(e, 'banner')}
      />

      {/* Profile Hero Card */}
      <section className="luxury-surface overflow-hidden rounded-[24px] border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#111318]">
        {/* Banner */}
        <div
          className="relative h-44 w-full overflow-hidden sm:h-56"
          style={
            user.bannerUrl
              ? undefined
              : {
                  background: `linear-gradient(135deg, ${accentColor}cc 0%, #141724 55%, #090b10 100%)`,
                }
          }
        >
          {user.bannerUrl ? (
            <img
              src={user.bannerUrl}
              alt={`${user.displayName} banner`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_28%,rgba(255,255,255,0.18),transparent_48%)]" />
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

          <div className="absolute right-4 top-4 flex items-center gap-2">
            <button
              type="button"
              disabled={uploadingBanner}
              onClick={() => bannerInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-black/75 disabled:opacity-60"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{uploadingBanner ? 'Uploading…' : user.bannerUrl ? 'Change Banner' : 'Add Banner'}</span>
            </button>
            {user.bannerUrl && (
              <button
                type="button"
                aria-label="Remove banner"
                onClick={() => persistProfilePatch({ bannerUrl: '' }, 'Banner removed.')}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-red-600/80"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Identity Row */}
        <div className="px-6 pb-7 sm:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              {/* Avatar */}
              <div className="relative -mt-14 h-24 w-24 shrink-0 sm:-mt-16 sm:h-28 sm:w-28">
                <div
                  className="h-full w-full overflow-hidden rounded-full ring-4 ring-white dark:ring-[#111318]"
                  style={{ backgroundColor: accentColor }}
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-display text-3xl font-bold text-white sm:text-4xl">
                      {user.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Change avatar photo"
                  className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#1d1d1f] text-white shadow-sm transition-transform hover:scale-105 disabled:opacity-60 dark:border-[#111318] dark:bg-[#f5f5f7] dark:text-[#050507]"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <span
                  title={statusMeta.label}
                  className={`absolute bottom-1 left-1 h-4 w-4 rounded-full border-2 border-white dark:border-[#111318] ${statusMeta.dotClass}`}
                />
              </div>

              <div className="pb-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1
                    data-testid="profile-display-name"
                    className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1d1d1f] dark:text-white sm:text-3xl"
                  >
                    {user.displayName}
                  </h1>
                  <span className="text-sm text-[#6e6e73] dark:text-[#86868b]">
                    @{user.username}
                  </span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6e6e73] dark:text-[#86868b]">
                  <span className="font-medium text-[#1d1d1f] dark:text-[#e5e5ea]">
                    {statusMeta.label}
                  </span>
                  <span>·</span>
                  <span>Level {xpInfo.level}</span>
                  <span>·</span>
                  <span className="capitalize">{user.role}</span>
                  <span>·</span>
                  <span>Member since {formatMemberSince(user.createdAt)}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pb-1">
              <button
                type="button"
                data-testid="profile-edit-btn"
                onClick={() => {
                  if (!editOpen) syncDraftFromUser();
                  setEditOpen((v) => !v);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#1d1d1f] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#323236] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{editOpen ? 'Close Editor' : 'Edit Profile'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-black/[0.1] bg-transparent px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-[#f5f5f7] dark:hover:bg-white/[0.06]"
              >
                <Library className="h-3.5 w-3.5" />
                <span>Open Library</span>
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-black/[0.06] pt-6 dark:border-white/[0.08] lg:grid-cols-12 lg:items-center">
            <p
              data-testid="profile-bio"
              className="text-sm leading-relaxed text-[#424245] dark:text-[#d1d1d6] lg:col-span-7"
            >
              {user.bio || 'No bio added yet. Share what you like to play.'}
            </p>
            <div className="lg:col-span-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1d1d1f] dark:text-white">
                  Level {xpInfo.level} Progress
                </span>
                <span className="text-[#6e6e73] dark:text-[#86868b]">
                  {user.xp} XP · {xpInfo.currentLevelXp}/{xpInfo.nextLevelXp} to Lv. {xpInfo.level + 1}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.09]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${xpInfo.progressPct}%`, backgroundColor: accentColor }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Expandable Edit Profile & Privacy Panel */}
      {editOpen && (
        <section
          data-testid="profile-edit-panel"
          className="luxury-surface rounded-[24px] border border-black/[0.08] bg-white p-6 dark:border-white/[0.1] dark:bg-[#111318] sm:p-8"
        >
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold tracking-[-0.015em] text-[#1d1d1f] dark:text-white">
                Edit Profile &amp; Privacy
              </h2>
              <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
                Changes save immediately to your account and show across Co-Play, Comms, and Community.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                syncDraftFromUser();
                setEditOpen(false);
              }}
              aria-label="Close profile editor"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6e6e73] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#1d1d1f] dark:text-[#e5e5ea]">
                    Display Name
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={60}
                    required
                    data-testid="profile-edit-displayname"
                    className="h-10 w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white dark:focus:border-[#0a84ff]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#1d1d1f] dark:text-[#e5e5ea]">
                    Online Status
                  </span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(sanitizeProfileStatus(e.target.value))}
                    className="h-10 w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-[#1a1d24] dark:text-white dark:focus:border-[#0a84ff]"
                  >
                    {PROFILE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1d1d1f] dark:text-[#e5e5ea]">
                    Bio
                  </span>
                  <span className="text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                    {bio.length}/300
                  </span>
                </div>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={300}
                  rows={3}
                  data-testid="profile-edit-bio"
                  placeholder="Favorite genres, co-play schedule, or current obsession..."
                  className="w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white dark:focus:border-[#0a84ff]"
                />
              </label>

              {/* Avatar Accent Color */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-[#1d1d1f] dark:text-[#e5e5ea]">
                  Avatar &amp; Banner Accent Color
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {PROFILE_AVATAR_COLORS.map((hex) => {
                    const selected = avatarColor.toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Select color ${hex}`}
                        onClick={() => setAvatarColor(hex)}
                        className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-105 ${
                          selected
                            ? 'ring-2 ring-[#1d1d1f] ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#111318]'
                            : ''
                        }`}
                        style={{ backgroundColor: hex }}
                      >
                        {selected && <Check className="h-4 w-4 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Photo Uploads */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.1] px-4 text-xs font-medium text-[#1d1d1f] hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-[#f5f5f7] dark:hover:bg-white/[0.06]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{uploadingAvatar ? 'Uploading…' : 'Upload Avatar Photo'}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                  >
                    Remove Avatar
                  </button>
                )}
                <button
                  type="button"
                  disabled={uploadingBanner}
                  onClick={() => bannerInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.1] px-4 text-xs font-medium text-[#1d1d1f] hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-[#f5f5f7] dark:hover:bg-white/[0.06]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{uploadingBanner ? 'Uploading…' : 'Upload Banner Image'}</span>
                </button>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl('')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                  >
                    Remove Banner
                  </button>
                )}
              </div>
            </div>

            {/* Privacy Controls */}
            <div className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1d1d1f] dark:text-white">
                <Shield className="h-4 w-4 text-[#0071e3] dark:text-[#0a84ff]" />
                <span>Privacy Controls</span>
              </div>
              <div className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/60 px-4 dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-white/[0.03]">
                {(
                  [
                    {
                      key: 'showOnlineStatus',
                      title: 'Show online status',
                      desc: 'Let friends see when you are online or playing.',
                    },
                    {
                      key: 'allowFriendRequests',
                      title: 'Allow friend requests',
                      desc: 'Others can add you from Community and Co-Play.',
                    },
                    {
                      key: 'allowIncomingCalls',
                      title: 'Allow voice & video calls',
                      desc: 'Friends can invite or call you inside Comms.',
                    },
                    {
                      key: 'publicLibrary',
                      title: 'Public library & favorites',
                      desc: 'Display owned games and showcase to peers.',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between gap-4 py-3.5"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                        {item.desc}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacy[item.key]}
                      onChange={(e) =>
                        setPrivacy((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#0071e3] dark:accent-[#0a84ff]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    syncDraftFromUser();
                    setEditOpen(false);
                  }}
                  className="h-10 rounded-full px-5 text-xs font-semibold text-[#6e6e73] hover:bg-black/[0.05] dark:text-[#a1a1a6] dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  data-testid="profile-save-btn"
                  className="h-10 rounded-full bg-[#0071e3] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed] disabled:opacity-60 dark:bg-[#0a84ff] dark:hover:bg-[#3395ff]"
                >
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Gaming Stats Strip */}
      <section aria-label="Gaming statistics" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Total Playtime', value: stats.totalHoursLabel, icon: Clock },
          { label: 'Games Owned', value: String(stats.ownedCount), icon: Library },
          { label: 'Installed', value: String(stats.installedCount), icon: Gamepad2 },
          { label: 'Wishlisted', value: String(stats.wishlistCount), icon: Heart },
          {
            label: 'Badges Unlocked',
            value: `${stats.unlockedAchievements}/${stats.totalAchievements}`,
            icon: Trophy,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="luxury-surface rounded-[20px] border border-black/[0.07] bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]"
            >
              <div className="flex items-center justify-between text-[#6e6e73] dark:text-[#86868b]">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em]">
                  {item.label}
                </span>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-2.5 font-display text-2xl font-bold tracking-[-0.02em] text-[#1d1d1f] dark:text-white">
                {item.value}
              </p>
            </div>
          );
        })}
      </section>

      {/* Favorite Games Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[#1d1d1f] dark:text-white">
              Favorite Games Showcase
            </h2>
            <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
              Pin up to {MAX_FAVORITE_GAMES} games from your library or the store catalogue.
            </p>
          </div>
          <button
            type="button"
            data-testid="profile-manage-favorites-btn"
            onClick={handleOpenFavoritePicker}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.04] dark:border-white/[0.14] dark:bg-white/[0.04] dark:text-[#f5f5f7] dark:hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Manage Favorites</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: MAX_FAVORITE_GAMES }).map((_, idx) => {
            const game = favoriteGames[idx];
            if (!game) {
              return (
                <button
                  key={`empty-slot-${idx}`}
                  type="button"
                  onClick={handleOpenFavoritePicker}
                  className="group flex h-full min-h-[180px] flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-black/[0.14] bg-white/50 text-[#6e6e73] transition-colors hover:border-[#0071e3]/50 hover:text-[#0071e3] dark:border-white/[0.14] dark:bg-white/[0.02] dark:text-[#86868b] dark:hover:border-[#0a84ff]/50 dark:hover:text-[#66b3ff]"
                >
                  <Plus className="h-5 w-5 transition-transform group-hover:scale-110" />
                  <span className="text-xs font-medium">Pin Favorite Game</span>
                </button>
              );
            }
            const entry = libraryByGameId.get(game.id);
            const playable = isPlayableBrowserGame(game.slug, game.browserGameUrl);
            return (
              <div
                key={game.id}
                className="group luxury-surface relative overflow-hidden rounded-[20px] border border-black/[0.08] bg-white dark:border-white/[0.09] dark:bg-[#111318]"
              >
                <div className="relative aspect-[16/10] overflow-hidden">
                  <ResilientImage
                    src={game.heroBanner || game.coverArt}
                    alt={game.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <button
                    type="button"
                    aria-label={`Unpin ${game.title}`}
                    onClick={() => handleUnpinFavorite(game.id)}
                    className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-red-600 group-hover:opacity-100 focus:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <div className="absolute inset-x-3 bottom-3">
                    <p className="truncate font-display text-sm font-bold text-white">
                      {game.title}
                    </p>
                    <p className="truncate text-[11px] text-white/75">
                      {game.genre}
                      {entry && entry.playtimeMinutes > 0
                        ? ` · ${formatPlaytimeHours(entry.playtimeMinutes)}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectGame(game)}
                    className="text-xs font-semibold text-[#1d1d1f] hover:text-[#0071e3] dark:text-[#e5e5ea] dark:hover:text-[#66b3ff]"
                  >
                    Open Page
                  </button>
                  {playable && onPlayBrowserGame && (
                    <button
                      type="button"
                      onClick={() => onPlayBrowserGame(game)}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0071e3] px-3 text-[11px] font-semibold text-white hover:bg-[#0077ed] dark:bg-[#0a84ff]"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Play</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Recent Activity + Achievement Badges */}
        <div className="space-y-8 lg:col-span-7">
          {/* Recent Playtime */}
          <section className="luxury-surface rounded-[22px] border border-black/[0.08] bg-white p-6 dark:border-white/[0.09] dark:bg-[#111318]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold tracking-[-0.015em] text-[#1d1d1f] dark:text-white">
                  Recent Playtime &amp; Activity
                </h2>
                <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
                  Your most recently played and added titles.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('store')}
                className="text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#66b3ff]"
              >
                Browse Store
              </button>
            </div>

            {stats.recentEntries.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-black/[0.1] p-8 text-center dark:border-white/[0.1]">
                <Gamepad2 className="mx-auto h-6 w-6 text-[#86868b]" />
                <p className="mt-2 text-sm font-medium text-[#1d1d1f] dark:text-white">
                  No games played yet
                </p>
                <p className="mt-1 text-xs text-[#6e6e73] dark:text-[#86868b]">
                  Add titles from the catalogue or jump into an instant browser game.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('store')}
                  className="mt-4 h-9 rounded-full bg-[#1d1d1f] px-5 text-xs font-semibold text-white dark:bg-[#f5f5f7] dark:text-[#050507]"
                >
                  Explore Catalogue
                </button>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {stats.recentEntries.map((entry) => {
                  const playable = isPlayableBrowserGame(entry.game.slug, entry.game.browserGameUrl);
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center gap-4 py-3.5 first:pt-2 last:pb-1"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectGame(entry.game)}
                        className="h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-black/10"
                      >
                        <ResilientImage
                          src={entry.game.heroBanner || entry.game.coverArt}
                          alt={entry.game.title}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onSelectGame(entry.game)}
                          className="block truncate text-left text-sm font-semibold text-[#1d1d1f] hover:text-[#0071e3] dark:text-white dark:hover:text-[#66b3ff]"
                        >
                          {entry.game.title}
                        </button>
                        <p className="mt-0.5 truncate text-xs text-[#6e6e73] dark:text-[#86868b]">
                          {entry.game.genre} ·{' '}
                          <span className="capitalize">{entry.status}</span> ·{' '}
                          {formatPlaytimeHours(entry.playtimeMinutes)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {playable && onPlayBrowserGame && (
                          <button
                            type="button"
                            onClick={() => onPlayBrowserGame(entry.game)}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0071e3] px-3.5 text-xs font-semibold text-white hover:bg-[#0077ed] dark:bg-[#0a84ff]"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>Play</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Achievement Badges */}
          <section className="luxury-surface rounded-[22px] border border-black/[0.08] bg-white p-6 dark:border-white/[0.09] dark:bg-[#111318]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold tracking-[-0.015em] text-[#1d1d1f] dark:text-white">
                  Achievement Badges
                </h2>
                <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
                  {stats.unlockedAchievements} of {stats.totalAchievements} unlocked
                </p>
              </div>
              <Sparkles className="h-5 w-5 text-[#0071e3] dark:text-[#0a84ff]" />
            </div>

            {achievements.length === 0 ? (
              <p className="mt-4 text-xs text-[#6e6e73] dark:text-[#86868b]">
                Play games, write reviews, and join co-play sessions to earn achievement badges.
              </p>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className={`flex items-start gap-3 rounded-2xl border p-3.5 transition-colors ${
                      ach.unlocked
                        ? 'border-[#0071e3]/25 bg-[#0071e3]/[0.05] dark:border-[#0a84ff]/30 dark:bg-[#0a84ff]/[0.08]'
                        : 'border-black/[0.06] bg-black/[0.02] opacity-70 dark:border-white/[0.06] dark:bg-white/[0.02]'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        ach.unlocked
                          ? 'bg-[#0071e3] text-white dark:bg-[#0a84ff]'
                          : 'bg-black/[0.07] text-[#86868b] dark:bg-white/[0.08]'
                      }`}
                    >
                      {ach.unlocked ? (
                        <Trophy className="h-4 w-4" />
                      ) : (
                        <Lock className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                        {ach.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                        {ach.description}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[#0071e3] dark:text-[#66b3ff]">
                        +{ach.xpReward} XP {ach.unlocked ? '· Unlocked' : '· Locked'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Friends Roster */}
        <aside className="lg:col-span-5">
          <section className="luxury-surface rounded-[22px] border border-black/[0.08] bg-white p-6 dark:border-white/[0.09] dark:bg-[#111318]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold tracking-[-0.015em] text-[#1d1d1f] dark:text-white">
                  {acceptedFriends.length > 0 ? 'Friends' : 'Suggested Players'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#86868b]">
                  {acceptedFriends.length > 0
                    ? `${acceptedFriends.length} connected · Message or start Co-Play`
                    : 'Add players to chat and invite them to Co-Play'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('comms')}
                className="text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#66b3ff]"
              >
                Open Comms
              </button>
            </div>

            {loadingRoster ? (
              <div className="mt-4 space-y-3">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-14 animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.05]"
                  />
                ))}
              </div>
            ) : visiblePlayers.length === 0 ? (
              <p className="mt-6 text-xs text-[#6e6e73] dark:text-[#86868b]">
                No players found yet. Check back soon or open Comms.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {visiblePlayers.map((friend) => {
                  const fStatus = getStatusMeta(friend.status);
                  const isAccepted = friend.friendshipStatus === 'accepted';
                  return (
                    <li key={friend.userId} className="flex items-center gap-3 py-3 first:pt-2 last:pb-1">
                      <div className="relative h-10 w-10 shrink-0">
                        <div
                          className="h-full w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: friend.avatarColor || '#0071E3' }}
                        >
                          {friend.avatarUrl ? (
                            <img
                              src={friend.avatarUrl}
                              alt={friend.displayName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
                              {friend.displayName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <span
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#111318] ${fStatus.dotClass}`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#1d1d1f] dark:text-white">
                          {friend.displayName}
                        </p>
                        <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                          {friend.currentGame
                            ? `Playing ${friend.currentGame}`
                            : `${fStatus.label} · Lv. ${friend.level}`}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {isAccepted ? (
                          <>
                            <button
                              type="button"
                              aria-label={`Message ${friend.displayName}`}
                              title="Message"
                              onClick={() => onNavigate('comms')}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] text-[#1d1d1f] hover:bg-black/[0.05] dark:border-white/[0.12] dark:text-[#e5e5ea] dark:hover:bg-white/[0.08]"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Invite ${friend.displayName} to Co-Play`}
                              title="Invite to Co-Play"
                              onClick={() =>
                                onPlayTogether(
                                  undefined,
                                  buildFriendCoplayRoomCode(friend.userId, friend.displayName),
                                  friend,
                                )
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0071e3]/10 px-3 text-[11px] font-semibold text-[#0071e3] hover:bg-[#0071e3]/20 dark:bg-[#0a84ff]/15 dark:text-[#66b3ff] dark:hover:bg-[#0a84ff]/25"
                            >
                              <Video className="h-3 w-3" />
                              <span>Invite</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={friendBusyId === friend.userId}
                            onClick={() => handleAddFriend(friend.userId)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-black/[0.1] px-3 text-[11px] font-semibold text-[#1d1d1f] hover:bg-black/[0.05] disabled:opacity-60 dark:border-white/[0.14] dark:text-[#f5f5f7] dark:hover:bg-white/[0.08]"
                          >
                            {friendBusyId === friend.userId ? (
                              <UserCheck className="h-3.5 w-3.5" />
                            ) : (
                              <UserPlus className="h-3.5 w-3.5" />
                            )}
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {/* Favorite Games Picker Modal */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage favorite games"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="luxury-surface flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-black/[0.08] bg-white dark:border-white/[0.12] dark:bg-[#14161c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4 dark:border-white/[0.08]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
                  Choose Favorite Games
                </h3>
                <p className="text-xs text-[#6e6e73] dark:text-[#86868b]">
                  Selected {draftFavorites.length} / {MAX_FAVORITE_GAMES}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close picker"
                onClick={() => setPickerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6e6e73] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-black/[0.06] px-6 py-3 dark:border-white/[0.08]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search library or store games..."
                  className="h-10 w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] pl-9 pr-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.05] dark:text-white dark:focus:border-[#0a84ff]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {pickerCandidates.slice(0, 60).map((game) => {
                  const selected = draftFavorites.includes(game.id);
                  const owned = libraryByGameId.has(game.id);
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => handleToggleDraftFavorite(game.id)}
                      className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#0071e3] bg-[#0071e3]/[0.08] dark:border-[#0a84ff] dark:bg-[#0a84ff]/[0.14]'
                          : 'border-black/[0.07] hover:bg-black/[0.03] dark:border-white/[0.08] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black/10">
                        <ResilientImage
                          src={game.heroBanner || game.coverArt}
                          alt={game.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                          {game.title}
                        </p>
                        <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                          {game.genre} {owned ? '· In Library' : ''}
                        </p>
                      </div>
                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          selected
                            ? 'bg-[#0071e3] text-white dark:bg-[#0a84ff]'
                            : 'border border-black/[0.15] dark:border-white/[0.2]'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-black/[0.06] px-6 py-4 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="h-9 rounded-full px-4 text-xs font-semibold text-[#6e6e73] hover:bg-black/[0.05] dark:text-[#a1a1a6] dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingFavorites}
                data-testid="profile-save-favorites-btn"
                onClick={handleSaveFavorites}
                className="h-9 rounded-full bg-[#0071e3] px-5 text-xs font-semibold text-white hover:bg-[#0077ed] disabled:opacity-60 dark:bg-[#0a84ff]"
              >
                {savingFavorites ? 'Saving…' : 'Save Showcase'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

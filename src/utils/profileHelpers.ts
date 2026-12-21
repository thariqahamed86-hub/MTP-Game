import type { AchievementItem, GameItem, LibraryEntry, UserProfile } from '../types/mtp';

export const PROFILE_AVATAR_COLORS = [
  '#F97316',
  '#0071E3',
  '#10B981',
  '#8B5CF6',
  '#E11D48',
  '#06B6D4',
  '#D97706',
  '#4F46E5',
] as const;

export const MAX_FAVORITE_GAMES = 4;

export const PROFILE_STATUS_OPTIONS = [
  { value: 'online', label: 'Online', dotClass: 'bg-emerald-500' },
  { value: 'in-game', label: 'In Game', dotClass: 'bg-[#0071e3] dark:bg-[#0a84ff]' },
  { value: 'away', label: 'Away', dotClass: 'bg-amber-500' },
  { value: 'offline', label: 'Appear Offline', dotClass: 'bg-[#86868b]' },
] as const;

export type ProfileStatusValue = (typeof PROFILE_STATUS_OPTIONS)[number]['value'];

export const DEFAULT_PRIVACY_SETTINGS: UserProfile['privacySettings'] = {
  showOnlineStatus: true,
  allowFriendRequests: true,
  allowIncomingCalls: true,
  publicLibrary: true,
};

export function sanitizeAvatarColor(raw: unknown, fallback = '#F97316'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function sanitizeProfileStatus(raw: unknown, fallback: ProfileStatusValue = 'online'): ProfileStatusValue {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().toLowerCase();
  if (clean === 'online' || clean === 'in-game' || clean === 'away' || clean === 'offline') {
    return clean;
  }
  return fallback;
}

export function isSafeProfileImageUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) return true;
  if (/^\/uploads\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeFavoriteGameIds(raw: unknown, max = MAX_FAVORITE_GAMES): number[] {
  if (!Array.isArray(raw)) return [];
  const cap = Math.max(0, Math.floor(max));
  const seen = new Set<number>();
  const result: number[] = [];
  for (const item of raw) {
    const num = Number(item);
    if (!Number.isInteger(num) || num <= 0 || seen.has(num)) continue;
    seen.add(num);
    result.push(num);
    if (result.length >= cap) break;
  }
  return result;
}

export function sanitizePrivacySettings(
  raw: unknown,
  base: UserProfile['privacySettings'] = DEFAULT_PRIVACY_SETTINGS,
): UserProfile['privacySettings'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...base };
  }
  const obj = raw as Record<string, unknown>;
  return {
    showOnlineStatus:
      typeof obj['showOnlineStatus'] === 'boolean' ? obj['showOnlineStatus'] : base.showOnlineStatus,
    allowFriendRequests:
      typeof obj['allowFriendRequests'] === 'boolean'
        ? obj['allowFriendRequests']
        : base.allowFriendRequests,
    allowIncomingCalls:
      typeof obj['allowIncomingCalls'] === 'boolean'
        ? obj['allowIncomingCalls']
        : base.allowIncomingCalls,
    publicLibrary:
      typeof obj['publicLibrary'] === 'boolean' ? obj['publicLibrary'] : base.publicLibrary,
  };
}

export function formatPlaytimeHours(minutes: number): string {
  const safe = Math.max(0, Number.isFinite(minutes) ? minutes : 0);
  if (safe === 0) return '0 hrs';
  if (safe < 60) return `${Math.round(safe)} min`;
  const hrs = safe / 60;
  return hrs >= 100 ? `${Math.round(hrs)} hrs` : `${hrs.toFixed(1).replace(/\.0$/, '')} hrs`;
}

export function getStatusMeta(status: string | null | undefined): {
  value: ProfileStatusValue;
  label: string;
  dotClass: string;
} {
  const clean = sanitizeProfileStatus(status, 'offline');
  return PROFILE_STATUS_OPTIONS.find((item) => item.value === clean) || PROFILE_STATUS_OPTIONS[3];
}

export interface ProfileStats {
  totalMinutes: number;
  totalHoursLabel: string;
  ownedCount: number;
  installedCount: number;
  wishlistCount: number;
  unlockedAchievements: number;
  totalAchievements: number;
  recentEntries: LibraryEntry[];
}

export function computeProfileStats(
  library: LibraryEntry[],
  wishlistIds: number[],
  achievements: AchievementItem[],
  recentLimit = 6,
): ProfileStats {
  const totalMinutes = library.reduce((sum, entry) => sum + Math.max(0, entry.playtimeMinutes || 0), 0);
  const ownedCount = library.length;
  const installedCount = library.filter((entry) => entry.status === 'installed').length;
  const wishlistCount = new Set(wishlistIds.filter((id) => Number.isInteger(id) && id > 0)).size;
  const unlockedAchievements = achievements.filter((item) => item.unlocked).length;

  const recentEntries = [...library]
    .sort((a, b) => {
      const aTime = a.lastPlayedAt ? Date.parse(a.lastPlayedAt) : 0;
      const bTime = b.lastPlayedAt ? Date.parse(b.lastPlayedAt) : 0;
      if (aTime !== bTime) return bTime - aTime;
      if ((b.playtimeMinutes || 0) !== (a.playtimeMinutes || 0)) {
        return (b.playtimeMinutes || 0) - (a.playtimeMinutes || 0);
      }
      const aAdded = a.addedAt ? Date.parse(a.addedAt) : 0;
      const bAdded = b.addedAt ? Date.parse(b.addedAt) : 0;
      return bAdded - aAdded;
    })
    .slice(0, Math.max(0, recentLimit));

  return {
    totalMinutes,
    totalHoursLabel: formatPlaytimeHours(totalMinutes),
    ownedCount,
    installedCount,
    wishlistCount,
    unlockedAchievements,
    totalAchievements: achievements.length,
    recentEntries,
  };
}

export function resolveFavoriteShowcaseGames(
  favoriteGameIds: number[] | undefined,
  games: GameItem[],
  library: LibraryEntry[],
  max = MAX_FAVORITE_GAMES,
): GameItem[] {
  const gameById = new Map<number, GameItem>();
  for (const g of games) gameById.set(g.id, g);
  for (const entry of library) {
    if (entry.game && !gameById.has(entry.game.id)) {
      gameById.set(entry.game.id, entry.game);
    }
  }
  const cleanIds = sanitizeFavoriteGameIds(favoriteGameIds, max);
  const resolved: GameItem[] = [];
  for (const id of cleanIds) {
    const found = gameById.get(id);
    if (found) resolved.push(found);
  }
  return resolved;
}

export function formatMemberSince(isoDate: string | null | undefined): string {
  if (!isoDate) return 'MTP Member';
  const parsed = Date.parse(isoDate);
  if (!Number.isFinite(parsed)) return 'MTP Member';
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(
    new Date(parsed),
  );
}

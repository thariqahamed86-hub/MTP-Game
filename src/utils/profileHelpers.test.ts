import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeProfileStats,
  formatMemberSince,
  formatPlaytimeHours,
  isSafeProfileImageUrl,
  resolveFavoriteShowcaseGames,
  sanitizeAvatarColor,
  sanitizeFavoriteGameIds,
  sanitizePrivacySettings,
  sanitizeProfileStatus,
} from './profileHelpers.ts';
import type { AchievementItem, GameItem, LibraryEntry } from '../types/mtp.ts';

function makeGame(id: number, title: string): GameItem {
  return {
    id,
    slug: `game-${id}`,
    title,
    subtitle: 'Sub',
    description: 'Desc',
    genre: 'Action',
    tags: [],
    developer: 'Dev',
    publisher: 'Pub',
    releaseDate: '2025-01-01',
    platforms: ['Windows'],
    rating: 4.5,
    reviewCount: 100,
    priceCents: 0,
    discountPercent: 0,
    isFree: true,
    isOpenSource: false,
    isFeatured: false,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 10,
    languages: ['English'],
    minSpecs: { os: '', cpu: '', ram: '', gpu: '', storage: '' },
    recSpecs: { os: '', cpu: '', ram: '', gpu: '', storage: '' },
    coverArt: '/assets/a.jpg',
    heroBanner: '/assets/b.jpg',
    screenshots: [],
    trailerUrl: '',
    officialStoreUrl: 'https://example.com',
    distributionLicense: 'Free',
    packageChecksum: '',
    version: '1.0.0',
    downloadCount: 0,
  };
}

function makeEntry(id: number, game: GameItem, opts: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    id,
    userId: 1,
    gameId: game.id,
    status: 'owned',
    installPath: null,
    installedVersion: null,
    playtimeMinutes: 0,
    isFavorite: false,
    lastPlayedAt: null,
    addedAt: '2025-01-01T00:00:00.000Z',
    game,
    ...opts,
  };
}

test('sanitizeAvatarColor accepts 6-digit hex and falls back otherwise', () => {
  assert.equal(sanitizeAvatarColor('#0a84ff'), '#0A84FF');
  assert.equal(sanitizeAvatarColor('  #10b981 '), '#10B981');
  assert.equal(sanitizeAvatarColor('red'), '#F97316');
  assert.equal(sanitizeAvatarColor('#fff', '#0071E3'), '#0071E3');
  assert.equal(sanitizeAvatarColor(null, '#8B5CF6'), '#8B5CF6');
});

test('sanitizeProfileStatus normalizes allowed statuses', () => {
  assert.equal(sanitizeProfileStatus('IN-GAME'), 'in-game');
  assert.equal(sanitizeProfileStatus('away'), 'away');
  assert.equal(sanitizeProfileStatus('invalid'), 'online');
  assert.equal(sanitizeProfileStatus('', 'offline'), 'offline');
});

test('isSafeProfileImageUrl permits uploads (including gif), assets, and https only', () => {
  assert.equal(isSafeProfileImageUrl('/uploads/profile-123.png'), true);
  assert.equal(isSafeProfileImageUrl('/uploads/profile-abc_1.gif'), true);
  assert.equal(isSafeProfileImageUrl('/assets/banner.jpg'), true);
  assert.equal(isSafeProfileImageUrl('https://cdn.example.com/avatar.webp'), true);
  assert.equal(isSafeProfileImageUrl('http://insecure.example.com/a.png'), false);
  assert.equal(isSafeProfileImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeProfileImageUrl('/uploads/../secret.png'), false);
  assert.equal(isSafeProfileImageUrl('/uploads/evil.svg'), false);
  assert.equal(isSafeProfileImageUrl(''), false);
});

test('sanitizeFavoriteGameIds deduplicates, filters invalid values, and caps at 4', () => {
  assert.deepEqual(sanitizeFavoriteGameIds([10, 20, 10, -5, '30', 0, 40, 50, 2.5]), [10, 20, 30, 40]);
  assert.deepEqual(sanitizeFavoriteGameIds('not-an-array'), []);
});

test('sanitizePrivacySettings preserves defaults for missing or non-boolean keys', () => {
  const result = sanitizePrivacySettings(
    { showOnlineStatus: false, allowIncomingCalls: 'nope', publicLibrary: false },
    {
      showOnlineStatus: true,
      allowFriendRequests: true,
      allowIncomingCalls: true,
      publicLibrary: true,
    },
  );
  assert.deepEqual(result, {
    showOnlineStatus: false,
    allowFriendRequests: true,
    allowIncomingCalls: true,
    publicLibrary: false,
  });
});

test('formatPlaytimeHours formats minutes and hours cleanly', () => {
  assert.equal(formatPlaytimeHours(0), '0 hrs');
  assert.equal(formatPlaytimeHours(42), '42 min');
  assert.equal(formatPlaytimeHours(120), '2 hrs');
  assert.equal(formatPlaytimeHours(150), '2.5 hrs');
  assert.equal(formatPlaytimeHours(7200), '120 hrs');
});

test('computeProfileStats calculates totals and orders recent entries properly', () => {
  const g1 = makeGame(1, 'Alpha');
  const g2 = makeGame(2, 'Beta');
  const g3 = makeGame(3, 'Gamma');
  const lib = [
    makeEntry(1, g1, { status: 'installed', playtimeMinutes: 90, lastPlayedAt: '2025-02-01T00:00:00.000Z' }),
    makeEntry(2, g2, { status: 'owned', playtimeMinutes: 240, lastPlayedAt: '2025-03-01T00:00:00.000Z' }),
    makeEntry(3, g3, { status: 'installed', playtimeMinutes: 15, lastPlayedAt: null, addedAt: '2025-04-01T00:00:00.000Z' }),
  ];
  const ach: AchievementItem[] = [
    { id: 1, code: 'a', title: 'A', description: '', xpReward: 50, category: 'general', unlocked: true },
    { id: 2, code: 'b', title: 'B', description: '', xpReward: 50, category: 'general', unlocked: false },
  ];
  const stats = computeProfileStats(lib, [10, 10, 12], ach);
  assert.equal(stats.totalMinutes, 345);
  assert.equal(stats.totalHoursLabel, '5.8 hrs');
  assert.equal(stats.ownedCount, 3);
  assert.equal(stats.installedCount, 2);
  assert.equal(stats.wishlistCount, 2);
  assert.equal(stats.unlockedAchievements, 1);
  assert.equal(stats.totalAchievements, 2);
  assert.deepEqual(
    stats.recentEntries.map((e) => e.game.id),
    [2, 1, 3],
  );
});

test('resolveFavoriteShowcaseGames maps IDs across store and library while skipping missing IDs', () => {
  const g1 = makeGame(1, 'Alpha');
  const g2 = makeGame(2, 'Beta');
  const resolved = resolveFavoriteShowcaseGames([2, 999, 1], [g1], [makeEntry(10, g2)]);
  assert.deepEqual(
    resolved.map((g) => g.title),
    ['Beta', 'Alpha'],
  );
});

test('formatMemberSince formats valid dates and falls back safely', () => {
  assert.equal(formatMemberSince('2025-05-12T10:00:00.000Z'), 'May 2025');
  assert.equal(formatMemberSince('bad-date'), 'MTP Member');
  assert.equal(formatMemberSince(null), 'MTP Member');
});

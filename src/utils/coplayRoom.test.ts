import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COPLAY_ROOM_CODE,
  buildCoplayInviteUrl,
  buildFriendCoplayRoomCode,
  filterCoplayStoreGames,
  formatCoplayInviteSummary,
  isInlinePlayableStoreGame,
  mergeInvitableRoster,
  parseCoplayParamsFromSearch,
  sanitizeCoplayRoomCode,
} from './coplayRoom';
import type { GameItem } from '../types/mtp';

function makeGame(overrides: Partial<GameItem>): GameItem {
  return {
    id: 1,
    slug: 'sample-game',
    title: 'Sample Game',
    subtitle: 'Subtitle',
    description: 'Description',
    genre: 'Action',
    tags: ['Action'],
    developer: 'Studio',
    publisher: 'MTP',
    releaseDate: '2026-01-01',
    platforms: ['Windows'],
    rating: 4.5,
    reviewCount: 100,
    priceCents: 0,
    discountPercent: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: false,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 1,
    languages: ['English'],
    minSpecs: { os: 'Win', cpu: 'i5', ram: '8GB', gpu: 'GTX', storage: '1GB' },
    recSpecs: { os: 'Win', cpu: 'i7', ram: '16GB', gpu: 'RTX', storage: '1GB' },
    coverArt: '',
    heroBanner: '',
    screenshots: [],
    trailerUrl: '',
    browserGameUrl: '',
    officialStoreUrl: 'https://example.com',
    distributionLicense: 'MIT',
    packageChecksum: '',
    version: '1.0',
    downloadCount: 100,
    ...overrides,
  };
}

test('sanitizeCoplayRoomCode cleans punctuation and applies fallback', () => {
  assert.equal(sanitizeCoplayRoomCode(' mtp room! #42 '), 'MTPROOM42');
  assert.equal(sanitizeCoplayRoomCode('squad-alpha_9'), 'SQUAD-ALPHA_9');
  assert.equal(sanitizeCoplayRoomCode('   '), DEFAULT_COPLAY_ROOM_CODE);
});

test('buildCoplayInviteUrl and parseCoplayParamsFromSearch round-trip room and game', () => {
  const url = buildCoplayInviteUrl(
    'https://mtp.games/',
    'party-99',
    'sakura-clash-heartbeat-academy',
  );
  assert.equal(
    url,
    'https://mtp.games/?play=PARTY-99&game=sakura-clash-heartbeat-academy',
  );

  const parsed = parseCoplayParamsFromSearch(
    '?play=party-99&game=sakura-clash-heartbeat-academy',
  );
  assert.deepEqual(parsed, {
    roomCode: 'PARTY-99',
    gameSlug: 'sakura-clash-heartbeat-academy',
    autostart: false,
  });

  assert.equal(parseCoplayParamsFromSearch('?autostart=play').autostart, true);
  assert.equal(parseCoplayParamsFromSearch('').roomCode, null);
});

test('filterCoplayStoreGames prioritizes browser-playable Store titles and searches metadata', () => {
  const nonBrowser = makeGame({
    id: 1,
    slug: 'desktop-rts',
    title: '0 A.D. Empires',
    genre: 'Strategy',
    downloadCount: 5000,
  });
  const builtIn = makeGame({
    id: 2,
    slug: 'sakura-clash-heartbeat-academy',
    title: 'Sakura Clash: Heartbeat Academy',
    genre: 'Action',
    downloadCount: 200,
  });
  const zipUploaded = makeGame({
    id: 3,
    slug: 'neon-zip-racer',
    title: 'Neon Zip Racer',
    genre: 'Racing',
    browserGameUrl: '/browser-games/neon-zip/index.html',
    downloadCount: 50,
  });

  assert.equal(isInlinePlayableStoreGame(nonBrowser), false);
  assert.equal(isInlinePlayableStoreGame(builtIn), true);
  assert.equal(isInlinePlayableStoreGame(zipUploaded), true);

  const playableOnly = filterCoplayStoreGames([nonBrowser, builtIn, zipUploaded], '', true);
  assert.deepEqual(
    playableOnly.map((g) => g.slug),
    ['neon-zip-racer', 'sakura-clash-heartbeat-academy'],
  );

  const allSorted = filterCoplayStoreGames([nonBrowser, builtIn, zipUploaded], '', false);
  assert.deepEqual(
    allSorted.map((g) => g.slug),
    ['neon-zip-racer', 'sakura-clash-heartbeat-academy', 'desktop-rts'],
  );

  const searchRacing = filterCoplayStoreGames([nonBrowser, builtIn, zipUploaded], 'racing', false);
  assert.deepEqual(
    searchRacing.map((g) => g.slug),
    ['neon-zip-racer'],
  );
});

test('mergeInvitableRoster excludes self and blocked users, links live sockets, and formats invite copy', () => {
  const roster = mergeInvitableRoster({
    selfUserId: 10,
    selfSocketId: 'sock-self',
    friends: [
      {
        userId: 10,
        username: 'me',
        displayName: 'Me',
        avatarColor: '#111',
        status: 'online',
        currentGame: null,
        level: 5,
        friendshipStatus: 'accepted',
      },
      {
        userId: 20,
        username: 'sara_g',
        displayName: 'Sara',
        avatarColor: '#0071e3',
        status: 'offline',
        currentGame: null,
        level: 8,
        friendshipStatus: 'accepted',
      },
      {
        userId: 30,
        username: 'blocked_u',
        displayName: 'Blocked',
        avatarColor: '#999',
        status: 'online',
        currentGame: null,
        level: 2,
        friendshipStatus: 'blocked',
      },
      {
        userId: 40,
        username: 'kenji_k',
        displayName: 'Kenji',
        avatarColor: '#22c55e',
        status: 'offline',
        currentGame: null,
        level: 3,
        friendshipStatus: 'none',
      },
    ],
    onlinePresence: [
      { socketId: 'sock-self', userId: 10, displayName: 'Me' },
      { socketId: 'sock-sara', userId: 20, displayName: 'Sara' },
      { socketId: 'sock-guest', userId: null, displayName: 'Guest Two' },
    ],
  });

  assert.deepEqual(
    roster.map((p) => ({
      displayName: p.displayName,
      socketId: p.socketId,
      isOnline: p.isOnline,
      canAddFriend: p.canAddFriend,
    })),
    [
      { displayName: 'Sara', socketId: 'sock-sara', isOnline: true, canAddFriend: false },
      { displayName: 'Guest Two', socketId: 'sock-guest', isOnline: true, canAddFriend: false },
      { displayName: 'Kenji', socketId: null, isOnline: false, canAddFriend: true },
    ],
  );

  const onlineOnly = mergeInvitableRoster({
    selfUserId: 10,
    selfSocketId: 'sock-self',
    friends: [
      {
        userId: 40,
        username: 'kenji_k',
        displayName: 'Kenji',
        avatarColor: '#22c55e',
        status: 'offline',
        currentGame: null,
        level: 3,
        friendshipStatus: 'none',
      },
    ],
    onlinePresence: [{ socketId: 'sock-guest', userId: null, displayName: 'Guest Two' }],
    onlyOnline: true,
  });
  assert.equal(onlineOnly.length, 1);
  assert.equal(onlineOnly[0].displayName, 'Guest Two');

  assert.equal(buildFriendCoplayRoomCode(42, 'Aria Vance'), 'PLAY-ARIAVANCE-42');
  assert.equal(
    formatCoplayInviteSummary('Sara', 'SpliceDex 3D', 'room-7'),
    'Sara invited you to play SpliceDex 3D in room ROOM-7.',
  );
});


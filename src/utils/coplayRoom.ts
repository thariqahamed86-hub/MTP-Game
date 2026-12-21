import { isPlayableBrowserGame } from './animeGameEngine';
import type { GameItem } from '../types/mtp';

export const DEFAULT_COPLAY_ROOM_CODE = 'MTP-PLAY-01';

export function sanitizeCoplayRoomCode(
  raw: string | null | undefined,
  fallback = DEFAULT_COPLAY_ROOM_CODE,
): string {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

export function buildCoplayInviteUrl(
  origin: string,
  roomCode: string,
  gameSlug?: string | null,
): string {
  const safeOrigin = String(origin || '').replace(/\/+$/, '');
  const cleanRoom = sanitizeCoplayRoomCode(roomCode);
  const params = new URLSearchParams();
  params.set('play', cleanRoom);
  if (gameSlug && gameSlug.trim()) {
    params.set('game', gameSlug.trim());
  }
  return `${safeOrigin}/?${params.toString()}`;
}

export interface CoplayUrlParams {
  roomCode: string | null;
  gameSlug: string | null;
  autostart: boolean;
}

export function parseCoplayParamsFromSearch(search: string): CoplayUrlParams {
  try {
    const params = new URLSearchParams(search);
    const rawRoom = params.get('play');
    const roomCode =
      rawRoom && rawRoom.trim() ? sanitizeCoplayRoomCode(rawRoom, '') || null : null;
    const rawGame = params.get('game');
    const gameSlug = rawGame && rawGame.trim() ? rawGame.trim().slice(0, 120) : null;
    const autostart = params.get('autostart') === 'play' || params.get('autostart') === 'mp';
    return { roomCode, gameSlug, autostart };
  } catch {
    return { roomCode: null, gameSlug: null, autostart: false };
  }
}

export function isInlinePlayableStoreGame(game: Pick<GameItem, 'slug' | 'browserGameUrl'>): boolean {
  return isPlayableBrowserGame(game.slug, game.browserGameUrl);
}

export function filterCoplayStoreGames(
  games: GameItem[],
  searchQuery: string,
  onlyPlayable: boolean,
): GameItem[] {
  const q = searchQuery.trim().toLowerCase();
  return [...games]
    .filter((game) => {
      if (onlyPlayable && !isInlinePlayableStoreGame(game)) return false;
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        game.genre.toLowerCase().includes(q) ||
        game.developer.toLowerCase().includes(q) ||
        game.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      const aPlayable = isInlinePlayableStoreGame(a) ? 1 : 0;
      const bPlayable = isInlinePlayableStoreGame(b) ? 1 : 0;
      if (aPlayable !== bPlayable) return bPlayable - aPlayable;
      const aZip = Boolean(a.browserGameUrl?.trim()) ? 1 : 0;
      const bZip = Boolean(b.browserGameUrl?.trim()) ? 1 : 0;
      if (aZip !== bZip) return bZip - aZip;
      return b.downloadCount - a.downloadCount;
    });
}

export interface OnlinePresencePeer {
  socketId: string;
  userId?: number | null;
  displayName: string;
  avatarColor?: string;
  status?: string;
}

export interface FriendRosterInput {
  userId: number;
  username: string;
  displayName: string;
  avatarColor: string;
  status: string;
  currentGame: string | null;
  level: number;
  friendshipStatus: string;
}

export interface InvitablePlayer {
  key: string;
  userId: number | null;
  socketId: string | null;
  username: string;
  displayName: string;
  avatarColor: string;
  statusLabel: string;
  level: number;
  isOnline: boolean;
  isFriend: boolean;
  canAddFriend: boolean;
}

export interface IncomingCoplayInvite {
  inviteId: string;
  roomCode: string;
  gameSlug: string;
  gameTitle: string;
  fromSocketId: string;
  fromName: string;
  fromAvatarColor: string;
  createdAt?: string;
}

export function buildFriendCoplayRoomCode(
  friendUserId: number,
  displayName?: string | null,
): string {
  const cleanName = String(displayName || 'SQUAD')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
  const safeId = Number.isFinite(friendUserId) && friendUserId > 0 ? Math.floor(friendUserId) : 1;
  return sanitizeCoplayRoomCode(`PLAY-${cleanName || 'FRIEND'}-${safeId}`, DEFAULT_COPLAY_ROOM_CODE);
}

export function formatCoplayInviteSummary(
  fromName: string,
  gameTitle?: string | null,
  roomCode?: string | null,
): string {
  const sender = String(fromName || 'A friend').trim();
  const room = sanitizeCoplayRoomCode(roomCode, DEFAULT_COPLAY_ROOM_CODE);
  if (gameTitle && gameTitle.trim()) {
    return `${sender} invited you to play ${gameTitle.trim()} in room ${room}.`;
  }
  return `${sender} invited you to join Co-Play room ${room}.`;
}

export function mergeInvitableRoster(params: {
  friends: FriendRosterInput[];
  onlinePresence: OnlinePresencePeer[];
  selfUserId?: number | null;
  selfSocketId?: string | null;
  searchQuery?: string;
  onlyOnline?: boolean;
}): InvitablePlayer[] {
  const {
    friends,
    onlinePresence,
    selfUserId = null,
    selfSocketId = null,
    searchQuery = '',
    onlyOnline = false,
  } = params;

  const onlineByUserId = new Map<number, OnlinePresencePeer>();
  const guestSockets: OnlinePresencePeer[] = [];

  for (const peer of onlinePresence) {
    if (selfSocketId && peer.socketId === selfSocketId) continue;
    if (selfUserId && peer.userId === selfUserId) continue;
    if (typeof peer.userId === 'number' && peer.userId > 0) {
      if (!onlineByUserId.has(peer.userId)) {
        onlineByUserId.set(peer.userId, peer);
      }
    } else {
      guestSockets.push(peer);
    }
  }

  const merged: InvitablePlayer[] = [];
  const seenUserIds = new Set<number>();

  for (const friend of friends) {
    if (selfUserId && friend.userId === selfUserId) continue;
    if (friend.friendshipStatus === 'blocked') continue;
    seenUserIds.add(friend.userId);

    const livePeer = onlineByUserId.get(friend.userId);
    const isOnline = Boolean(livePeer) || friend.status === 'online' || friend.status === 'in-game';
    const isFriend = friend.friendshipStatus === 'accepted';
    const statusLabel = livePeer
      ? 'Live in MTP Games'
      : friend.currentGame
        ? `Playing ${friend.currentGame}`
        : friend.status === 'in-game'
          ? 'In Game'
          : friend.status === 'online'
            ? 'Online'
            : 'Offline';

    merged.push({
      key: `user-${friend.userId}`,
      userId: friend.userId,
      socketId: livePeer?.socketId ?? null,
      username: friend.username,
      displayName: friend.displayName,
      avatarColor: friend.avatarColor || '#0071e3',
      statusLabel,
      level: friend.level || 1,
      isOnline,
      isFriend,
      canAddFriend: !isFriend && friend.userId > 0,
    });
  }

  for (const guest of guestSockets) {
    merged.push({
      key: `sock-${guest.socketId}`,
      userId: null,
      socketId: guest.socketId,
      username: 'live-session',
      displayName: guest.displayName || 'Live Player',
      avatarColor: guest.avatarColor || '#0EA5E9',
      statusLabel: 'Live in MTP Games',
      level: 1,
      isOnline: true,
      isFriend: false,
      canAddFriend: false,
    });
  }

  const q = searchQuery.trim().toLowerCase();
  return merged
    .filter((entry) => {
      if (onlyOnline && !entry.isOnline) return false;
      if (!q) return true;
      return (
        entry.displayName.toLowerCase().includes(q) ||
        entry.username.toLowerCase().includes(q) ||
        entry.statusLabel.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aLiveSocket = a.socketId ? 1 : 0;
      const bLiveSocket = b.socketId ? 1 : 0;
      if (aLiveSocket !== bLiveSocket) return bLiveSocket - aLiveSocket;
      if (a.isOnline !== b.isOnline) return Number(b.isOnline) - Number(a.isOnline);
      if (a.isFriend !== b.isFriend) return Number(b.isFriend) - Number(a.isFriend);
      if (a.level !== b.level) return b.level - a.level;
      return a.displayName.localeCompare(b.displayName);
    });
}


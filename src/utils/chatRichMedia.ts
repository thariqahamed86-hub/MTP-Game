import type { ChatMessageType } from '../types/mtp';

export interface EmojiGroup {
  id: string;
  label: string;
  emojis: Array<{ char: string; name: string }>;
}

export interface StickerDefinition {
  id: string;
  label: string;
  caption: string;
  category: 'hype' | 'vibes' | 'gaming';
  accentColor: string;
  bgFrom: string;
  bgTo: string;
}

export const QUICK_REACTION_EMOJIS = ['❤️', '😂', '🔥', '👍', '🎮', '🎉'] as const;

export const EMOJI_GROUPS: EmojiGroup[] = [
  {
    id: 'smileys',
    label: 'Smileys & Vibes',
    emojis: [
      { char: '😀', name: 'grin happy' },
      { char: '😂', name: 'laughing lol tears' },
      { char: '🤣', name: 'rofl laugh' },
      { char: '😊', name: 'smile warm' },
      { char: '😍', name: 'heart eyes love' },
      { char: '🥰', name: 'love hearts' },
      { char: '😎', name: 'cool sunglasses' },
      { char: '🤩', name: 'star struck wow' },
      { char: '🥳', name: 'party celebrate' },
      { char: '😜', name: 'wink tongue' },
      { char: '🤔', name: 'thinking hmm' },
      { char: '😮', name: 'surprised shocked' },
      { char: '😭', name: 'crying sad' },
      { char: '😤', name: 'focused steam' },
      { char: '🤯', name: 'mind blown' },
      { char: '🫶', name: 'heart hands' },
    ],
  },
  {
    id: 'gaming',
    label: 'Gaming & Hype',
    emojis: [
      { char: '🎮', name: 'controller game' },
      { char: '🕹️', name: 'joystick arcade' },
      { char: '🏆', name: 'trophy win champion' },
      { char: '🥇', name: 'gold medal first' },
      { char: '⚡', name: 'lightning energy fast' },
      { char: '🔥', name: 'fire hype lit' },
      { char: '💥', name: 'boom explosion clutch' },
      { char: '🎯', name: 'bullseye target aim' },
      { char: '🛡️', name: 'shield defend' },
      { char: '⚔️', name: 'swords duel fight' },
      { char: '🚀', name: 'rocket launch' },
      { char: '💎', name: 'diamond gem rare' },
      { char: '👾', name: 'alien arcade monster' },
      { char: '🐉', name: 'dragon boss' },
      { char: '🎧', name: 'headset voice audio' },
      { char: '📹', name: 'video camera stream' },
    ],
  },
  {
    id: 'gestures',
    label: 'Gestures & Hearts',
    emojis: [
      { char: '👋', name: 'wave hello hi' },
      { char: '👍', name: 'thumbs up like' },
      { char: '👏', name: 'clap gg applause' },
      { char: '🙌', name: 'hands up celebrate' },
      { char: '🤝', name: 'handshake squad deal' },
      { char: '✌️', name: 'peace victory' },
      { char: '💪', name: 'strong flex carry' },
      { char: '🫡', name: 'salute respect' },
      { char: '❤️', name: 'red heart love' },
      { char: '💜', name: 'purple heart' },
      { char: '💙', name: 'blue heart' },
      { char: '✨', name: 'sparkles magic' },
      { char: '🎉', name: 'confetti party' },
      { char: '🍕', name: 'pizza break food' },
      { char: '☕', name: 'coffee chill' },
      { char: '🌙', name: 'night moon late' },
    ],
  },
];

export const STICKER_CATALOG: StickerDefinition[] = [
  {
    id: 'gg-crown',
    label: 'GG Crown',
    caption: 'GGWP!',
    category: 'gaming',
    accentColor: '#F59E0B',
    bgFrom: '#1E1B4B',
    bgTo: '#312E81',
  },
  {
    id: 'hype-fire',
    label: 'Clutch Fire',
    caption: 'CLUTCH!',
    category: 'hype',
    accentColor: '#F97316',
    bgFrom: '#431407',
    bgTo: '#7C2D12',
  },
  {
    id: 'heart-burst',
    label: 'Squad Love',
    caption: 'LOVE IT',
    category: 'vibes',
    accentColor: '#EC4899',
    bgFrom: '#500724',
    bgTo: '#831843',
  },
  {
    id: 'lol-tears',
    label: 'Anime LOL',
    caption: 'HAHAHA',
    category: 'vibes',
    accentColor: '#38BDF8',
    bgFrom: '#0C4A6E',
    bgTo: '#075985',
  },
  {
    id: 'squad-up',
    label: 'Squad Up',
    caption: 'READY UP',
    category: 'gaming',
    accentColor: '#10B981',
    bgFrom: '#064E3B',
    bgTo: '#047857',
  },
  {
    id: 'clutch-aim',
    label: 'Headshot',
    caption: 'BULLSEYE',
    category: 'gaming',
    accentColor: '#EF4444',
    bgFrom: '#450A0A',
    bgTo: '#7F1D1D',
  },
  {
    id: 'confetti-win',
    label: 'Victory Trophy',
    caption: '#1 WIN',
    category: 'hype',
    accentColor: '#FACC15',
    bgFrom: '#422006',
    bgTo: '#713F12',
  },
  {
    id: 'anime-star',
    label: 'Star Power',
    caption: 'SUGOI!',
    category: 'hype',
    accentColor: '#A855F7',
    bgFrom: '#3B0764',
    bgTo: '#581C87',
  },
  {
    id: 'chill-coffee',
    label: 'AFK Coffee',
    caption: 'BRB ☕',
    category: 'vibes',
    accentColor: '#D97706',
    bgFrom: '#27272A',
    bgTo: '#3F3F46',
  },
  {
    id: 'mic-drop',
    label: 'Voice Active',
    caption: 'HOP ON!',
    category: 'gaming',
    accentColor: '#0A84FF',
    bgFrom: '#0F172A',
    bgTo: '#1E3A8A',
  },
  {
    id: 'pizza-break',
    label: 'Snack Break',
    caption: 'PIZZA TIME',
    category: 'vibes',
    accentColor: '#FB7185',
    bgFrom: '#4C0519',
    bgTo: '#881337',
  },
  {
    id: 'rage-spark',
    label: 'Power Surge',
    caption: 'MAX POWER',
    category: 'hype',
    accentColor: '#22D3EE',
    bgFrom: '#083344',
    bgTo: '#155E75',
  },
];

export function findStickerById(stickerId: string | null | undefined): StickerDefinition | null {
  if (!stickerId) return null;
  return STICKER_CATALOG.find((s) => s.id === stickerId) ?? null;
}

/**
 * Returns true if the message contains only 1-3 emoji graphemes (and whitespace),
 * allowing the UI to render expressive jumbo emoji bubbles.
 */
export function isJumboEmojiMessage(content: string): boolean {
  const trimmed = String(content || '').trim();
  if (!trimmed || trimmed.length > 24) return false;
  if (/[a-zA-Z0-9]/.test(trimmed)) return false;

  const stripped = trimmed.replace(/\s+/g, '');
  if (!stripped) return false;

  // Match Extended Pictographic / emoji sequences
  const emojiRegex = /^(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\p{Emoji_Component})+$/u;
  if (!emojiRegex.test(stripped)) return false;

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const count = Array.from(seg.segment(stripped)).length;
    return count >= 1 && count <= 3;
  }

  return Array.from(stripped).length <= 6;
}

export function parseReactionsMap(raw: unknown): Record<string, string[]> {
  if (!raw) return {};
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

  const clean: Record<string, string[]> = {};
  for (const [emoji, actors] of Object.entries(parsed)) {
    if (typeof emoji === 'string' && emoji.trim() && Array.isArray(actors)) {
      const validActors = Array.from(
        new Set(actors.map((a) => String(a).trim()).filter(Boolean)),
      ).slice(0, 64);
      if (validActors.length > 0) {
        clean[emoji.slice(0, 16)] = validActors;
      }
    }
  }
  return clean;
}

export function toggleReactionInMap(
  currentMap: Record<string, string[]>,
  emoji: string,
  actorName: string,
): Record<string, string[]> {
  const cleanEmoji = String(emoji || '').trim().slice(0, 16);
  const cleanActor = String(actorName || 'Player').trim().slice(0, 48);
  if (!cleanEmoji || !cleanActor) return { ...currentMap };

  const next: Record<string, string[]> = { ...currentMap };
  const existing = next[cleanEmoji] ? [...next[cleanEmoji]] : [];
  const idx = existing.indexOf(cleanActor);

  if (idx >= 0) {
    existing.splice(idx, 1);
  } else {
    existing.push(cleanActor);
  }

  if (existing.length === 0) {
    delete next[cleanEmoji];
  } else {
    next[cleanEmoji] = existing;
  }
  return next;
}

/**
 * Generates a deterministic Direct Message room slug for two players (or guest + friend).
 */
export function buildFriendDmSlug(currentUserId: number | null | undefined, friendUserId: number): string {
  const targetId = Math.max(1, Math.floor(Number(friendUserId) || 1));
  if (currentUserId && currentUserId > 0) {
    const low = Math.min(currentUserId, targetId);
    const high = Math.max(currentUserId, targetId);
    return `dm-${low}-${high}`;
  }
  return `dm-guest-${targetId}`;
}

/**
 * Generates a deterministic, uppercase WebRTC room code for calling a specific friend.
 */
export function buildFriendCallRoomCode(friendUserId: number, friendDisplayName?: string): string {
  const cleanTag = String(friendDisplayName || 'FRIEND')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'FRIEND';
  const idPart = Math.max(1, Math.floor(Number(friendUserId) || 1));
  return `DM-${cleanTag}-${idPart}`;
}

export function isValidChatMediaUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeChatMessageType(raw: unknown, hasMediaUrl: boolean, mediaMime: string, hasSticker: boolean, content: string): ChatMessageType {
  if (hasSticker || raw === 'sticker') return 'sticker';
  if (raw === 'video' || (hasMediaUrl && mediaMime.startsWith('video/'))) return 'video';
  if (raw === 'image' || (hasMediaUrl && mediaMime.startsWith('image/'))) return 'image';
  if (raw === 'emoji' || isJumboEmojiMessage(content)) return 'emoji';
  return 'text';
}

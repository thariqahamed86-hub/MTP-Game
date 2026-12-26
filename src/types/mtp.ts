export type GameGenre =
  | 'Action'
  | 'Adventure'
  | 'Racing'
  | 'Sports'
  | 'Simulation'
  | 'Strategy'
  | 'RPG'
  | 'Puzzle'
  | 'Horror'
  | 'Multiplayer'
  | 'Shooting'
  | 'Survival'
  | 'Arcade'
  | 'Indie'
  | 'Open World'
  | 'Casual'
  | 'Educational';

export interface SystemSpecs {
  os: string;
  cpu: string;
  ram: string;
  gpu: string;
  storage: string;
  directx?: string;
  network?: string;
  sound?: string;
  notes?: string;
}

export interface TrailerItem {
  title: string;
  url: string;
  poster?: string;
  kind: 'hls' | 'mp4' | 'youtube';
}

export type StoreEcosystemKey =
  | 'website'
  | 'steam'
  | 'epic'
  | 'playstation'
  | 'xbox'
  | 'nintendo'
  | 'mtp_browser'
  | 'mtp_exe'
  | 'custom';

export type MtpDirectSlotKey = 'mtp_browser' | 'mtp_exe';
export type ExternalStoreSlotKey = Exclude<StoreEcosystemKey, 'custom' | MtpDirectSlotKey>;

export interface StoreConnection {
  platform: StoreEcosystemKey;
  label: string;
  url: string;
  customPriceCents?: number;
  customDiscountPercent?: number;
}

export interface GameItem {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  genre: string;
  tags: string[];
  developer: string;
  publisher: string;
  releaseDate: string;
  platforms: string[];
  rating: number;
  reviewCount: number;
  priceCents: number;
  discountPercent: number;
  isFree: boolean;
  isOpenSource: boolean;
  isFeatured: boolean;
  isExclusive: boolean;
  isUpcoming: boolean;
  sizeGb: number;
  languages: string[];
  minSpecs: SystemSpecs;
  recSpecs: SystemSpecs;
  coverArt: string;
  heroBanner: string;
  screenshots: string[];
  trailerUrl: string;
  trailers?: TrailerItem[];
  browserGameUrl?: string;
  downloadPackageUrl?: string;
  officialStoreUrl: string;
  storeLinks?: StoreConnection[];
  distributionLicense: string;
  packageChecksum: string;
  version: string;
  downloadCount: number;
}

export interface UserProfile {
  id: number;
  uid: string;
  username: string;
  displayName: string;
  email: string;
  bio: string;
  avatarColor: string;
  avatarUrl?: string;
  bannerUrl?: string;
  favoriteGameIds?: number[];
  role: 'user' | 'moderator' | 'admin';
  xp: number;
  level: number;
  status: string;
  currentGame: string | null;
  privacySettings: {
    showOnlineStatus: boolean;
    allowFriendRequests: boolean;
    allowIncomingCalls: boolean;
    publicLibrary: boolean;
  };
  createdAt: string;
}

export interface LibraryEntry {
  id: number;
  userId: number;
  gameId: number;
  status: 'owned' | 'installing' | 'installed' | 'uninstalled';
  installPath: string | null;
  installedVersion: string | null;
  playtimeMinutes: number;
  isFavorite: boolean;
  lastPlayedAt: string | null;
  addedAt: string;
  game: GameItem;
}

export interface GameReview {
  id: number;
  userId: number;
  gameId: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  recommended: boolean;
  helpfulCount: number;
  createdAt: string;
}

export interface FriendRecord {
  id: number;
  userId: number;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl?: string;
  status: string;
  currentGame: string | null;
  level: number;
  friendshipStatus: 'pending' | 'accepted' | 'blocked';
}

export type ChatMessageType = 'text' | 'image' | 'video' | 'sticker' | 'emoji';

export interface ChatRoomItem {
  id: number;
  slug: string;
  name: string;
  isGroup: boolean;
  createdAt: string;
}

export interface ChatMessageItem {
  id: number;
  roomId: number;
  senderId: number | null;
  senderName: string;
  content: string;
  messageType?: ChatMessageType;
  mediaUrl?: string;
  mediaMime?: string;
  stickerId?: string;
  reactions?: Record<string, string[]>;
  reported: boolean;
  createdAt: string;
}

export interface CallHistoryItem {
  id: number;
  roomCode: string;
  callType: 'voice' | 'video' | 'group-voice' | 'group-video';
  hostName: string;
  participants: string[];
  status: string;
  durationSeconds: number;
  startedAt: string;
}

export interface NewsArticleItem {
  id: number;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  author: string;
  coverArt: string;
  publishedAt: string;
  isFeatured: boolean;
}

export interface GamingEventItem {
  id: number;
  title: string;
  gameTitle: string;
  eventType: string;
  startDate: string;
  endDate: string;
  prizePool: string;
  participantsCount: number;
  status: string;
  description: string;
}

export interface AchievementItem {
  id: number;
  code: string;
  title: string;
  description: string;
  xpReward: number;
  category: string;
  unlocked: boolean;
  unlockedAt?: string | null;
}

export interface SupportTicketItem {
  id: number;
  userEmail: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in-progress' | 'resolved';
  adminReply: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  bio: text('bio').notNull().default('Exploring new worlds on MTP Games.'),
  avatarColor: text('avatar_color').notNull().default('#F97316'),
  avatarUrl: text('avatar_url').notNull().default(''),
  bannerUrl: text('banner_url').notNull().default(''),
  favoriteGameIds: text('favorite_game_ids').notNull().default('[]'),
  role: text('role').notNull().default('user'),
  xp: integer('xp').notNull().default(450),
  level: integer('level').notNull().default(4),
  status: text('status').notNull().default('online'),
  currentGame: text('current_game'),
  privacySettings: text('privacy_settings')
    .notNull()
    .default(
      JSON.stringify({
        showOnlineStatus: true,
        allowFriendRequests: true,
        allowIncomingCalls: true,
        publicLibrary: true,
      }),
    ),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const games = pgTable('games', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  description: text('description').notNull(),
  genre: text('genre').notNull(),
  tags: text('tags').notNull().default('[]'),
  developer: text('developer').notNull(),
  publisher: text('publisher').notNull(),
  releaseDate: text('release_date').notNull(),
  platforms: text('platforms').notNull().default('["Windows","Linux"]'),
  rating: real('rating').notNull().default(4.5),
  reviewCount: integer('review_count').notNull().default(120),
  priceCents: integer('price_cents').notNull().default(0),
  discountPercent: integer('discount_percent').notNull().default(0),
  isFree: boolean('is_free').notNull().default(false),
  isOpenSource: boolean('is_open_source').notNull().default(false),
  isFeatured: boolean('is_featured').notNull().default(false),
  isExclusive: boolean('is_exclusive').notNull().default(false),
  isUpcoming: boolean('is_upcoming').notNull().default(false),
  sizeGb: real('size_gb').notNull().default(12.5),
  languages: text('languages')
    .notNull()
    .default('["English","Spanish","French","German","Japanese"]'),
  minSpecs: text('min_specs').notNull(),
  recSpecs: text('rec_specs').notNull(),
  coverArt: text('cover_art').notNull(),
  heroBanner: text('hero_banner').notNull(),
  screenshots: text('screenshots').notNull().default('[]'),
  trailerUrl: text('trailer_url').notNull().default(''),
  browserGameUrl: text('browser_game_url').notNull().default(''),
  downloadPackageUrl: text('download_package_url').notNull().default(''),
  officialStoreUrl: text('official_store_url').notNull(),
  storeLinks: text('store_links').notNull().default('[]'),
  distributionLicense: text('distribution_license').notNull(),
  packageChecksum: text('package_checksum').notNull().default(''),
  version: text('version').notNull().default('1.0.0'),
  downloadCount: integer('download_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userLibrary = pgTable(
  'user_library',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    gameId: integer('game_id')
      .references(() => games.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('owned'),
    installPath: text('install_path'),
    installedVersion: text('installed_version'),
    playtimeMinutes: integer('playtime_minutes').notNull().default(0),
    isFavorite: boolean('is_favorite').notNull().default(false),
    lastPlayedAt: timestamp('last_played_at'),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_library_user_game_idx').on(table.userId, table.gameId)],
);

export const wishlist = pgTable(
  'wishlist',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    gameId: integer('game_id')
      .references(() => games.id, { onDelete: 'cascade' })
      .notNull(),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlist_user_game_idx').on(table.userId, table.gameId)],
);

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  gameId: integer('game_id')
    .references(() => games.id, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  rating: integer('rating').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  recommended: boolean('recommended').notNull().default(true),
  helpfulCount: integer('helpful_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const friendships = pgTable(
  'friendships',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    friendId: integer('friend_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('accepted'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('friendships_pair_idx').on(table.userId, table.friendId)],
);

export const chatRooms = pgTable('chat_rooms', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  isGroup: boolean('is_group').notNull().default(false),
  createdById: integer('created_by_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .references(() => chatRooms.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: integer('sender_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  senderName: text('sender_name').notNull(),
  content: text('content').notNull(),
  messageType: text('message_type').notNull().default('text'),
  mediaUrl: text('media_url').notNull().default(''),
  mediaMime: text('media_mime').notNull().default(''),
  stickerId: text('sticker_id').notNull().default(''),
  reactions: text('reactions').notNull().default('{}'),
  reported: boolean('reported').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const callHistory = pgTable('call_history', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull(),
  callType: text('call_type').notNull(),
  hostUserId: integer('host_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  hostName: text('host_name').notNull(),
  participants: text('participants').notNull().default('[]'),
  status: text('status').notNull().default('completed'),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  endedAt: timestamp('ended_at'),
});

export const newsArticles = pgTable('news_articles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  summary: text('summary').notNull(),
  body: text('body').notNull(),
  author: text('author').notNull(),
  coverArt: text('cover_art').notNull(),
  publishedAt: text('published_at').notNull(),
  isFeatured: boolean('is_featured').notNull().default(false),
});

export const gamingEvents = pgTable('gaming_events', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  gameTitle: text('game_title').notNull(),
  eventType: text('event_type').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  prizePool: text('prize_pool').notNull(),
  participantsCount: integer('participants_count').notNull().default(0),
  status: text('status').notNull().default('upcoming'),
  description: text('description').notNull(),
});

export const achievements = pgTable('achievements', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  xpReward: integer('xp_reward').notNull().default(100),
  category: text('category').notNull(),
});

export const userAchievements = pgTable(
  'user_achievements',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    achievementId: integer('achievement_id')
      .references(() => achievements.id, { onDelete: 'cascade' })
      .notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_achievements_pair_idx').on(table.userId, table.achievementId),
  ],
);

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  userEmail: text('user_email').notNull(),
  category: text('category').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'),
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id'),
  actorName: text('actor_name').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const systemConfig = pgTable('system_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

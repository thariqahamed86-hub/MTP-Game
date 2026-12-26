import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import AdmZip from 'adm-zip';
import express from 'express';
import dotenv from 'dotenv';
import { and, count, desc, eq, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  achievements,
  auditLogs,
  callHistory,
  chatMessages,
  chatRooms,
  friendships,
  games,
  gamingEvents,
  newsArticles,
  reviews,
  supportTickets,
  systemConfig,
  userAchievements,
  userLibrary,
  users,
  wishlist,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seedData.ts';
import {
  hashPassword,
  optionalAuth,
  requireAdmin,
  requireAuth,
  signSessionToken,
  verifyPassword,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { attachRealtimeServer } from './src/server/realtime.ts';
import { streamCompleteProjectZip } from './src/server/deliverablesZip.ts';
import { streamDesktopAppZip } from './src/server/desktopAppZip.ts';
import {
  enrichGameRowIfNeeded,
  ensureNativeHeroTrailers,
  hydrateCatalogueMediaBatch,
} from './src/server/mediaEnricher.ts';
import {
  PRIMARY_GEMINI_MODEL,
  askGameConcierge,
  generateSpliceArchitectPlan,
  isGeminiConfigured,
} from './src/server/geminiService.ts';
import {
  classifyGeminiError,
  selectRelevantCatalogueForPrompt,
  type UnlockedCreatureInput,
} from './src/utils/aiHelpers.ts';
import {
  computeRecommendedGames,
  computeXpLevel,
  FEATURED_HERO_LIMIT,
  validateGameInput,
} from './src/utils/catalogueLogic.ts';
import { parseTrailerField } from './src/utils/mediaHelpers.ts';
import { detectUploadedMediaType, normalizeServerGamePayload } from './src/utils/adminGameForm.ts';
import {
  detectExeMagicBytes,
  detectZipMagicBytes,
  inspectGameZipKind,
  MAX_BROWSER_GAME_EXTRACTED_BYTES,
  MAX_BROWSER_GAME_ZIP_BYTES,
  prepareBrowserGameZipEntries,
} from './src/utils/browserGameZip.ts';
import { buildFriendDmSlug, parseReactionsMap } from './src/utils/chatRichMedia.ts';
import {
  DEFAULT_PRIVACY_SETTINGS,
  isSafeProfileImageUrl,
  sanitizeAvatarColor,
  sanitizeFavoriteGameIds,
  sanitizePrivacySettings,
  sanitizeProfileStatus,
} from './src/utils/profileHelpers.ts';
import { normalizeStoreConnections, pickPrimaryStoreUrl } from './src/utils/storeConnections.ts';
import {
  CURRENCY_TO_STORE_REGION,
  buildOfficialStoreRows,
  extractSteamAppIdFromUrl,
  formatLiveSteamPrice,
  pickBestNintendoMatch,
  pickBestPlayStationMatch,
  pickBestSteamSearchMatch,
  pickBestXboxPrice,
  pickXboxCandidateIds,
  sanitizeCurrencyParam,
  sanitizeStoreSearchQuery,
  type LiveSteamPriceInfo,
  type LiveStorePriceInfo,
  type NintendoAlgoliaHit,
  type OfficialPricesResponse,
  type PlayStationChihiroItem,
  type SteamPriceOverviewInput,
  type SteamSearchCandidate,
  type StoreRegionConfig,
  type XboxAutosuggestProduct,
  type XboxCatalogProduct,
} from './src/utils/officialStorePricing.ts';
import type { GameItem, SystemSpecs } from './src/types/mtp.ts';

dotenv.config();

const PORT = Number(process.env['PORT']) || 3000;
const isProd = process.env['NODE_ENV'] === 'production';

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function serializeGame(row: typeof games.$inferSelect): GameItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    genre: row.genre,
    tags: parseJsonSafe<string[]>(row.tags, []),
    developer: row.developer,
    publisher: row.publisher,
    releaseDate: row.releaseDate,
    platforms: parseJsonSafe<string[]>(row.platforms, ['Windows']),
    rating: Number(row.rating),
    reviewCount: row.reviewCount,
    priceCents: row.priceCents,
    discountPercent: row.discountPercent,
    isFree: row.isFree,
    isOpenSource: row.isOpenSource,
    isFeatured: row.isFeatured,
    isExclusive: row.isExclusive,
    isUpcoming: row.isUpcoming,
    sizeGb: Number(row.sizeGb),
    languages: parseJsonSafe<string[]>(row.languages, ['English']),
    minSpecs: parseJsonSafe(row.minSpecs, { os: 'Windows 10', cpu: 'Quad Core', ram: '8 GB', gpu: 'GTX 1050', storage: '10 GB' }),
    recSpecs: parseJsonSafe(row.recSpecs, { os: 'Windows 11', cpu: '6-Core', ram: '16 GB', gpu: 'RTX 3060', storage: '20 GB SSD' }),
    coverArt: row.coverArt,
    heroBanner: row.heroBanner,
    screenshots: parseJsonSafe<string[]>(row.screenshots, []),
    trailerUrl: row.trailerUrl,
    trailers: parseTrailerField(row.trailerUrl),
    browserGameUrl: row.browserGameUrl || '',
    downloadPackageUrl: row.downloadPackageUrl || '',
    officialStoreUrl: row.officialStoreUrl,
    storeLinks: normalizeStoreConnections(parseJsonSafe(row.storeLinks, [])),
    distributionLicense: row.distributionLicense,
    packageChecksum: row.packageChecksum,
    version: row.version,
    downloadCount: row.downloadCount,
  };
}

function serializeUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    bio: u.bio,
    avatarColor: u.avatarColor,
    avatarUrl: isSafeProfileImageUrl(u.avatarUrl) ? u.avatarUrl : '',
    bannerUrl: isSafeProfileImageUrl(u.bannerUrl) ? u.bannerUrl : '',
    favoriteGameIds: sanitizeFavoriteGameIds(parseJsonSafe<number[]>(u.favoriteGameIds, [])),
    role: u.role,
    xp: u.xp,
    level: u.level,
    status: u.status,
    currentGame: u.currentGame,
    privacySettings: sanitizePrivacySettings(
      parseJsonSafe(u.privacySettings, DEFAULT_PRIVACY_SETTINGS),
      DEFAULT_PRIVACY_SETTINGS,
    ),
    createdAt: u.createdAt.toISOString(),
  };
}

async function awardAchievement(userId: number, code: string) {
  try {
    const ach = await db.select().from(achievements).where(eq(achievements.code, code)).limit(1);
    if (!ach.length) return;
    const inserted = await db
      .insert(userAchievements)
      .values({ userId, achievementId: ach[0].id })
      .onConflictDoNothing()
      .returning();
    if (inserted.length) {
      const current = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (current.length) {
        const nextXp = current[0].xp + ach[0].xpReward;
        const nextLevel = computeXpLevel(nextXp).level;
        await db.update(users).set({ xp: nextXp, level: nextLevel }).where(eq(users.id, userId));
      }
    }
  } catch (err) {
    console.error('Failed awarding achievement:', err);
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const realtime = attachRealtimeServer(httpServer);

  const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const BROWSER_GAMES_DIR = path.resolve(process.cwd(), 'public', 'browser-games');
  fs.mkdirSync(BROWSER_GAMES_DIR, { recursive: true });
  const GAME_PACKAGES_DIR = path.resolve(process.cwd(), 'public', 'game-packages');
  fs.mkdirSync(GAME_PACKAGES_DIR, { recursive: true });

  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  }, express.static(UPLOADS_DIR, { index: false, maxAge: '7d' }));
  app.use('/uploads', (_req, res) => {
    res.status(404).json({ error: 'Media asset not found.' });
  });

  app.use('/browser-games', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    next();
  }, express.static(BROWSER_GAMES_DIR, { dotfiles: 'deny', index: 'index.html', maxAge: '1h' }));
  app.use('/browser-games', (_req, res) => {
    res.status(404).json({ error: 'Browser game bundle file not found.' });
  });

  app.get('/api/packages/:filename', async (req, res) => {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-z0-9][a-z0-9._-]{2,140}\.(zip|exe)$/i.test(filename) || filename.includes('..')) {
      res.status(400).json({ error: 'Invalid package filename.' });
      return;
    }
    const filePath = path.resolve(GAME_PACKAGES_DIR, filename);
    if (!filePath.startsWith(GAME_PACKAGES_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        res.status(404).json({ error: 'Game package not found.' });
        return;
      }
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(filePath);
    } catch {
      res.status(404).json({ error: 'Game package not found.' });
    }
  });

  // Lazy seed middleware on API requests (never runs eagerly on startup)
  app.use('/api', async (_req, _res, next) => {
    try {
      await ensureDatabaseSeeded();
    } catch (err) {
      console.error('Lazy seed skipped due to DB error:', err);
    }
    next();
  });

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'MTP Games Unified Platform',
      realtime: realtime.getActiveStats(),
      timestamp: new Date().toISOString(),
    });
  });

  // ==================== AUTHENTICATION ====================
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { username, displayName, email, password } = req.body as {
        username?: string;
        displayName?: string;
        email?: string;
        password?: string;
      };
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanUsername = String(username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      const cleanDisplay = String(displayName || username || '').trim();
      if (!cleanEmail.includes('@') || cleanUsername.length < 3 || !password || password.length < 6) {
        res.status(400).json({ error: 'Provide a valid email, username (3+ chars), and password (6+ chars).' });
        return;
      }

      const existing = await db
        .select()
        .from(users)
        .where(or(eq(users.email, cleanEmail), eq(users.username, cleanUsername)))
        .limit(1);
      if (existing.length) {
        res.status(409).json({ error: 'An account with this email or username already exists.' });
        return;
      }

      const uid = `local_${crypto.randomBytes(10).toString('hex')}`;
      const passwordHash = hashPassword(password);
      const colors = ['#F97316', '#0EA5E9', '#10B981', '#8B5CF6', '#EC4899'];
      const avatarColor = colors[Math.floor(Math.random() * colors.length)];

      const [created] = await db
        .insert(users)
        .values({
          uid,
          username: cleanUsername,
          displayName: cleanDisplay || cleanUsername,
          email: cleanEmail,
          passwordHash,
          avatarColor,
          role: 'user',
          xp: 100,
          level: 1,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorId: created.id,
        actorName: created.displayName,
        action: 'USER_REGISTERED',
        entityType: 'users',
        entityId: String(created.id),
        details: `New player account created (${created.username}).`,
      });

      const token = signSessionToken({ uid: created.uid, email: created.email });
      res.status(201).json({
        token,
        user: serializeUser(created),
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }
      const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
      if (!rows.length || !rows[0].passwordHash || !verifyPassword(password, rows[0].passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const u = rows[0];
      const token = signSessionToken({ uid: u.uid, email: u.email });
      res.json({
        token,
        user: serializeUser(u),
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Sign in failed. Please try again.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db.select().from(users).where(eq(users.id, req.authUser!.id)).limit(1);
      if (!rows.length) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      const u = rows[0];
      res.json({
        user: serializeUser(u),
      });
    } catch (err) {
      console.error('Auth me error:', err);
      res.status(500).json({ error: 'Failed to load profile.' });
    }
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        displayName,
        bio,
        status,
        avatarColor,
        avatarUrl,
        bannerUrl,
        favoriteGameIds,
        privacySettings,
      } = req.body as {
        displayName?: string;
        bio?: string;
        status?: string;
        avatarColor?: string;
        avatarUrl?: string;
        bannerUrl?: string;
        favoriteGameIds?: unknown;
        privacySettings?: Record<string, unknown>;
      };
      const existingRows = await db
        .select()
        .from(users)
        .where(eq(users.id, req.authUser!.id))
        .limit(1);
      if (!existingRows.length) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      const existing = existingRows[0];

      const updates: Partial<typeof users.$inferInsert> = {};
      if (typeof displayName === 'string' && displayName.trim().length >= 2) {
        updates.displayName = displayName.trim().slice(0, 60);
      }
      if (typeof bio === 'string') {
        updates.bio = bio.trim().slice(0, 300);
      }
      if (typeof status === 'string') {
        updates.status = sanitizeProfileStatus(status, sanitizeProfileStatus(existing.status));
      }
      if (typeof avatarColor === 'string') {
        updates.avatarColor = sanitizeAvatarColor(avatarColor, existing.avatarColor);
      }
      if (typeof avatarUrl === 'string') {
        const cleanAvatar = avatarUrl.trim();
        if (cleanAvatar === '') {
          updates.avatarUrl = '';
        } else if (isSafeProfileImageUrl(cleanAvatar)) {
          updates.avatarUrl = cleanAvatar;
        } else {
          res.status(400).json({ error: 'Invalid avatar image URL.' });
          return;
        }
      }
      if (typeof bannerUrl === 'string') {
        const cleanBanner = bannerUrl.trim();
        if (cleanBanner === '') {
          updates.bannerUrl = '';
        } else if (isSafeProfileImageUrl(cleanBanner)) {
          updates.bannerUrl = cleanBanner;
        } else {
          res.status(400).json({ error: 'Invalid banner image URL.' });
          return;
        }
      }
      if (favoriteGameIds !== undefined) {
        updates.favoriteGameIds = JSON.stringify(sanitizeFavoriteGameIds(favoriteGameIds));
      }
      if (privacySettings && typeof privacySettings === 'object' && !Array.isArray(privacySettings)) {
        const currentPrivacy = sanitizePrivacySettings(
          parseJsonSafe(existing.privacySettings, DEFAULT_PRIVACY_SETTINGS),
          DEFAULT_PRIVACY_SETTINGS,
        );
        updates.privacySettings = JSON.stringify(
          sanitizePrivacySettings(privacySettings, currentPrivacy),
        );
      }

      if (Object.keys(updates).length === 0) {
        res.json({ user: serializeUser(existing) });
        return;
      }

      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, req.authUser!.id))
        .returning();

      res.json({
        user: serializeUser(updated),
      });
    } catch (err) {
      console.error('Profile update error:', err);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  app.post(
    '/api/profile/upload',
    requireAuth,
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
      limit: '10mb',
    }),
    async (req: AuthRequest, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Upload body is empty or unsupported image type.' });
          return;
        }
        const rawHeaderName = String(req.header('x-filename') || '');
        let decodedName = '';
        try {
          decodedName = path.basename(decodeURIComponent(rawHeaderName));
        } catch {
          decodedName = path.basename(rawHeaderName);
        }

        const detected = detectUploadedMediaType(req.body, decodedName);
        if (!detected || detected.kind !== 'image') {
          res.status(400).json({
            error: 'Unsupported image signature. Allowed: PNG, JPEG, WebP, or GIF.',
          });
          return;
        }
        const maxProfileImageBytes = 10 * 1024 * 1024;
        if (req.body.length > maxProfileImageBytes) {
          res.status(413).json({
            error: 'Profile images must be 10 MB or smaller.',
          });
          return;
        }

        const safeFileName = `profile-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, safeFileName);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }

        await fs.promises.writeFile(targetPath, req.body);

        res.status(201).json({
          url: `/uploads/${safeFileName}`,
          mimeType: detected.mimeType,
          sizeBytes: req.body.length,
        });
      } catch (err) {
        console.error('Profile image upload error:', err);
        res.status(500).json({ error: 'Failed to store profile image.' });
      }
    },
  );

  // ==================== FIRST-RUN ADMIN BOOTSTRAP (Part 27) ====================
  app.get('/api/admin/bootstrap-status', async (_req, res) => {
    try {
      const claimedRow = await db
        .select()
        .from(systemConfig)
        .where(eq(systemConfig.key, 'admin_bootstrap_claimed'))
        .limit(1);
      const hasEnvPasscode = Boolean(process.env['MTP_ADMIN_PASSCODE']?.trim());
      res.json({
        claimed: claimedRow.length > 0 && claimedRow[0].value === 'true',
        hasEnvPasscode,
      });
    } catch (err) {
      console.error('Bootstrap status error:', err);
      res.status(500).json({ error: 'Could not check admin setup status.' });
    }
  });

  app.post('/api/admin/bootstrap', async (req, res) => {
    try {
      const { email, displayName, password } = req.body as {
        email?: string;
        displayName?: string;
        password?: string;
      };
      const envPasscode = process.env['MTP_ADMIN_PASSCODE']?.trim();
      const claimedRow = await db
        .select()
        .from(systemConfig)
        .where(eq(systemConfig.key, 'admin_bootstrap_claimed'))
        .limit(1);
      const alreadyClaimed = claimedRow.length > 0 && claimedRow[0].value === 'true';

      if (envPasscode) {
        if (!password || password !== envPasscode) {
          res.status(401).json({ error: 'Invalid administrator passcode.' });
          return;
        }
      } else if (alreadyClaimed) {
        res.status(403).json({
          error: 'Initial admin setup is locked. Please sign in with your administrator account.',
        });
        return;
      }

      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail.includes('@') || !password || password.length < 8) {
        res.status(400).json({ error: 'Enter a valid admin email and password (8+ characters).' });
        return;
      }

      const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
      let adminUser: typeof users.$inferSelect;
      const passwordHash = hashPassword(password);

      if (existing.length) {
        const [updated] = await db
          .update(users)
          .set({ role: 'admin', passwordHash })
          .where(eq(users.id, existing[0].id))
          .returning();
        adminUser = updated;
      } else {
        const uid = `admin_${crypto.randomBytes(10).toString('hex')}`;
        const baseUsername = cleanEmail.split('@')[0].replace(/[^a-z0-9_]/g, '').slice(0, 14) || 'admin';
        const [created] = await db
          .insert(users)
          .values({
            uid,
            username: `${baseUsername}_adm`,
            displayName: (displayName || 'MTP Administrator').trim().slice(0, 60),
            email: cleanEmail,
            passwordHash,
            role: 'admin',
            xp: 3000,
            level: 13,
            avatarColor: '#F97316',
          })
          .returning();
        adminUser = created;
      }

      await db
        .insert(systemConfig)
        .values({ key: 'admin_bootstrap_claimed', value: 'true' })
        .onConflictDoUpdate({
          target: systemConfig.key,
          set: { value: 'true', updatedAt: new Date() },
        });

      await db.insert(auditLogs).values({
        actorId: adminUser.id,
        actorName: adminUser.displayName,
        action: 'ADMIN_BOOTSTRAP_CLAIMED',
        entityType: 'system_config',
        entityId: 'admin_bootstrap_claimed',
        details: `First-run administrator setup completed for ${adminUser.email}. Initial setup is now locked.`,
      });

      const token = signSessionToken({ uid: adminUser.uid, email: adminUser.email });
      res.status(201).json({
        token,
        user: serializeUser(adminUser),
      });
    } catch (err) {
      console.error('Admin bootstrap error:', err);
      res.status(500).json({ error: 'Administrator setup failed.' });
    }
  });

  // ==================== GAMES CATALOGUE & DETAILS ====================
  app.get('/api/games', async (_req, res) => {
    try {
      await ensureNativeHeroTrailers();
      const rows = await db.select().from(games).orderBy(desc(games.downloadCount));
      const serialized = rows.map(serializeGame);
      res.json({ games: serialized, total: serialized.length });
    } catch (err) {
      console.error('Fetch games error:', err);
      res.status(500).json({ error: 'Failed to load game catalogue.' });
    }
  });

  app.get('/api/games/:slug', async (req, res) => {
    try {
      const slug = String(req.params.slug || '').trim();
      const rows = await db.select().from(games).where(eq(games.slug, slug)).limit(1);
      if (!rows.length) {
        res.status(404).json({ error: 'Game not found.' });
        return;
      }
      const enrichedRow = await enrichGameRowIfNeeded(rows[0]);
      const game = serializeGame(enrichedRow);
      const gameReviews = await db
        .select()
        .from(reviews)
        .where(eq(reviews.gameId, game.id))
        .orderBy(desc(reviews.createdAt))
        .limit(40);
      const allGames = (await db.select().from(games)).map(serializeGame);
      const related = computeRecommendedGames(game, allGames, 4);

      res.json({
        game,
        reviews: gameReviews.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        related,
      });
    } catch (err) {
      console.error('Game detail error:', err);
      res.status(500).json({ error: 'Failed to load game details.' });
    }
  });

  const officialPriceCache = new Map<string, { expiresAt: number; payload: OfficialPricesResponse }>();
  const MTP_EXCLUSIVE_SLUGS = new Set([
    'splicedex-3d-chimera-arena',
    'sakura-clash-heartbeat-academy',
  ]);

  async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5000): Promise<T | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'MTPGamesPlatform/1.0',
          Accept: 'application/json',
        },
      });
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchSteamLivePriceByAppId(
    appId: string,
    cc: string,
    currency: string,
  ): Promise<LiveSteamPriceInfo | null> {
    if (!/^\d{1,12}$/.test(appId)) return null;
    const url = `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=${cc}&filters=price_overview,basic`;
    const raw = await fetchJsonWithTimeout<
      Record<
        string,
        {
          success?: boolean;
          data?: {
            name?: string;
            is_free?: boolean;
            price_overview?: SteamPriceOverviewInput;
          };
        }
      >
    >(url, 5000);
    const entry = raw?.[appId];
    if (!entry?.success || !entry.data) return null;
    return formatLiveSteamPrice(
      appId,
      entry.data.name || '',
      Boolean(entry.data.is_free),
      entry.data.price_overview,
      currency,
    );
  }

  async function fetchPlayStationLivePrice(
    title: string,
    region: StoreRegionConfig,
    currency: string,
  ): Promise<LiveStorePriceInfo | null> {
    const query = sanitizeStoreSearchQuery(title);
    const url = `https://store.playstation.com/store/api/chihiro/00_09_000/tumbler/${region.psCountry}/${region.psLang}/19/${encodeURIComponent(query)}?suggested_size=12&mode=game`;
    const data = await fetchJsonWithTimeout<{ links?: PlayStationChihiroItem[] }>(url, 5000);
    if (!data?.links?.length) return null;
    return pickBestPlayStationMatch(
      data.links,
      title,
      region.psLocale,
      currency,
      region.intlLocale,
    );
  }

  async function fetchXboxLivePrice(
    title: string,
    region: StoreRegionConfig,
    currency: string,
  ): Promise<LiveStorePriceInfo | null> {
    const query = sanitizeStoreSearchQuery(title);
    const suggestUrl = `https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/autosuggest?market=${region.xboxMarket}&languages=${region.xboxLang}&query=${encodeURIComponent(query)}&productFamilyNames=Games`;
    const suggestData = await fetchJsonWithTimeout<{
      Results?: Array<{ Products?: XboxAutosuggestProduct[] }>;
    }>(suggestUrl, 5000);
    const flatProducts = (suggestData?.Results || []).flatMap((r) => r.Products || []);
    const candidateIds = pickXboxCandidateIds(flatProducts, title, 6);
    if (!candidateIds.length) return null;

    const lookupUrl = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${candidateIds.join(',')}&market=${region.xboxMarket}&languages=${region.xboxLang}`;
    const lookupData = await fetchJsonWithTimeout<{ Products?: XboxCatalogProduct[] }>(lookupUrl, 5000);
    if (!lookupData?.Products?.length) return null;
    return pickBestXboxPrice(
      lookupData.Products,
      title,
      region.xboxMarket,
      currency,
      region.intlLocale,
    );
  }

  async function fetchNintendoLivePrice(title: string): Promise<LiveStorePriceInfo | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const query = sanitizeStoreSearchQuery(title);
      const params = `query=${encodeURIComponent(query)}&hitsPerPage=6&attributesToRetrieve=${encodeURIComponent(JSON.stringify(['title', 'url', 'price', 'priceRange', 'objectID']))}`;
      const response = await fetch(
        'https://u3b6gr4ua3-dsn.algolia.net/1/indexes/store_all_products_en_us/query',
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'User-Agent': 'MTPGamesPlatform/1.0',
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Algolia-API-Key': 'a29c6927638bfd8cee23993e51e721c9',
            'X-Algolia-Application-Id': 'U3B6GR4UA3',
          },
          body: JSON.stringify({ params }),
        },
      );
      if (!response.ok) return null;
      const data = (await response.json()) as { hits?: NintendoAlgoliaHit[] };
      if (!data?.hits?.length) return null;
      return pickBestNintendoMatch(data.hits, title);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchSteamLivePriceForGame(
    game: ReturnType<typeof serializeGame>,
    cc: string,
    currency: string,
  ): Promise<LiveSteamPriceInfo | null> {
    let liveSteam: LiveSteamPriceInfo | null = null;
    const storedSteamLink = (game.storeLinks || []).find((l) => l.platform === 'steam')?.url;
    const directAppId =
      extractSteamAppIdFromUrl(storedSteamLink) || extractSteamAppIdFromUrl(game.officialStoreUrl);

    if (directAppId) {
      liveSteam = await fetchSteamLivePriceByAppId(directAppId, cc, currency);
    }

    // If missing or delisted (e.g. GTA V Legacy -> Enhanced), search official Steam Store by title
    if (!liveSteam && !MTP_EXCLUSIVE_SLUGS.has(game.slug) && !game.isOpenSource) {
      const searchUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(sanitizeStoreSearchQuery(game.title))}&l=english&cc=${cc}`;
      const searchData = await fetchJsonWithTimeout<{ items?: SteamSearchCandidate[] }>(searchUrl, 5000);
      const match = pickBestSteamSearchMatch(searchData?.items || [], game.title);
      if (match && match.appId !== directAppId) {
        liveSteam = await fetchSteamLivePriceByAppId(match.appId, cc, currency);
      }
    }
    return liveSteam;
  }

  app.get('/api/games/:id/official-prices', async (req, res) => {
    try {
      const gameId = Number(req.params.id);
      if (!Number.isInteger(gameId) || gameId <= 0) {
        res.status(400).json({ error: 'Invalid game id.' });
        return;
      }
      const currency = sanitizeCurrencyParam(req.query.currency);
      const regionConfig = CURRENCY_TO_STORE_REGION[currency];
      const forceRefresh = req.query.refresh === '1';
      const cacheKey = `${gameId}:${currency}`;
      const cached = officialPriceCache.get(cacheKey);
      if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }

      const rows = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
      if (!rows.length) {
        res.status(404).json({ error: 'Game not found.' });
        return;
      }
      const game = serializeGame(rows[0]);
      const allowExternalLookup = !MTP_EXCLUSIVE_SLUGS.has(game.slug) && !game.isOpenSource;
      const lowerPlatforms = (game.platforms || []).map((p) => p.toLowerCase());
      const storeLinkSet = new Set((game.storeLinks || []).map((l) => l.platform));
      const hasPlayStation =
        allowExternalLookup &&
        (storeLinkSet.has('playstation') ||
          lowerPlatforms.some((p) => p.includes('playstation') || p.includes('ps4') || p.includes('ps5')));
      const hasXbox =
        allowExternalLookup &&
        (storeLinkSet.has('xbox') || lowerPlatforms.some((p) => p.includes('xbox')));
      const hasNintendo =
        allowExternalLookup &&
        (storeLinkSet.has('nintendo') ||
          lowerPlatforms.some((p) => p.includes('nintendo') || p.includes('switch')));

      const [liveSteam, livePlayStation, liveXbox, liveNintendo] = await Promise.all([
        fetchSteamLivePriceForGame(game, regionConfig.cc, currency),
        hasPlayStation ? fetchPlayStationLivePrice(game.title, regionConfig, currency) : Promise.resolve(null),
        hasXbox ? fetchXboxLivePrice(game.title, regionConfig, currency) : Promise.resolve(null),
        hasNintendo ? fetchNintendoLivePrice(game.title) : Promise.resolve(null),
      ]);

      const payload: OfficialPricesResponse = {
        gameId: game.id,
        currency,
        regionCode: regionConfig.cc.toUpperCase(),
        regionName: regionConfig.region,
        fetchedAt: new Date().toISOString(),
        steam: liveSteam,
        playstation: livePlayStation,
        xbox: liveXbox,
        nintendo: liveNintendo,
        stores: buildOfficialStoreRows(
          game,
          liveSteam,
          {
            playstation: livePlayStation,
            xbox: liveXbox,
            nintendo: liveNintendo,
          },
          currency,
        ),
      };

      officialPriceCache.set(cacheKey, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        payload,
      });
      res.json(payload);
    } catch (err) {
      console.error('Official prices lookup error:', err);
      res.status(500).json({ error: 'Failed to load official store pricing.' });
    }
  });

  app.post('/api/games/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
    try {
      const gameId = Number(req.params.id);
      const { rating, title, body, recommended } = req.body as {
        rating?: number;
        title?: string;
        body?: string;
        recommended?: boolean;
      };
      const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
      const cleanTitle = String(title || '').trim();
      const cleanBody = String(body || '').trim();
      if (!gameId || cleanTitle.length < 3 || cleanBody.length < 10) {
        res.status(400).json({ error: 'Please include a review headline (3+ chars) and body (10+ chars).' });
        return;
      }

      const [created] = await db
        .insert(reviews)
        .values({
          userId: req.authUser!.id,
          gameId,
          authorName: req.authUser!.displayName,
          rating: cleanRating,
          title: cleanTitle.slice(0, 140),
          body: cleanBody.slice(0, 1200),
          recommended: recommended !== false,
        })
        .returning();

      await db
        .update(games)
        .set({ reviewCount: sql`${games.reviewCount} + 1` })
        .where(eq(games.id, gameId));

      await awardAchievement(req.authUser!.id, 'CRITIC_VOICE');

      res.status(201).json({
        review: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (err) {
      console.error('Create review error:', err);
      res.status(500).json({ error: 'Failed to publish review.' });
    }
  });

  // ==================== LIBRARY & WISHLIST ====================
  app.get('/api/library', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.authUser!.id;
      const libRows = await db
        .select({
          entry: userLibrary,
          game: games,
        })
        .from(userLibrary)
        .innerJoin(games, eq(userLibrary.gameId, games.id))
        .where(eq(userLibrary.userId, uid))
        .orderBy(desc(userLibrary.addedAt));

      const wishRows = await db.select().from(wishlist).where(eq(wishlist.userId, uid));
      const allAch = await db.select().from(achievements);
      const unlockedRows = await db
        .select()
        .from(userAchievements)
        .where(eq(userAchievements.userId, uid));
      const unlockedMap = new Map(unlockedRows.map((u) => [u.achievementId, u.unlockedAt.toISOString()]));

      res.json({
        library: libRows.map(({ entry, game }) => ({
          ...entry,
          addedAt: entry.addedAt.toISOString(),
          lastPlayedAt: entry.lastPlayedAt ? entry.lastPlayedAt.toISOString() : null,
          game: serializeGame(game),
        })),
        wishlistIds: wishRows.map((w) => w.gameId),
        achievements: allAch.map((a) => ({
          ...a,
          unlocked: unlockedMap.has(a.id),
          unlockedAt: unlockedMap.get(a.id) ?? null,
        })),
      });
    } catch (err) {
      console.error('Library fetch error:', err);
      res.status(500).json({ error: 'Failed to load library.' });
    }
  });

  app.post('/api/library/:gameId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const gameId = Number(req.params.gameId);
      if (!gameId) {
        res.status(400).json({ error: 'Invalid game ID.' });
        return;
      }
      await db
        .insert(userLibrary)
        .values({
          userId: req.authUser!.id,
          gameId,
          status: 'owned',
        })
        .onConflictDoNothing();

      await awardAchievement(req.authUser!.id, 'FIRST_LIBRARY');
      res.status(201).json({ ok: true });
    } catch (err) {
      console.error('Add library error:', err);
      res.status(500).json({ error: 'Failed to add game to library.' });
    }
  });

  app.patch('/api/library/:gameId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const gameId = Number(req.params.gameId);
      const { status, installPath, isFavorite, addPlaytimeMinutes } = req.body as {
        status?: 'owned' | 'installing' | 'installed' | 'uninstalled';
        installPath?: string;
        isFavorite?: boolean;
        addPlaytimeMinutes?: number;
      };

      const existing = await db
        .select()
        .from(userLibrary)
        .where(and(eq(userLibrary.userId, req.authUser!.id), eq(userLibrary.gameId, gameId)))
        .limit(1);

      if (!existing.length) {
        const gRow = status === 'installed'
          ? await db.select().from(games).where(eq(games.id, gameId)).limit(1)
          : [];
        await db.insert(userLibrary).values({
          userId: req.authUser!.id,
          gameId,
          status: status || 'owned',
          installPath: typeof installPath === 'string' ? installPath.slice(0, 260) : null,
          installedVersion: status === 'installed' ? gRow[0]?.version || '1.0.0' : null,
          isFavorite: Boolean(isFavorite),
        });
        await awardAchievement(req.authUser!.id, 'FIRST_LIBRARY');
        if (status === 'installed') {
          await db
            .update(games)
            .set({ downloadCount: sql`${games.downloadCount} + 1` })
            .where(eq(games.id, gameId));
          await awardAchievement(req.authUser!.id, 'OSS_INSTALL');
        }
      } else {
        const updates: Partial<typeof userLibrary.$inferInsert> = {};
        if (status) updates.status = status;
        if (typeof installPath === 'string') updates.installPath = installPath.slice(0, 260);
        if (typeof isFavorite === 'boolean') updates.isFavorite = isFavorite;
        if (typeof addPlaytimeMinutes === 'number' && addPlaytimeMinutes > 0) {
          updates.playtimeMinutes = existing[0].playtimeMinutes + Math.round(addPlaytimeMinutes);
          updates.lastPlayedAt = new Date();
        }
        if (status === 'installed') {
          const gRow = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
          updates.installedVersion = gRow[0]?.version || '1.0.0';
          await db
            .update(games)
            .set({ downloadCount: sql`${games.downloadCount} + 1` })
            .where(eq(games.id, gameId));
          await awardAchievement(req.authUser!.id, 'OSS_INSTALL');
        }
        await db
          .update(userLibrary)
          .set(updates)
          .where(eq(userLibrary.id, existing[0].id));
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Update library error:', err);
      res.status(500).json({ error: 'Failed to update library state.' });
    }
  });

  app.delete('/api/library/:gameId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const gameId = Number(req.params.gameId);
      await db
        .delete(userLibrary)
        .where(and(eq(userLibrary.userId, req.authUser!.id), eq(userLibrary.gameId, gameId)));
      res.json({ ok: true });
    } catch (err) {
      console.error('Remove library error:', err);
      res.status(500).json({ error: 'Failed to remove game from library.' });
    }
  });

  app.post('/api/wishlist/:gameId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const gameId = Number(req.params.gameId);
      const uid = req.authUser!.id;
      const existing = await db
        .select()
        .from(wishlist)
        .where(and(eq(wishlist.userId, uid), eq(wishlist.gameId, gameId)))
        .limit(1);

      let wishlisted = false;
      if (existing.length) {
        await db.delete(wishlist).where(eq(wishlist.id, existing[0].id));
      } else {
        await db.insert(wishlist).values({ userId: uid, gameId });
        wishlisted = true;
        const [{ value: wCount }] = await db
          .select({ value: count() })
          .from(wishlist)
          .where(eq(wishlist.userId, uid));
        if (wCount >= 3) {
          await awardAchievement(uid, 'WISHLIST_SCOUT');
        }
      }
      res.json({ wishlisted });
    } catch (err) {
      console.error('Wishlist toggle error:', err);
      res.status(500).json({ error: 'Failed to update wishlist.' });
    }
  });

  // ==================== SOCIAL, CHAT & WEBRTC COMMS ====================
  app.get('/api/social/overview', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const allUsers = await db.select().from(users).orderBy(desc(users.xp)).limit(40);
      const rooms = await db
        .select()
        .from(chatRooms)
        .where(eq(chatRooms.isGroup, true))
        .orderBy(chatRooms.id);
      const calls = await db.select().from(callHistory).orderBy(desc(callHistory.startedAt)).limit(25);

      let myFriendMap = new Map<number, string>();
      if (req.authUser) {
        const myRelations = await db
          .select()
          .from(friendships)
          .where(eq(friendships.userId, req.authUser.id));
        myFriendMap = new Map(myRelations.map((r) => [r.friendId, r.status]));
      }

      const roster = allUsers
        .filter((u) => !req.authUser || u.id !== req.authUser.id)
        .map((u) => ({
          id: u.id,
          userId: u.id,
          username: u.username,
          displayName: u.displayName,
          avatarColor: u.avatarColor,
          avatarUrl: isSafeProfileImageUrl(u.avatarUrl) ? u.avatarUrl : '',
          status: u.status,
          currentGame: u.currentGame,
          level: u.level,
          friendshipStatus: (myFriendMap.get(u.id) || (req.authUser ? 'none' : 'accepted')) as
            | 'pending'
            | 'accepted'
            | 'blocked'
            | 'none',
        }));

      res.json({
        friends: roster,
        rooms: rooms.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        callHistory: calls.map((c) => ({
          ...c,
          participants: parseJsonSafe<string[]>(c.participants, []),
          startedAt: c.startedAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Social overview error:', err);
      res.status(500).json({ error: 'Failed to load social hub.' });
    }
  });

  app.post('/api/social/friends/:targetId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.targetId);
      const { action } = req.body as { action?: 'add' | 'remove' | 'block' };
      if (!targetId || targetId === req.authUser!.id) {
        res.status(400).json({ error: 'Invalid friend target.' });
        return;
      }

      if (action === 'remove') {
        await db
          .delete(friendships)
          .where(and(eq(friendships.userId, req.authUser!.id), eq(friendships.friendId, targetId)));
      } else {
        const status = action === 'block' ? 'blocked' : 'accepted';
        await db
          .insert(friendships)
          .values({ userId: req.authUser!.id, friendId: targetId, status })
          .onConflictDoUpdate({
            target: [friendships.userId, friendships.friendId],
            set: { status },
          });
        if (status === 'accepted') {
          await awardAchievement(req.authUser!.id, 'FRIEND_CIRCLE');
        }
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Friend update error:', err);
      res.status(500).json({ error: 'Failed to update friend connection.' });
    }
  });

  app.post('/api/chat/dm', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const friendUserId = Number(req.body?.friendUserId);
      if (!friendUserId || friendUserId <= 0) {
        res.status(400).json({ error: 'Valid friendUserId is required.' });
        return;
      }
      const friendRows = await db
        .select()
        .from(users)
        .where(eq(users.id, friendUserId))
        .limit(1);
      if (!friendRows.length) {
        res.status(404).json({ error: 'Friend user not found.' });
        return;
      }
      const friend = friendRows[0];
      const dmSlug = buildFriendDmSlug(req.authUser?.id ?? null, friend.id);

      let roomRows = await db
        .select()
        .from(chatRooms)
        .where(eq(chatRooms.slug, dmSlug))
        .limit(1);

      if (!roomRows.length) {
        const [created] = await db
          .insert(chatRooms)
          .values({
            slug: dmSlug,
            name: friend.displayName,
            isGroup: false,
            createdById: req.authUser?.id ?? null,
          })
          .onConflictDoNothing()
          .returning();
        if (created) {
          roomRows = [created];
        } else {
          roomRows = await db.select().from(chatRooms).where(eq(chatRooms.slug, dmSlug)).limit(1);
        }
      }

      const room = roomRows[0];
      const rows = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.roomId, room.id))
        .orderBy(chatMessages.createdAt)
        .limit(120);

      res.json({
        room: { ...room, createdAt: room.createdAt.toISOString() },
        messages: rows.map((m) => ({
          ...m,
          reactions: parseReactionsMap(m.reactions),
          createdAt: m.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Open friend DM error:', err);
      res.status(500).json({ error: 'Failed to open direct message.' });
    }
  });

  app.post(
    '/api/chat/upload',
    optionalAuth,
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'],
      limit: '60mb',
    }),
    async (req: AuthRequest, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Upload body is empty or unsupported media type.' });
          return;
        }
        const rawHeaderName = String(req.header('x-filename') || '');
        let decodedName = '';
        try {
          decodedName = path.basename(decodeURIComponent(rawHeaderName));
        } catch {
          decodedName = path.basename(rawHeaderName);
        }

        const detected = detectUploadedMediaType(req.body, decodedName);
        if (!detected) {
          res.status(400).json({
            error: 'Unsupported file signature. Allowed: PNG, JPEG, WebP, GIF images and MP4, WebM videos.',
          });
          return;
        }
        if (req.body.length > detected.maxBytes) {
          res.status(413).json({
            error: `File exceeds ${Math.round(detected.maxBytes / (1024 * 1024))} MB limit for ${detected.kind} uploads.`,
          });
          return;
        }

        const safeFileName = `chat-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, safeFileName);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }

        await fs.promises.writeFile(targetPath, req.body);

        res.status(201).json({
          url: `/uploads/${safeFileName}`,
          kind: detected.kind,
          mimeType: detected.mimeType,
          sizeBytes: req.body.length,
        });
      } catch (err) {
        console.error('Chat media upload error:', err);
        res.status(500).json({ error: 'Failed to store chat media attachment.' });
      }
    },
  );

  app.get('/api/chat/rooms/:roomId/messages', async (req, res) => {
    try {
      const roomId = Number(req.params.roomId);
      const rows = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.roomId, roomId))
        .orderBy(chatMessages.createdAt)
        .limit(120);
      res.json({
        messages: rows.map((m) => ({
          ...m,
          reactions: parseReactionsMap(m.reactions),
          createdAt: m.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Chat messages error:', err);
      res.status(500).json({ error: 'Failed to load messages.' });
    }
  });

  app.post('/api/chat/rooms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (name.length < 3) {
        res.status(400).json({ error: 'Group room name must be at least 3 characters.' });
        return;
      }
      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${Date.now().toString(36).slice(-4)}`;
      const [created] = await db
        .insert(chatRooms)
        .values({ slug, name: name.slice(0, 64), isGroup: true, createdById: req.authUser!.id })
        .returning();
      res.status(201).json({ room: { ...created, createdAt: created.createdAt.toISOString() } });
    } catch (err) {
      console.error('Create room error:', err);
      res.status(500).json({ error: 'Failed to create group room.' });
    }
  });

  app.post('/api/chat/messages/:id/report', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.update(chatMessages).set({ reported: true }).where(eq(chatMessages.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Report message error:', err);
      res.status(500).json({ error: 'Failed to report message.' });
    }
  });

  app.get('/api/comms/ice-servers', optionalAuth, (req: AuthRequest, res) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];

    const turnUrl = process.env['TURN_SERVER_URL']?.trim();
    const turnSecret = process.env['TURN_SHARED_SECRET']?.trim();
    const turnUsername = process.env['TURN_USERNAME']?.trim();
    const turnCredential = process.env['TURN_CREDENTIAL']?.trim();

    if (turnUrl && turnSecret) {
      const expiry = Math.floor(Date.now() / 1000) + 12 * 3600;
      const username = `${expiry}:${req.authUser?.username || 'guest'}`;
      const credential = crypto.createHmac('sha1', turnSecret).update(username).digest('base64');
      iceServers.push({ urls: turnUrl, username, credential });
    } else if (turnUrl && turnUsername && turnCredential) {
      iceServers.push({ urls: turnUrl, username: turnUsername, credential: turnCredential });
    }

    res.json({
      iceServers,
      turnConfigured: Boolean(turnUrl && (turnSecret || (turnUsername && turnCredential))),
      privacyNotice: 'Peer media streams are encrypted via DTLS-SRTP and never recorded or stored.',
    });
  });

  app.post('/api/comms/call-history', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const { roomCode, callType, participants, durationSeconds, status } = req.body as {
        roomCode?: string;
        callType?: string;
        participants?: string[];
        durationSeconds?: number;
        status?: string;
      };
      const [saved] = await db
        .insert(callHistory)
        .values({
          roomCode: String(roomCode || 'MTP-ROOM').slice(0, 32),
          callType: String(callType || 'video').slice(0, 24),
          hostUserId: req.authUser?.id ?? null,
          hostName: req.authUser?.displayName || 'MTP Player',
          participants: JSON.stringify(Array.isArray(participants) ? participants.slice(0, 12) : ['Local Player']),
          status: String(status || 'completed').slice(0, 24),
          durationSeconds: Math.max(0, Math.round(Number(durationSeconds) || 0)),
          endedAt: new Date(),
        })
        .returning();

      if (req.authUser) {
        await awardAchievement(req.authUser.id, 'SQUAD_COMMS');
      }

      res.status(201).json({
        record: {
          ...saved,
          participants: parseJsonSafe<string[]>(saved.participants, []),
          startedAt: saved.startedAt.toISOString(),
        },
      });
    } catch (err) {
      console.error('Call history save error:', err);
      res.status(500).json({ error: 'Failed to log call metadata.' });
    }
  });

  // ==================== NEWS, EVENTS & SUPPORT ====================
  app.get('/api/content/hub', async (_req, res) => {
    try {
      const news = await db.select().from(newsArticles).orderBy(desc(newsArticles.publishedAt));
      const events = await db.select().from(gamingEvents).orderBy(gamingEvents.startDate);
      const leaderboard = await db
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          avatarColor: users.avatarColor,
          xp: users.xp,
          level: users.level,
        })
        .from(users)
        .orderBy(desc(users.xp))
        .limit(10);

      res.json({ news, events, leaderboard });
    } catch (err) {
      console.error('Content hub error:', err);
      res.status(500).json({ error: 'Failed to load news and events.' });
    }
  });

  app.get('/api/support/tickets', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const rows = req.authUser
        ? req.authUser.role === 'admin'
          ? await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(50)
          : await db
              .select()
              .from(supportTickets)
              .where(eq(supportTickets.userId, req.authUser.id))
              .orderBy(desc(supportTickets.createdAt))
        : await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(10);

      res.json({
        tickets: rows.map((t) => ({
          ...t,
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Tickets fetch error:', err);
      res.status(500).json({ error: 'Failed to load support tickets.' });
    }
  });

  app.post('/api/support/tickets', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const { userEmail, category, subject, message } = req.body as {
        userEmail?: string;
        category?: string;
        subject?: string;
        message?: string;
      };
      const email = String(req.authUser?.email || userEmail || '').trim();
      const cleanSubject = String(subject || '').trim();
      const cleanMessage = String(message || '').trim();
      if (!email.includes('@') || cleanSubject.length < 4 || cleanMessage.length < 10) {
        res.status(400).json({ error: 'Enter a valid email, subject (4+ chars), and message (10+ chars).' });
        return;
      }

      const [created] = await db
        .insert(supportTickets)
        .values({
          userId: req.authUser?.id ?? null,
          userEmail: email,
          category: String(category || 'General Support').slice(0, 64),
          subject: cleanSubject.slice(0, 160),
          message: cleanMessage.slice(0, 2000),
          status: 'open',
        })
        .returning();

      res.status(201).json({
        ticket: { ...created, createdAt: created.createdAt.toISOString() },
      });
    } catch (err) {
      console.error('Ticket submit error:', err);
      res.status(500).json({ error: 'Failed to create support ticket.' });
    }
  });

  // ==================== ADMIN CONSOLE ====================
  app.get('/api/admin/analytics', requireAdmin, async (_req, res) => {
    try {
      const allGames = await db.select().from(games);
      const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
      const allLibrary = await db.select().from(userLibrary);
      const allCalls = await db.select().from(callHistory).orderBy(desc(callHistory.startedAt));
      const allTickets = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
      const recentAudit = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30);
      const reportedMsgs = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.reported, true))
        .orderBy(desc(chatMessages.createdAt))
        .limit(20);
      const recentNews = await db
        .select()
        .from(newsArticles)
        .orderBy(desc(newsArticles.publishedAt))
        .limit(20);

      const genreMap: Record<string, number> = {};
      let freeGames = 0;
      let paidGames = 0;
      let openSourceGames = 0;
      let totalDownloads = 0;

      for (const g of allGames) {
        genreMap[g.genre] = (genreMap[g.genre] || 0) + 1;
        if (g.isFree) freeGames++;
        else paidGames++;
        if (g.isOpenSource) openSourceGames++;
        totalDownloads += g.downloadCount;
      }

      const installedCount = allLibrary.filter((l) => l.status === 'installed').length;
      const callTypeBreakdown: Record<string, number> = {
        voice: 0,
        video: 0,
        'group-voice': 0,
        'group-video': 0,
      };
      let totalCallSeconds = 0;
      for (const c of allCalls) {
        callTypeBreakdown[c.callType] = (callTypeBreakdown[c.callType] || 0) + 1;
        totalCallSeconds += c.durationSeconds;
      }

      res.json({
        kpis: {
          totalUsers: allUsers.length,
          activeUsers: allUsers.filter((u) => u.status === 'online' || u.status === 'in-game').length,
          totalGames: allGames.length,
          freeGames,
          paidGames,
          openSourceGames,
          totalDownloads,
          installedGames: installedCount,
          totalCalls: allCalls.length,
          totalCallMinutes: Math.round(totalCallSeconds / 60),
          openTickets: allTickets.filter((t) => t.status !== 'resolved').length,
          realtime: realtime.getActiveStats(),
        },
        genreDistribution: genreMap,
        callTypeBreakdown,
        popularGames: [...allGames]
          .sort((a, b) => b.downloadCount - a.downloadCount)
          .slice(0, 8)
          .map((g) => ({ title: g.title, downloads: g.downloadCount, genre: g.genre })),
        users: allUsers.map((u) => ({
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          email: u.email,
          role: u.role,
          level: u.level,
          xp: u.xp,
          status: u.status,
          createdAt: u.createdAt.toISOString(),
        })),
        tickets: allTickets.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
        reportedMessages: reportedMsgs.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
        newsArticles: recentNews.map((n) => ({
          id: n.id,
          title: n.title,
          category: n.category,
          summary: n.summary,
          author: n.author,
          publishedAt: n.publishedAt,
        })),
        auditLogs: recentAudit.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
      });
    } catch (err) {
      console.error('Admin analytics error:', err);
      res.status(500).json({ error: 'Failed to load admin analytics.' });
    }
  });

  app.post(
    '/api/admin/upload',
    requireAdmin,
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm'],
      limit: '60mb',
    }),
    async (req: AuthRequest, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Upload body is empty or unsupported media type.' });
          return;
        }
        const rawHeaderName = String(req.header('x-filename') || '');
        let decodedName = '';
        try {
          decodedName = path.basename(decodeURIComponent(rawHeaderName));
        } catch {
          decodedName = path.basename(rawHeaderName);
        }

        const detected = detectUploadedMediaType(req.body, decodedName);
        if (!detected) {
          res.status(400).json({
            error: 'Unsupported or invalid file signature. Allowed: PNG, JPEG, WebP images and MP4, WebM videos.',
          });
          return;
        }
        if (req.body.length > detected.maxBytes) {
          res.status(413).json({
            error: `File exceeds ${Math.round(detected.maxBytes / (1024 * 1024))} MB limit for ${detected.kind} uploads.`,
          });
          return;
        }

        const safeFileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, safeFileName);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }

        await fs.promises.writeFile(targetPath, req.body);

        await db.insert(auditLogs).values({
          actorId: req.authUser!.id,
          actorName: req.authUser!.displayName,
          action: 'MEDIA_UPLOADED',
          entityType: 'uploads',
          entityId: safeFileName,
          details: `Uploaded ${detected.kind} (${detected.mimeType}, ${Math.round(req.body.length / 1024)} KB) -> /uploads/${safeFileName}`,
        });

        res.status(201).json({
          url: `/uploads/${safeFileName}`,
          kind: detected.kind,
          mimeType: detected.mimeType,
          sizeBytes: req.body.length,
        });
      } catch (err) {
        console.error('Admin media upload error:', err);
        res.status(500).json({ error: 'Failed to store uploaded media asset.' });
      }
    },
  );

  app.post(
    '/api/admin/upload-browser-game',
    requireAdmin,
    express.raw({
      type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      limit: '100mb',
    }),
    async (req: AuthRequest, res) => {
      let bundleDir: string | null = null;
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'ZIP file body is empty or invalid.' });
          return;
        }
        if (req.body.length > MAX_BROWSER_GAME_ZIP_BYTES) {
          res.status(413).json({
            error: `ZIP bundle exceeds ${Math.round(MAX_BROWSER_GAME_ZIP_BYTES / (1024 * 1024))} MB limit.`,
          });
          return;
        }
        if (!detectZipMagicBytes(req.body)) {
          res.status(400).json({
            error: 'Invalid archive signature. Upload a valid .zip browser game build.',
          });
          return;
        }

        const zip = new AdmZip(req.body);
        const entries = zip.getEntries();

        // Reject symlinks before planning extraction
        for (const entry of entries) {
          const unixMode = (entry.header.attr >>> 16) & 0o170000;
          if (unixMode === 0o120000) {
            res.status(400).json({ error: 'Symbolic links are not permitted in browser game bundles.' });
            return;
          }
        }

        const prepared = prepareBrowserGameZipEntries(entries.map((e) => e.entryName));
        if (!prepared.ok) {
          res.status(400).json({ error: prepared.error });
          return;
        }

        const entryMap = new Map<string, AdmZip.IZipEntry>();
        for (const entry of entries) {
          entryMap.set(entry.entryName, entry);
        }

        const rawHeaderName = String(req.header('x-filename') || 'browser-game.zip');
        let decodedBase = 'game';
        try {
          decodedBase = path.basename(decodeURIComponent(rawHeaderName), path.extname(rawHeaderName));
        } catch {
          decodedBase = 'game';
        }
        const safeSlugPrefix =
          decodedBase
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 32) || 'game';

        const bundleId = `${safeSlugPrefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
        bundleDir = path.resolve(BROWSER_GAMES_DIR, bundleId);
        if (!bundleDir.startsWith(BROWSER_GAMES_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid bundle destination.' });
          return;
        }
        await fs.promises.mkdir(bundleDir, { recursive: true });

        let totalExtractedBytes = 0;
        for (const item of prepared.files) {
          const zipEntry = entryMap.get(item.rawName);
          if (!zipEntry || zipEntry.isDirectory) continue;

          const data = zipEntry.getData();
          totalExtractedBytes += data.length;
          if (totalExtractedBytes > MAX_BROWSER_GAME_EXTRACTED_BYTES) {
            await fs.promises.rm(bundleDir, { recursive: true, force: true });
            res.status(413).json({
              error: `Extracted browser game exceeds ${Math.round(MAX_BROWSER_GAME_EXTRACTED_BYTES / (1024 * 1024))} MB limit.`,
            });
            return;
          }

          const destPath = path.resolve(bundleDir, item.relativePath);
          if (!destPath.startsWith(bundleDir + path.sep)) {
            await fs.promises.rm(bundleDir, { recursive: true, force: true });
            res.status(400).json({ error: 'Archive entry escaped bundle directory.' });
            return;
          }

          await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
          await fs.promises.writeFile(destPath, data);
        }

        const entryUrl = `/browser-games/${bundleId}/${prepared.entryFile}`;

        await db.insert(auditLogs).values({
          actorId: req.authUser!.id,
          actorName: req.authUser!.displayName,
          action: 'BROWSER_GAME_UPLOADED',
          entityType: 'browser_games',
          entityId: bundleId,
          details: `Uploaded HTML5 browser game bundle (${prepared.files.length} files, ${Math.round(totalExtractedBytes / 1024)} KB) -> ${entryUrl}`,
        });

        res.status(201).json({
          url: entryUrl,
          entryFile: prepared.entryFile,
          fileCount: prepared.files.length,
          sizeBytes: totalExtractedBytes,
        });
      } catch (err) {
        if (bundleDir) {
          await fs.promises.rm(bundleDir, { recursive: true, force: true }).catch(() => {});
        }
        console.error('Admin browser game ZIP upload error:', err);
        res.status(500).json({ error: 'Failed to unpack uploaded browser game ZIP.' });
      }
    },
  );

  app.post(
    '/api/admin/upload-game-file',
    requireAdmin,
    express.raw({ type: '*/*', limit: '100mb' }),
    async (req: AuthRequest, res) => {
      let bundleDir: string | null = null;
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Uploaded game file is empty or invalid.' });
          return;
        }
        if (req.body.length > MAX_BROWSER_GAME_ZIP_BYTES) {
          res.status(413).json({
            error: `Game file exceeds ${Math.round(MAX_BROWSER_GAME_ZIP_BYTES / (1024 * 1024))} MB limit.`,
          });
          return;
        }

        const rawHeaderName = String(req.header('x-filename') || 'game-build.zip');
        let decodedName = 'game-build.zip';
        try {
          decodedName = path.basename(decodeURIComponent(rawHeaderName));
        } catch {
          decodedName = 'game-build.zip';
        }
        const ext = path.extname(decodedName).toLowerCase();
        const baseNoExt = path.basename(decodedName, ext);
        const safeSlugPrefix =
          baseNoExt
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 32) || 'game';

        // 1. Standalone Windows .exe installer / executable
        if (ext === '.exe' || detectExeMagicBytes(req.body)) {
          if (ext !== '.exe' || !detectExeMagicBytes(req.body)) {
            res.status(400).json({
              error: 'Invalid executable signature. Upload a valid Windows .exe binary or .zip archive.',
            });
            return;
          }
          const storedName = `${safeSlugPrefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.exe`;
          const destPath = path.resolve(GAME_PACKAGES_DIR, storedName);
          if (!destPath.startsWith(GAME_PACKAGES_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid package destination.' });
            return;
          }
          const checksum = `sha256:${crypto.createHash('sha256').update(req.body).digest('hex')}`;
          await fs.promises.writeFile(destPath, req.body);
          const downloadUrl = `/api/packages/${storedName}`;

          await db.insert(auditLogs).values({
            actorId: req.authUser!.id,
            actorName: req.authUser!.displayName,
            action: 'GAME_PACKAGE_UPLOADED',
            entityType: 'game_packages',
            entityId: storedName,
            details: `Uploaded Windows .exe build (${Math.round(req.body.length / 1024)} KB, ${checksum.slice(0, 18)}...) -> ${downloadUrl}`,
          });

          res.status(201).json({
            kind: 'desktop-exe',
            downloadUrl,
            fileName: storedName,
            exeName: decodedName,
            checksum,
            fileCount: 1,
            sizeBytes: req.body.length,
          });
          return;
        }

        // 2. .zip archive (auto-detect HTML5 browser bundle vs Windows .exe / desktop archive)
        if (!detectZipMagicBytes(req.body)) {
          res.status(400).json({
            error: 'Unsupported file. Upload a valid .zip build (HTML5 or Windows .exe) or a Windows .exe installer.',
          });
          return;
        }

        const zip = new AdmZip(req.body);
        const entries = zip.getEntries();

        for (const entry of entries) {
          const unixMode = (entry.header.attr >>> 16) & 0o170000;
          if (unixMode === 0o120000) {
            res.status(400).json({ error: 'Symbolic links are not permitted in game archives.' });
            return;
          }
        }

        const detected = inspectGameZipKind(entries.map((e) => e.entryName));
        if (!detected.ok) {
          res.status(400).json({ error: detected.error });
          return;
        }

        if (detected.kind === 'browser-html5') {
          const prepared = prepareBrowserGameZipEntries(entries.map((e) => e.entryName));
          if (!prepared.ok) {
            res.status(400).json({ error: prepared.error });
            return;
          }

          const entryMap = new Map<string, AdmZip.IZipEntry>();
          for (const entry of entries) entryMap.set(entry.entryName, entry);

          const bundleId = `${safeSlugPrefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
          bundleDir = path.resolve(BROWSER_GAMES_DIR, bundleId);
          if (!bundleDir.startsWith(BROWSER_GAMES_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid bundle destination.' });
            return;
          }
          await fs.promises.mkdir(bundleDir, { recursive: true });

          let totalExtractedBytes = 0;
          for (const item of prepared.files) {
            const zipEntry = entryMap.get(item.rawName);
            if (!zipEntry || zipEntry.isDirectory) continue;

            const data = zipEntry.getData();
            totalExtractedBytes += data.length;
            if (totalExtractedBytes > MAX_BROWSER_GAME_EXTRACTED_BYTES) {
              await fs.promises.rm(bundleDir, { recursive: true, force: true });
              res.status(413).json({
                error: `Extracted browser game exceeds ${Math.round(MAX_BROWSER_GAME_EXTRACTED_BYTES / (1024 * 1024))} MB limit.`,
              });
              return;
            }

            const destPath = path.resolve(bundleDir, item.relativePath);
            if (!destPath.startsWith(bundleDir + path.sep)) {
              await fs.promises.rm(bundleDir, { recursive: true, force: true });
              res.status(400).json({ error: 'Archive entry escaped bundle directory.' });
              return;
            }

            await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
            await fs.promises.writeFile(destPath, data);
          }

          const entryUrl = `/browser-games/${bundleId}/${prepared.entryFile}`;
          await db.insert(auditLogs).values({
            actorId: req.authUser!.id,
            actorName: req.authUser!.displayName,
            action: 'BROWSER_GAME_UPLOADED',
            entityType: 'browser_games',
            entityId: bundleId,
            details: `Uploaded HTML5 browser game bundle (${prepared.files.length} files, ${Math.round(totalExtractedBytes / 1024)} KB) -> ${entryUrl}`,
          });

          res.status(201).json({
            kind: 'browser-html5',
            url: entryUrl,
            browserUrl: entryUrl,
            entryFile: prepared.entryFile,
            fileCount: prepared.files.length,
            sizeBytes: totalExtractedBytes,
          });
          return;
        }

        // Desktop .zip (contains .exe / Windows binaries or downloadable build archive): store intact, never extract to web root
        const storedName = `${safeSlugPrefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.zip`;
        const destPath = path.resolve(GAME_PACKAGES_DIR, storedName);
        if (!destPath.startsWith(GAME_PACKAGES_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid package destination.' });
          return;
        }
        const checksum = `sha256:${crypto.createHash('sha256').update(req.body).digest('hex')}`;
        await fs.promises.writeFile(destPath, req.body);
        const downloadUrl = `/api/packages/${storedName}`;

        await db.insert(auditLogs).values({
          actorId: req.authUser!.id,
          actorName: req.authUser!.displayName,
          action: 'GAME_PACKAGE_UPLOADED',
          entityType: 'game_packages',
          entityId: storedName,
          details: `Uploaded desktop .zip build (${detected.exeName || `${detected.fileCount} files`}, ${Math.round(req.body.length / 1024)} KB) -> ${downloadUrl}`,
        });

        res.status(201).json({
          kind: detected.kind,
          downloadUrl,
          fileName: storedName,
          exeName: detected.exeName,
          checksum,
          fileCount: detected.fileCount,
          sizeBytes: req.body.length,
        });
      } catch (err) {
        if (bundleDir) {
          await fs.promises.rm(bundleDir, { recursive: true, force: true }).catch(() => {});
        }
        console.error('Admin game file upload error:', err);
        res.status(500).json({ error: 'Failed to process uploaded game file.' });
      }
    },
  );

  app.post('/api/admin/games', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const normalizedIncomingLinks = normalizeStoreConnections(body.storeLinks);
      const effectiveStoreUrl =
        String(body.officialStoreUrl || '').trim() ||
        (normalizedIncomingLinks.length > 0 ? pickPrimaryStoreUrl(normalizedIncomingLinks, '') : '');
      const check = validateGameInput({
        title: String(body.title || ''),
        genre: String(body.genre || ''),
        developer: String(body.developer || ''),
        publisher: String(body.publisher || ''),
        description: String(body.description || ''),
        officialStoreUrl: effectiveStoreUrl,
        browserGameUrl: String(body.browserGameUrl || ''),
        downloadPackageUrl: String(body.downloadPackageUrl || ''),
        priceCents: Number(body.priceCents || 0),
      });
      if (!check.valid) {
        res.status(400).json({ error: check.errors.join(' ') });
        return;
      }

      const normalized = normalizeServerGamePayload({
        ...body,
        officialStoreUrl: effectiveStoreUrl,
        storeLinks: normalizedIncomingLinks,
      });
      if (normalized.isFeatured) {
        const [{ value: featuredCount }] = await db
          .select({ value: count() })
          .from(games)
          .where(eq(games.isFeatured, true));
        if (featuredCount >= FEATURED_HERO_LIMIT) {
          res.status(409).json({
            error: `Featured Spotlight is limited to ${FEATURED_HERO_LIMIT} live games. Remove one first to pin another.`,
          });
          return;
        }
      }
      const slug = `${normalized.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game'}-${Date.now().toString(36).slice(-4)}`;
      const finalChecksum =
        normalized.packageChecksum ||
        (normalized.isOpenSource
          ? `sha256:${crypto.createHash('sha256').update(slug).digest('hex')}`
          : '');

      const [created] = await db
        .insert(games)
        .values({
          slug,
          ...normalized,
          rating: 4.7,
          reviewCount: 1,
          packageChecksum: finalChecksum,
          downloadCount: 1,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'GAME_CREATED',
        entityType: 'games',
        entityId: String(created.id),
        details: `Added "${created.title}" (${created.genre}) with custom media & system specs.`,
      });

      res.status(201).json({ game: serializeGame(created) });
    } catch (err) {
      console.error('Admin create game error:', err);
      res.status(500).json({ error: 'Failed to create game entry.' });
    }
  });

  app.patch('/api/admin/games/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid game ID.' });
        return;
      }
      const existingRows = await db.select().from(games).where(eq(games.id, id)).limit(1);
      if (!existingRows.length) {
        res.status(404).json({ error: 'Game not found.' });
        return;
      }
      const existing = existingRows[0];
      const body = req.body as Record<string, unknown>;

      const existingStoreLinks = normalizeStoreConnections(parseJsonSafe(existing.storeLinks, []));
      const effectiveStoreLinks = Array.isArray(body.storeLinks)
        ? normalizeStoreConnections(body.storeLinks)
        : existingStoreLinks;
      const effectiveStoreUrl =
        String(body.officialStoreUrl ?? existing.officialStoreUrl ?? '').trim() ||
        (effectiveStoreLinks.length > 0 ? pickPrimaryStoreUrl(effectiveStoreLinks, '') : '');

      const check = validateGameInput({
        title: String(body.title ?? existing.title),
        genre: String(body.genre ?? existing.genre),
        developer: String(body.developer ?? existing.developer),
        publisher: String(body.publisher ?? existing.publisher),
        description: String(body.description ?? existing.description),
        officialStoreUrl: effectiveStoreUrl,
        browserGameUrl: String(body.browserGameUrl ?? existing.browserGameUrl),
        downloadPackageUrl: String(body.downloadPackageUrl ?? existing.downloadPackageUrl),
        priceCents: Number(body.priceCents ?? existing.priceCents),
      });
      if (!check.valid) {
        res.status(400).json({ error: check.errors.join(' ') });
        return;
      }

      const normalized = normalizeServerGamePayload(
        {
          ...body,
          title: body.title ?? existing.title,
          genre: body.genre ?? existing.genre,
          developer: body.developer ?? existing.developer,
          publisher: body.publisher ?? existing.publisher,
          description: body.description ?? existing.description,
          officialStoreUrl: effectiveStoreUrl,
          storeLinks: effectiveStoreLinks,
          priceCents: body.priceCents ?? existing.priceCents,
        },
        {
          coverArt: existing.coverArt,
          heroBanner: existing.heroBanner,
          screenshots: parseJsonSafe<string[]>(existing.screenshots, []),
          trailerUrl: existing.trailerUrl,
          browserGameUrl: existing.browserGameUrl,
          downloadPackageUrl: existing.downloadPackageUrl,
          packageChecksum: existing.packageChecksum,
          storeLinks: existingStoreLinks,
          minSpecs: parseJsonSafe<SystemSpecs>(existing.minSpecs, {
            os: 'Windows 10',
            cpu: 'Quad Core',
            ram: '8 GB',
            gpu: 'GTX 1060',
            storage: '10 GB',
          }),
          recSpecs: parseJsonSafe<SystemSpecs>(existing.recSpecs, {
            os: 'Windows 11',
            cpu: '6-Core',
            ram: '16 GB',
            gpu: 'RTX 3060',
            storage: '20 GB SSD',
          }),
        },
      );

      if (normalized.isFeatured && !existing.isFeatured) {
        const [{ value: featuredCount }] = await db
          .select({ value: count() })
          .from(games)
          .where(eq(games.isFeatured, true));
        if (featuredCount >= FEATURED_HERO_LIMIT) {
          res.status(409).json({
            error: `Featured Spotlight is limited to ${FEATURED_HERO_LIMIT} live games. Remove one first to pin another.`,
          });
          return;
        }
      }

      const nextChecksum =
        normalized.packageChecksum ||
        (normalized.isOpenSource
          ? existing.packageChecksum || `sha256:${crypto.createHash('sha256').update(existing.slug).digest('hex')}`
          : '');

      const [updated] = await db
        .update(games)
        .set({
          ...normalized,
          packageChecksum: nextChecksum,
        })
        .where(eq(games.id, id))
        .returning();

      for (const key of officialPriceCache.keys()) {
        if (key.startsWith(`${updated.id}:`)) {
          officialPriceCache.delete(key);
        }
      }

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'GAME_UPDATED',
        entityType: 'games',
        entityId: String(updated.id),
        details: `Updated "${updated.title}" (${updated.genre}) details, media & requirements.`,
      });

      res.json({ game: serializeGame(updated) });
    } catch (err) {
      console.error('Admin update game error:', err);
      res.status(500).json({ error: 'Failed to update game entry.' });
    }
  });

  app.delete('/api/admin/games/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const deleted = await db.delete(games).where(eq(games.id, id)).returning();
      if (!deleted.length) {
        res.status(404).json({ error: 'Game not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'GAME_DELETED',
        entityType: 'games',
        entityId: String(id),
        details: `Removed "${deleted[0].title}" from catalogue.`,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete game error:', err);
      res.status(500).json({ error: 'Failed to delete game.' });
    }
  });

  app.patch('/api/admin/games/:id/featured', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid game ID.' });
        return;
      }
      const isFeatured = Boolean(req.body?.isFeatured);
      const existingRows = await db.select().from(games).where(eq(games.id, id)).limit(1);
      if (!existingRows.length) {
        res.status(404).json({ error: 'Game not found.' });
        return;
      }
      if (isFeatured && !existingRows[0].isFeatured) {
        const [{ value: featuredCount }] = await db
          .select({ value: count() })
          .from(games)
          .where(eq(games.isFeatured, true));
        if (featuredCount >= FEATURED_HERO_LIMIT) {
          res.status(409).json({
            error: `Featured Spotlight is limited to ${FEATURED_HERO_LIMIT} live games. Remove one first to pin another.`,
          });
          return;
        }
      }
      const [updated] = await db
        .update(games)
        .set({ isFeatured })
        .where(eq(games.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Game not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: isFeatured ? 'GAME_FEATURED' : 'GAME_UNFEATURED',
        entityType: 'games',
        entityId: String(updated.id),
        details: `${isFeatured ? 'Pinned' : 'Removed'} "${updated.title}" ${isFeatured ? 'to' : 'from'} Featured Spotlight.`,
      });
      res.json({ game: serializeGame(updated) });
    } catch (err) {
      console.error('Featured toggle error:', err);
      res.status(500).json({ error: 'Failed to update featured flag.' });
    }
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const role = String(req.body?.role || '');
      if (!['user', 'moderator', 'admin'].includes(role)) {
        res.status(400).json({ error: 'Role must be user, moderator, or admin.' });
        return;
      }
      if (id === req.authUser!.id && role !== 'admin') {
        res.status(400).json({ error: 'You cannot remove administrator access from your own account.' });
        return;
      }
      const [updated] = await db.update(users).set({ role }).where(eq(users.id, id)).returning();
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'USER_ROLE_UPDATED',
        entityType: 'users',
        entityId: String(id),
        details: `Updated ${updated.username} role to ${role}.`,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Role update error:', err);
      res.status(500).json({ error: 'Failed to update role.' });
    }
  });

  app.patch('/api/admin/messages/:id/dismiss', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [updated] = await db
        .update(chatMessages)
        .set({ reported: false })
        .where(eq(chatMessages.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'REPORT_DISMISSED',
        entityType: 'chat_messages',
        entityId: String(id),
        details: `Dismissed report on message #${id} by ${updated.senderName}.`,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Dismiss report error:', err);
      res.status(500).json({ error: 'Failed to dismiss report.' });
    }
  });

  app.delete('/api/admin/messages/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const deleted = await db.delete(chatMessages).where(eq(chatMessages.id, id)).returning();
      if (!deleted.length) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'MESSAGE_REMOVED',
        entityType: 'chat_messages',
        entityId: String(id),
        details: `Removed reported message #${id} from ${deleted[0].senderName}.`,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete message error:', err);
      res.status(500).json({ error: 'Failed to remove message.' });
    }
  });

  app.patch('/api/admin/tickets/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, adminReply } = req.body as { status?: string; adminReply?: string };
      const [updated] = await db
        .update(supportTickets)
        .set({
          status: status && ['open', 'in-progress', 'resolved'].includes(status) ? status : 'resolved',
          adminReply: typeof adminReply === 'string' ? adminReply.trim().slice(0, 1500) : null,
          updatedAt: new Date(),
        })
        .where(eq(supportTickets.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'TICKET_UPDATED',
        entityType: 'support_tickets',
        entityId: String(id),
        details: `Ticket #${id} marked as ${updated.status}.`,
      });
      res.json({ ticket: updated });
    } catch (err) {
      console.error('Ticket reply error:', err);
      res.status(500).json({ error: 'Failed to update ticket.' });
    }
  });

  app.post('/api/admin/news', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const { title, category, summary, body } = req.body as {
        title?: string;
        category?: string;
        summary?: string;
        body?: string;
      };
      if (!title || title.trim().length < 5 || !summary || !body) {
        res.status(400).json({ error: 'Title, summary, and article body are required.' });
        return;
      }
      const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36).slice(-4)}`;
      const [created] = await db
        .insert(newsArticles)
        .values({
          slug,
          title: title.trim().slice(0, 160),
          category: String(category || 'Platform Update').slice(0, 48),
          summary: summary.trim().slice(0, 300),
          body: body.trim().slice(0, 3000),
          author: req.authUser!.displayName,
          coverArt: '/src/assets/images/hero_cyber_city_1797330524129.jpg',
          publishedAt: new Date().toISOString().slice(0, 10),
          isFeatured: false,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'NEWS_PUBLISHED',
        entityType: 'news_articles',
        entityId: String(created.id),
        details: `Published article "${created.title}".`,
      });

      res.status(201).json({ article: created });
    } catch (err) {
      console.error('Create news error:', err);
      res.status(500).json({ error: 'Failed to publish article.' });
    }
  });

  app.delete('/api/admin/news/:id', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const deleted = await db.delete(newsArticles).where(eq(newsArticles.id, id)).returning();
      if (!deleted.length) {
        res.status(404).json({ error: 'Article not found.' });
        return;
      }
      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        actorName: req.authUser!.displayName,
        action: 'NEWS_DELETED',
        entityType: 'news_articles',
        entityId: String(id),
        details: `Deleted article "${deleted[0].title}".`,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete news error:', err);
      res.status(500).json({ error: 'Failed to delete article.' });
    }
  });

  app.post('/api/admin/media/sync', requireAdmin, async (_req: AuthRequest, res) => {
    try {
      const summary = await hydrateCatalogueMediaBatch({ concurrency: 5, onlyUnenriched: true, limit: 60 });
      res.json(summary);
    } catch (err) {
      console.error('Admin media sync error:', err);
      res.status(500).json({ error: 'Media sync failed.' });
    }
  });

  // ==================== SERVER-SIDE GEMINI AI ROUTES ====================
  app.get('/api/ai/status', (_req, res) => {
    res.json({
      configured: isGeminiConfigured(),
      model: PRIMARY_GEMINI_MODEL,
    });
  });

  app.post('/api/ai/concierge', async (req, res) => {
    try {
      const message = String(req.body?.message || '').trim();
      if (message.length < 2) {
        res.status(400).json({ error: 'Please enter a question or game preference.' });
        return;
      }

      const history = Array.isArray(req.body?.history)
        ? (req.body.history as Array<{ role?: unknown; text?: unknown }>)
            .filter(
              (h) =>
                (h.role === 'user' || h.role === 'assistant') &&
                typeof h.text === 'string' &&
                h.text.trim().length > 0,
            )
            .map((h) => ({
              role: h.role as 'user' | 'assistant',
              text: String(h.text),
            }))
        : [];

      const rows = await db.select().from(games);
      const serialized = rows.map(serializeGame);
      const relevantItems = selectRelevantCatalogueForPrompt(message, serialized, 18);

      const result = await askGameConcierge({
        message,
        history,
        catalogueItems: relevantItems,
      });

      const suggestedGames = result.suggestedSlugs
        .map((slug) => serialized.find((g) => g.slug === slug))
        .filter((g): g is GameItem => Boolean(g));

      res.json({
        reply: result.reply,
        suggestedSlugs: result.suggestedSlugs,
        suggestedGames,
        model: result.modelUsed,
      });
    } catch (err) {
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/ai/splice-architect', async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '').trim();
      const mode = req.body?.mode === 'tactic' ? 'tactic' : 'splice';
      const unlockedRaw = Array.isArray(req.body?.unlockedCreatures)
        ? (req.body.unlockedCreatures as UnlockedCreatureInput[])
        : [];

      if (!unlockedRaw.length) {
        res.status(400).json({ error: 'At least one unlocked creature is required.' });
        return;
      }

      const activePlayer = {
        name: String(req.body?.activePlayer?.name || 'Ignis Rex').slice(0, 48),
        element: String(req.body?.activePlayer?.element || 'Pyro').slice(0, 24),
        hp: Number(req.body?.activePlayer?.hp || 100),
        maxHp: Number(req.body?.activePlayer?.maxHp || 100),
        energy: Number(req.body?.activePlayer?.energy || 0),
      };
      const activeEnemy = {
        name: String(req.body?.activeEnemy?.name || 'Wild Chimera').slice(0, 48),
        element: String(req.body?.activeEnemy?.element || 'Void').slice(0, 24),
        hp: Number(req.body?.activeEnemy?.hp || 100),
        maxHp: Number(req.body?.activeEnemy?.maxHp || 100),
        superpowerName: String(req.body?.activeEnemy?.superpowerName || 'Superpower').slice(0, 64),
      };

      const { plan, modelUsed } = await generateSpliceArchitectPlan({
        prompt,
        mode,
        unlockedCreatures: unlockedRaw,
        activePlayer,
        activeEnemy,
      });

      res.json({ plan, model: modelUsed });
    } catch (err) {
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // ==================== COMPLETE PROJECT ZIP DELIVERABLE ====================
  app.get('/api/deliverables/zip', async (_req, res) => {
    await streamCompleteProjectZip(res);
  });

  // ==================== DESKTOP SOFTWARE KIT (ELECTRON + LAUNCHER) ====================
  app.get('/api/desktop-app/zip', async (req, res) => {
    await streamDesktopAppZip(req, res);
  });

  // ==================== VITE DEV / PROD STATIC SERVING ====================
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // When HMR is disabled behind reverse proxies (Cloud Run), @vite/client must still
    // provide updateStyle/createHotContext/injectQuery without opening a failing WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay {
  constructor() {}
  close() {}
}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MTP Games full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

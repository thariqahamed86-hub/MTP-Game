import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Response } from 'express';
import type { Archiver } from 'archiver';
import { db } from '../db/index.ts';
import { games as gamesTable } from '../db/schema.ts';
import { buildAllCatalogueRows } from '../db/seedData.ts';

const require = createRequire(import.meta.url);
const archiverPkg = require('archiver') as {
  ZipArchive?: new (opts?: { zlib?: { level?: number } }) => Archiver;
  default?: (format: 'zip', opts?: { zlib?: { level?: number } }) => Archiver;
};

function createZipArchive(): Archiver {
  if (typeof archiverPkg.ZipArchive === 'function') {
    return new archiverPkg.ZipArchive({ zlib: { level: 6 } });
  }
  if (typeof archiverPkg.default === 'function') {
    return archiverPkg.default('zip', { zlib: { level: 6 } });
  }
  if (typeof archiverPkg === 'function') {
    return (archiverPkg as unknown as (f: 'zip', o?: unknown) => Archiver)('zip', { zlib: { level: 6 } });
  }
  throw new Error('ZipArchive constructor not available in archiver package');
}

function sqlEscape(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sqlStr(val: unknown): string {
  const s = typeof val === 'string' ? val : JSON.stringify(val ?? '');
  return `'${sqlEscape(s)}'`;
}

async function generateMysqlDump(): Promise<string> {
  let rows: Array<Record<string, unknown>> = [];
  try {
    const dbRows = await db.select().from(gamesTable);
    if (dbRows.length > 0) {
      rows = dbRows as unknown as Array<Record<string, unknown>>;
    }
  } catch {
    // Fallback to static seed catalogue if DB is unreachable
  }
  if (rows.length === 0) {
    rows = buildAllCatalogueRows() as unknown as Array<Record<string, unknown>>;
  }

  const lines: string[] = [
    `-- MTP GAMES — Complete MySQL 8+ Relational Database Schema & ${rows.length}-Game Catalogue Dump`,
    '-- Database: mtp_games_db',
    '-- Includes all 16 tables (Admin + User + Storefront + 4K Media + System Requirements)',
    '',
    'CREATE DATABASE IF NOT EXISTS `mtp_games_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
    'USE `mtp_games_db`;',
    '',
    'CREATE TABLE IF NOT EXISTS `roles` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `name` VARCHAR(40) NOT NULL UNIQUE,',
    '  `description` VARCHAR(255) NOT NULL',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `users` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `uid` VARCHAR(128) NOT NULL UNIQUE,',
    '  `username` VARCHAR(64) NOT NULL UNIQUE,',
    '  `display_name` VARCHAR(120) NOT NULL,',
    '  `email` VARCHAR(190) NOT NULL UNIQUE,',
    '  `password_hash` VARCHAR(255) NULL,',
    '  `bio` TEXT,',
    '  `avatar_color` VARCHAR(32) NOT NULL DEFAULT "#F97316",',
    '  `role` VARCHAR(32) NOT NULL DEFAULT "user",',
    '  `xp` INT NOT NULL DEFAULT 450,',
    '  `level` INT NOT NULL DEFAULT 4,',
    '  `status` VARCHAR(32) NOT NULL DEFAULT "online",',
    '  `current_game` VARCHAR(160) NULL,',
    '  `privacy_settings` LONGTEXT NOT NULL,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  INDEX `idx_users_email` (`email`)',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `games` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `slug` VARCHAR(160) NOT NULL UNIQUE,',
    '  `title` VARCHAR(200) NOT NULL,',
    '  `subtitle` VARCHAR(255) NOT NULL,',
    '  `description` LONGTEXT NOT NULL,',
    '  `genre` VARCHAR(64) NOT NULL,',
    '  `tags` LONGTEXT NOT NULL,',
    '  `developer` VARCHAR(120) NOT NULL,',
    '  `publisher` VARCHAR(120) NOT NULL,',
    '  `release_date` VARCHAR(32) NOT NULL,',
    '  `platforms` LONGTEXT NOT NULL,',
    '  `rating` DECIMAL(3,2) DEFAULT 4.50,',
    '  `review_count` INT NOT NULL DEFAULT 120,',
    '  `price_cents` INT NOT NULL DEFAULT 0,',
    '  `discount_percent` INT NOT NULL DEFAULT 0,',
    '  `is_free` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `is_open_source` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `is_exclusive` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `is_upcoming` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `size_gb` DECIMAL(6,2) NOT NULL DEFAULT 12.50,',
    '  `languages` LONGTEXT NOT NULL,',
    '  `min_specs` LONGTEXT NOT NULL,',
    '  `rec_specs` LONGTEXT NOT NULL,',
    '  `cover_art` TEXT NOT NULL,',
    '  `hero_banner` TEXT NOT NULL,',
    '  `screenshots` LONGTEXT NOT NULL,',
    '  `trailer_url` LONGTEXT NOT NULL,',
    '  `official_store_url` VARCHAR(500) NOT NULL,',
    '  `distribution_license` VARCHAR(255) NOT NULL,',
    '  `package_checksum` VARCHAR(128) DEFAULT "",',
    '  `version` VARCHAR(32) DEFAULT "1.0.0",',
    '  `download_count` INT NOT NULL DEFAULT 0,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  INDEX `idx_games_genre` (`genre`),',
    '  INDEX `idx_games_free` (`is_free`, `is_open_source`)',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `user_library` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `user_id` INT NOT NULL,',
    '  `game_id` INT NOT NULL,',
    '  `status` ENUM("owned","installing","installed","uninstalled") DEFAULT "owned",',
    '  `install_path` VARCHAR(500) NULL,',
    '  `installed_version` VARCHAR(64) NULL,',
    '  `playtime_minutes` INT NOT NULL DEFAULT 0,',
    '  `is_favorite` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `last_played_at` TIMESTAMP NULL,',
    '  `added_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  UNIQUE KEY `uq_library_user_game` (`user_id`, `game_id`),',
    '  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `wishlist` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `user_id` INT NOT NULL,',
    '  `game_id` INT NOT NULL,',
    '  `added_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  UNIQUE KEY `uq_wishlist_user_game` (`user_id`, `game_id`),',
    '  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `reviews` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `user_id` INT NOT NULL,',
    '  `game_id` INT NOT NULL,',
    '  `author_name` VARCHAR(120) NOT NULL,',
    '  `rating` TINYINT NOT NULL,',
    '  `title` VARCHAR(200) NOT NULL,',
    '  `body` TEXT NOT NULL,',
    '  `recommended` TINYINT(1) NOT NULL DEFAULT 1,',
    '  `helpful_count` INT NOT NULL DEFAULT 0,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `friendships` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `user_id` INT NOT NULL,',
    '  `friend_id` INT NOT NULL,',
    '  `status` VARCHAR(32) NOT NULL DEFAULT "accepted",',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  UNIQUE KEY `uq_friendships_pair` (`user_id`, `friend_id`),',
    '  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`friend_id`) REFERENCES `users`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `chat_rooms` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `slug` VARCHAR(120) NOT NULL UNIQUE,',
    '  `name` VARCHAR(160) NOT NULL,',
    '  `is_group` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `created_by_id` INT NULL,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `chat_messages` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `room_id` INT NOT NULL,',
    '  `sender_id` INT NULL,',
    '  `sender_name` VARCHAR(120) NOT NULL,',
    '  `content` TEXT NOT NULL,',
    '  `reported` TINYINT(1) NOT NULL DEFAULT 0,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  FOREIGN KEY (`room_id`) REFERENCES `chat_rooms`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE SET NULL',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `call_history` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `room_code` VARCHAR(64) NOT NULL,',
    '  `call_type` ENUM("voice","video","group-voice","group-video") NOT NULL,',
    '  `host_user_id` INT NULL,',
    '  `host_name` VARCHAR(120) NOT NULL,',
    '  `participants` LONGTEXT NOT NULL,',
    '  `status` VARCHAR(32) NOT NULL DEFAULT "completed",',
    '  `duration_seconds` INT NOT NULL DEFAULT 0,',
    '  `started_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  `ended_at` TIMESTAMP NULL,',
    '  FOREIGN KEY (`host_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `news_articles` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `slug` VARCHAR(160) NOT NULL UNIQUE,',
    '  `title` VARCHAR(200) NOT NULL,',
    '  `category` VARCHAR(64) NOT NULL,',
    '  `summary` TEXT NOT NULL,',
    '  `body` LONGTEXT NOT NULL,',
    '  `author` VARCHAR(120) NOT NULL,',
    '  `cover_art` TEXT NOT NULL,',
    '  `published_at` VARCHAR(32) NOT NULL,',
    '  `is_featured` TINYINT(1) NOT NULL DEFAULT 0',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `gaming_events` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `title` VARCHAR(200) NOT NULL,',
    '  `game_title` VARCHAR(200) NOT NULL,',
    '  `event_type` VARCHAR(64) NOT NULL,',
    '  `start_date` VARCHAR(32) NOT NULL,',
    '  `end_date` VARCHAR(32) NOT NULL,',
    '  `prize_pool` VARCHAR(120) NOT NULL,',
    '  `participants_count` INT NOT NULL DEFAULT 0,',
    '  `status` VARCHAR(32) NOT NULL DEFAULT "upcoming",',
    '  `description` TEXT NOT NULL',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `achievements` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `code` VARCHAR(80) NOT NULL UNIQUE,',
    '  `title` VARCHAR(160) NOT NULL,',
    '  `description` TEXT NOT NULL,',
    '  `xp_reward` INT NOT NULL DEFAULT 100,',
    '  `category` VARCHAR(64) NOT NULL',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `user_achievements` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `user_id` INT NOT NULL,',
    '  `achievement_id` INT NOT NULL,',
    '  `unlocked_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  UNIQUE KEY `uq_user_achievements` (`user_id`, `achievement_id`),',
    '  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`achievement_id`) REFERENCES `achievements`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `support_tickets` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `user_id` INT NULL,',
    '  `user_email` VARCHAR(190) NOT NULL,',
    '  `category` VARCHAR(80) NOT NULL,',
    '  `subject` VARCHAR(200) NOT NULL,',
    '  `message` TEXT NOT NULL,',
    '  `status` ENUM("open","in-progress","resolved") DEFAULT "open",',
    '  `admin_reply` TEXT NULL,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
    '  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `audit_logs` (',
    '  `id` INT AUTO_INCREMENT PRIMARY KEY,',
    '  `actor_id` INT NULL,',
    '  `actor_name` VARCHAR(120) NOT NULL,',
    '  `action` VARCHAR(100) NOT NULL,',
    '  `entity_type` VARCHAR(80) NOT NULL,',
    '  `entity_id` VARCHAR(64) NOT NULL DEFAULT "",',
    '  `details` TEXT NOT NULL,',
    '  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    ') ENGINE=InnoDB;',
    '',
    'CREATE TABLE IF NOT EXISTS `system_config` (',
    '  `key_name` VARCHAR(120) PRIMARY KEY,',
    '  `value` LONGTEXT NOT NULL,',
    '  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    ') ENGINE=InnoDB;',
    '',
    'INSERT IGNORE INTO `roles` (`id`, `name`, `description`) VALUES',
    '  (1, "user", "Standard MTP Games player account"),',
    '  (2, "moderator", "Community and review moderator"),',
    '  (3, "admin", "Full platform administrator");',
    '',
    `-- Complete Game Catalogue (${rows.length} titles with 4K media, trailers & system specs)`,
  ];

  for (const r of rows) {
    lines.push(
      `INSERT IGNORE INTO \`games\` (\`slug\`,\`title\`,\`subtitle\`,\`description\`,\`genre\`,\`tags\`,\`developer\`,\`publisher\`,\`release_date\`,\`platforms\`,\`rating\`,\`review_count\`,\`price_cents\`,\`discount_percent\`,\`is_free\`,\`is_open_source\`,\`is_featured\`,\`is_exclusive\`,\`is_upcoming\`,\`size_gb\`,\`languages\`,\`min_specs\`,\`rec_specs\`,\`cover_art\`,\`hero_banner\`,\`screenshots\`,\`trailer_url\`,\`official_store_url\`,\`distribution_license\`,\`package_checksum\`,\`version\`,\`download_count\`) VALUES (${sqlStr(r.slug)},${sqlStr(r.title)},${sqlStr(r.subtitle)},${sqlStr(r.description)},${sqlStr(r.genre)},${sqlStr(r.tags ?? '[]')},${sqlStr(r.developer)},${sqlStr(r.publisher)},${sqlStr(r.releaseDate)},${sqlStr(r.platforms ?? '["Windows"]')},${Number(r.rating ?? 4.5)},${Number(r.reviewCount ?? 120)},${Number(r.priceCents ?? 0)},${Number(r.discountPercent ?? 0)},${r.isFree ? 1 : 0},${r.isOpenSource ? 1 : 0},${r.isFeatured ? 1 : 0},${r.isExclusive ? 1 : 0},${r.isUpcoming ? 1 : 0},${Number(r.sizeGb ?? 12.5)},${sqlStr(r.languages ?? '["English"]')},${sqlStr(r.minSpecs ?? '{}')},${sqlStr(r.recSpecs ?? '{}')},${sqlStr(r.coverArt ?? '')},${sqlStr(r.heroBanner ?? '')},${sqlStr(r.screenshots ?? '[]')},${sqlStr(r.trailerUrl ?? '')},${sqlStr(r.officialStoreUrl)},${sqlStr(r.distributionLicense)},${sqlStr(r.packageChecksum ?? '')},${sqlStr(r.version ?? '1.0.0')},${Number(r.downloadCount ?? 0)});`,
    );
  }
  return lines.join('\n');
}

const ELECTRON_MAIN_JS = `const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    backgroundColor: '#0B0D10',
    title: 'MTP Games Launcher',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const targetUrl = process.env.MTP_WEB_URL || 'http://localhost:3000';
  win.loadURL(targetUrl);
}

ipcMain.handle('mtp:select-install-dir', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('mtp:verify-checksum', async (_event, filePath, expectedSha256) => {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) hash.update(chunk);
  const actual = 'sha256:' + hash.digest('hex');
  return { valid: actual === expectedSha256, actual };
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

const ELECTRON_PRELOAD_JS = `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mtpLauncher', {
  selectInstallDirectory: () => ipcRenderer.invoke('mtp:select-install-dir'),
  verifyPackageChecksum: (filePath, expected) =>
    ipcRenderer.invoke('mtp:verify-checksum', filePath, expected),
  platform: process.platform,
});
`;

const ELECTRON_PACKAGE_JSON = JSON.stringify(
  {
    name: 'mtp-games-desktop-launcher',
    version: '2.4.0',
    description: 'MTP Games Windows/Linux Desktop Launcher (Electron)',
    main: 'src/main.js',
    scripts: {
      start: 'electron .',
    },
    devDependencies: {
      electron: '^33.0.0',
    },
  },
  null,
  2,
);

const PYTHON_RECOMMENDER = `"""MTP Games — Python Content-Based Game Recommendation & Analytics Service."""
from collections import Counter
import math
from typing import Dict, List


def recommend_games(target: Dict, catalogue: List[Dict], limit: int = 6) -> List[Dict]:
    target_tags = {t.lower() for t in target.get("tags", [])}
    scored = []
    for candidate in catalogue:
        if candidate["id"] == target["id"]:
            continue
        score = 0.0
        if candidate["genre"] == target["genre"]:
            score += 4.0
        if candidate["developer"] == target["developer"]:
            score += 2.0
        cand_tags = {t.lower() for t in candidate.get("tags", [])}
        overlap = len(target_tags.intersection(cand_tags))
        if overlap:
            score += overlap / math.sqrt(max(1, len(target_tags) * len(cand_tags))) * 3.0
        score += float(candidate.get("rating", 4.0)) * 0.25
        scored.append((score, candidate))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored[:limit]]


def compute_genre_analytics(catalogue: List[Dict]) -> Dict[str, int]:
    return dict(Counter(g["genre"] for g in catalogue))
`;

const COTURN_CONF = `# MTP Games — coturn TURN/STUN Server Production Configuration (/etc/turnserver.conf)
listening-port=3478
tls-listening-port=5349
fingerprint
lt-cred-mech
use-auth-secret
# Set static-auth-secret via secure environment deployment (never commit real secrets)
static-auth-secret=REPLACE_WITH_STRONG_RANDOM_SECRET
realm=turn.mtp-games.example
cert=/etc/letsencrypt/live/turn.mtp-games.example/fullchain.pem
pkey=/etc/letsencrypt/live/turn.mtp-games.example/privkey.pem
min-port=49152
max-port=65535
no-multicast-peers
no-loopback-peers
`;

const PHP_CONFIG = `<?php
// MTP Games — PHP 8+ PDO MySQL Configuration (for XAMPP local deployment)
declare(strict_types=1);

$dbHost = getenv('MTP_DB_HOST') ?: '127.0.0.1';
$dbName = getenv('MTP_DB_NAME') ?: 'mtp_games_db';
$dbUser = getenv('MTP_DB_USER') ?: 'root';
$dbPass = getenv('MTP_DB_PASS') ?: '';

$dsn = "mysql:host={$dbHost};dbname={$dbName};charset=utf8mb4";
$pdo = new PDO($dsn, $dbUser, $dbPass, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
`;

const ACADEMIC_DOCS = `# MTP GAMES — A Unified Multi-Platform Game Store and Library Management System
## Complete Final-Year Enterprise Project Documentation

### 1. Abstract
MTP Games is a unified multi-platform gaming ecosystem integrating a 205-title verified game store catalogue, relational library management, an Electron desktop launcher companion for legally authorized open-source installations, real-time Socket.IO messaging, genuine peer-to-peer/group WebRTC voice and video calling with screen sharing, and an analytics-driven administration console.

### 2. Introduction
Modern PC and multi-platform gamers juggle fragmented storefronts, disconnected voice clients, and inconsistent download verification tools. MTP Games unifies discovery, licensing transparency, social presence, real-time communication, and telemetry in a single responsive platform.

### 3. Problem Statement
Existing game distribution platforms either lock players into single-vendor silos, obscure redistribution licensing for open-source vs proprietary titles, or require separate third-party communication software for voice, video, and screen sharing.

### 4. Existing System
Traditional platforms separate catalog browsing, desktop package verification, community chat, and WebRTC video rooms across multiple disconnected tools.

### 5. Proposed System
MTP Games provides:
- Relational SQL persistence (PostgreSQL via Drizzle ORM in cloud runtime + MySQL export \`database/mtp_games_db.sql\` for XAMPP).
- 205+ curated titles across 17 genres with strict legal separation between Official Store routing (proprietary titles) and SHA-256 verified direct installation (open-source titles).
- Genuine WebRTC voice/video/group/screen-share studio orchestrated over authenticated Socket.IO signaling and temporary HMAC-signed TURN credentials.
- Role-based Admin Console with live Chart.js analytics, catalogue CRUD, moderation, support ticketing, and audit trails.

### 6. Objectives & 7. Scope
Deliver a testable, secure, dual-theme (Dark/Light) full-stack application plus companion Electron launcher, Python recommendation service, coturn configuration, and complete deployment blueprints.

### 8. Hardware & 9. Software Requirements
- Server: 2+ vCPU Linux VPS, 4 GB RAM, TLS 1.3 reverse proxy (Nginx/Apache), Node.js 20+, PostgreSQL 16 / MySQL 8+, coturn TURN/STUN relay.
- Client: Modern Chromium/Firefox/Safari browser with WebRTC support, camera/microphone permissions (explicitly requested on call start).

### 10. System Architecture (ASCII Blueprint)
\`\`\`
[Browser SPA / Electron Launcher]
   |-- HTTPS REST (/api/*) -----------> [Express + Drizzle ORM] --> [PostgreSQL / MySQL]
   |-- WSS Socket.IO (Signaling/Chat)-> [Node.js Realtime Engine] -> [Temporary TURN Token Service]
   |-- WebRTC Media (SRTP/DTLS) ------> [Peer / SFU Media Relay (STUN + coturn)]
   |-- Analytics / Similarity --------> [Recommendation Engine (TS + Python Service)]
\`\`\`

### 11. Module Description
1. Storefront & 205-Game Catalogue Module
2. Game Details, Reviews & Licensing Compliance Module
3. User Auth (Firebase Auth + Scrypt/HMAC Sessions) & Dashboard Module
4. Library Management & Electron Desktop Launcher Verification Pipeline
5. Friends, Real-Time Socket.IO Chat & Group Messaging Module
6. WebRTC 1-to-1 & Group Voice/Video Calling + Screen Share Module
7. Admin Console, Chart.js Analytics & Audit Logging Module
8. News, Events, Achievements & Support Ticket Module

### 12–16. DFD Level 0/1, Use Cases, ER & Relational Database Design
Core entities: \`users\`, \`games\`, \`user_library\`, \`wishlist\`, \`reviews\`, \`friendships\`, \`chat_rooms\`, \`chat_messages\`, \`call_history\`, \`news_articles\`, \`gaming_events\`, \`achievements\`, \`user_achievements\`, \`support_tickets\`, \`audit_logs\`, \`system_config\`. All foreign keys enforce referential integrity with cascade/set-null policies. No video or audio streams are ever stored in SQL.

### 17. Security & Implementation Highlights
- Parameterized Drizzle ORM queries (zero SQL string interpolation).
- Salted \`crypto.scryptSync\` password hashing and timing-safe HMAC verification.
- First-time Admin setup bootstrap flow with zero hardcoded default passwords.
- Explicit \`getUserMedia\` / \`getDisplayMedia\` consent; zero hidden recording.
- Safe URL scheme validation (\`https:\` only) preventing XSS or unsafe redirects.

### 18. Testing & Verification
Automated \`node:test\` unit test suite covering pricing math, filtering/sorting, recommendation scoring, open-source license authorization, and form validation, combined with end-to-end headless browser verification across desktop and mobile viewports.

### 19–23. Advantages, Limitations, Future Enhancements & Conclusion
MTP Games establishes a clean, legally compliant, privacy-first blueprint for unified game distribution and real-time player communication. Future enhancements include mediasoup SFU horizontal autoscaling for 50+ participant watch parties and signed native OS package installers.
`;

const DEPLOYMENT_GUIDE = `# MTP GAMES — Local XAMPP, Node.js & Linux VPS Deployment Guide

## 1. Running the Live Full-Stack Platform (Node.js + Express + React + PostgreSQL)
\`\`\`bash
npm install
cp .env.example .env
# Configure SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME
npm run build
npm start
\`\`\`

## 2. Local XAMPP + MySQL (phpMyAdmin) Setup
1. Install XAMPP (PHP 8.2+, Apache, MySQL).
2. Start Apache and MySQL in XAMPP Control Panel.
3. Open \`http://localhost/phpmyadmin/\` and create database \`mtp_games_db\`.
4. Import \`database/mtp_games_db.sql\` (contains schema + 205-game catalogue).
5. Copy \`php-backend/\` into \`htdocs/MTP-GAMES/\` and configure DB credentials via environment variables.

## 3. Desktop Launcher (Electron)
\`\`\`bash
cd desktop-launcher
npm install
MTP_WEB_URL=http://localhost:3000 npm start
\`\`\`

## 4. Production Linux VPS + coturn TURN/STUN Setup
1. Provision Ubuntu 24.04 VPS with Nginx + Let's Encrypt HTTPS certificates.
2. Install \`coturn\`: \`sudo apt install coturn\`, apply \`communication-server/coturn/turnserver.conf\`.
3. Open firewall ports: 443/tcp (HTTPS/WSS), 3478/udp+tcp (STUN/TURN), 5349/tcp (TURNS), 49152-65535/udp (WebRTC media).
4. Set \`TURN_SHARED_SECRET\` and \`TURN_SERVER_URL\` in server environment variables; never hardcode TURN secrets in frontend JS.
`;

export async function streamCompleteProjectZip(res: Response): Promise<void> {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="MTP-GAMES-COMPLETE-PROJECT.zip"',
  );

  const archive = createZipArchive();
  archive.on('error', (err) => {
    console.error('ZIP archive error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to package project archive.' });
    }
  });
  archive.pipe(res);

  // Add complete MySQL database dump (all 16 tables + live catalogue with media/specs)
  archive.append(await generateMysqlDump(), { name: 'MTP-GAMES/database/mtp_games_db.sql' });

  // Add Desktop Launcher (Electron)
  archive.append(ELECTRON_MAIN_JS, { name: 'MTP-GAMES/desktop-launcher/src/main.js' });
  archive.append(ELECTRON_PRELOAD_JS, { name: 'MTP-GAMES/desktop-launcher/src/preload.js' });
  archive.append(ELECTRON_PACKAGE_JSON, { name: 'MTP-GAMES/desktop-launcher/package.json' });

  // Add Python Recommendation & Analytics Service
  archive.append(PYTHON_RECOMMENDER, {
    name: 'MTP-GAMES/python-services/recommendations/engine.py',
  });

  // Add coturn & PHP XAMPP companions
  archive.append(COTURN_CONF, {
    name: 'MTP-GAMES/communication-server/coturn/turnserver.conf',
  });
  archive.append(PHP_CONFIG, { name: 'MTP-GAMES/php-backend/config/database.php' });

  // Add Academic Documentation & Deployment Guides
  archive.append(ACADEMIC_DOCS, {
    name: 'MTP-GAMES/documentation/FINAL_YEAR_PROJECT_REPORT.md',
  });
  archive.append(DEPLOYMENT_GUIDE, { name: 'MTP-GAMES/README.md' });

  // Include live full-stack source files (excluding node_modules, dist, secrets)
  const rootDir = process.cwd();
  const safeFiles = [
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vite.config.ts',
    'index.html',
    'metadata.json',
    'firebase-applet-config.json',
    '.env.example',
    'server.ts',
  ];
  for (const rel of safeFiles) {
    const abs = path.resolve(rootDir, rel);
    if (fs.existsSync(abs)) {
      archive.file(abs, { name: `MTP-GAMES/web-app/${rel}` });
    }
  }

  const srcDir = path.resolve(rootDir, 'src');
  if (fs.existsSync(srcDir)) {
    archive.directory(srcDir, 'MTP-GAMES/web-app/src');
  }

  const publicAssetFiles = [
    'public/assets/aistudio/7610bf78-35ed-427a-b164-e57104b23fcf_48c35bc6.jpg',
    'public/favicon.ico',
    'public/apple-touch-icon.png',
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
    'public/diagrams.html',
  ];
  for (const rel of publicAssetFiles) {
    const abs = path.resolve(rootDir, rel);
    if (fs.existsSync(abs)) {
      archive.file(abs, { name: `MTP-GAMES/web-app/${rel}` });
    }
  }

  for (const sub of ['diagrams', 'demo', 'uploads', 'browser-games', 'game-packages']) {
    const subDir = path.resolve(rootDir, 'public', sub);
    if (fs.existsSync(subDir)) {
      archive.directory(subDir, `MTP-GAMES/web-app/public/${sub}`);
    }
  }

  await archive.finalize();
}

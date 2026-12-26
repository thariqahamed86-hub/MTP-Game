-- MTP Games - XAMPP / MySQL (phpMyAdmin) Database File
-- Generated from src/db/schema.ts (16 relational tables)
-- Note: Safe sample data only (no real passwords or secrets).
-- How to import in XAMPP:
--   1. Start Apache and MySQL in XAMPP Control Panel
--   2. Open http://localhost/phpmyadmin
--   3. Click "Import" -> Choose this file -> Click "Go"

CREATE DATABASE IF NOT EXISTS `mtp_games`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `mtp_games`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `user_achievements`;
DROP TABLE IF EXISTS `support_tickets`;
DROP TABLE IF EXISTS `chat_messages`;
DROP TABLE IF EXISTS `chat_rooms`;
DROP TABLE IF EXISTS `call_history`;
DROP TABLE IF EXISTS `friendships`;
DROP TABLE IF EXISTS `reviews`;
DROP TABLE IF EXISTS `wishlist`;
DROP TABLE IF EXISTS `user_library`;
DROP TABLE IF EXISTS `achievements`;
DROP TABLE IF EXISTS `gaming_events`;
DROP TABLE IF EXISTS `news_articles`;
DROP TABLE IF EXISTS `audit_logs`;
DROP TABLE IF EXISTS `system_config`;
DROP TABLE IF EXISTS `games`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `uid` VARCHAR(191) NOT NULL,
  `username` VARCHAR(191) NOT NULL,
  `display_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `password_hash` TEXT NULL,
  `bio` TEXT NOT NULL,
  `avatar_color` VARCHAR(32) NOT NULL DEFAULT '#F97316',
  `avatar_url` TEXT NOT NULL,
  `banner_url` TEXT NOT NULL,
  `favorite_game_ids` LONGTEXT NOT NULL,
  `role` VARCHAR(32) NOT NULL DEFAULT 'user',
  `xp` INT NOT NULL DEFAULT 450,
  `level` INT NOT NULL DEFAULT 4,
  `status` VARCHAR(32) NOT NULL DEFAULT 'online',
  `current_game` VARCHAR(255) NULL,
  `privacy_settings` LONGTEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_uid_unique` (`uid`),
  UNIQUE KEY `users_username_unique` (`username`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `games` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(191) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `subtitle` VARCHAR(255) NOT NULL,
  `description` LONGTEXT NOT NULL,
  `genre` VARCHAR(100) NOT NULL,
  `tags` LONGTEXT NOT NULL,
  `developer` VARCHAR(255) NOT NULL,
  `publisher` VARCHAR(255) NOT NULL,
  `release_date` VARCHAR(64) NOT NULL,
  `platforms` LONGTEXT NOT NULL,
  `rating` DOUBLE NOT NULL DEFAULT 4.5,
  `review_count` INT NOT NULL DEFAULT 120,
  `price_cents` INT NOT NULL DEFAULT 0,
  `discount_percent` INT NOT NULL DEFAULT 0,
  `is_free` TINYINT(1) NOT NULL DEFAULT 0,
  `is_open_source` TINYINT(1) NOT NULL DEFAULT 0,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_exclusive` TINYINT(1) NOT NULL DEFAULT 0,
  `is_upcoming` TINYINT(1) NOT NULL DEFAULT 0,
  `size_gb` DOUBLE NOT NULL DEFAULT 12.5,
  `languages` LONGTEXT NOT NULL,
  `min_specs` LONGTEXT NOT NULL,
  `rec_specs` LONGTEXT NOT NULL,
  `cover_art` TEXT NOT NULL,
  `hero_banner` TEXT NOT NULL,
  `screenshots` LONGTEXT NOT NULL,
  `trailer_url` TEXT NOT NULL,
  `browser_game_url` TEXT NOT NULL,
  `download_package_url` TEXT NOT NULL,
  `official_store_url` TEXT NOT NULL,
  `store_links` LONGTEXT NOT NULL,
  `distribution_license` VARCHAR(255) NOT NULL,
  `package_checksum` VARCHAR(255) NOT NULL DEFAULT '',
  `version` VARCHAR(64) NOT NULL DEFAULT '1.0.0',
  `download_count` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `games_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_library` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `game_id` INT NOT NULL,
  `status` VARCHAR(64) NOT NULL DEFAULT 'owned',
  `install_path` TEXT NULL,
  `installed_version` VARCHAR(64) NULL,
  `playtime_minutes` INT NOT NULL DEFAULT 0,
  `is_favorite` TINYINT(1) NOT NULL DEFAULT 0,
  `last_played_at` TIMESTAMP NULL DEFAULT NULL,
  `added_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_library_user_game_idx` (`user_id`, `game_id`),
  CONSTRAINT `fk_user_library_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_library_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `wishlist` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `game_id` INT NOT NULL,
  `added_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `wishlist_user_game_idx` (`user_id`, `game_id`),
  CONSTRAINT `fk_wishlist_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wishlist_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `reviews` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `game_id` INT NOT NULL,
  `author_name` VARCHAR(255) NOT NULL,
  `rating` INT NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `body` LONGTEXT NOT NULL,
  `recommended` TINYINT(1) NOT NULL DEFAULT 1,
  `helpful_count` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_reviews_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `friendships` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `friend_id` INT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'accepted',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `friendships_pair_idx` (`user_id`, `friend_id`),
  CONSTRAINT `fk_friendships_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_friendships_friend` FOREIGN KEY (`friend_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `chat_rooms` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(191) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `is_group` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by_id` INT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `chat_rooms_slug_unique` (`slug`),
  CONSTRAINT `fk_chat_rooms_creator` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `chat_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `room_id` INT NOT NULL,
  `sender_id` INT NULL,
  `sender_name` VARCHAR(255) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `message_type` VARCHAR(32) NOT NULL DEFAULT 'text',
  `media_url` TEXT NOT NULL,
  `media_mime` VARCHAR(128) NOT NULL DEFAULT '',
  `sticker_id` VARCHAR(128) NOT NULL DEFAULT '',
  `reactions` LONGTEXT NOT NULL,
  `reported` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_chat_messages_room` FOREIGN KEY (`room_id`) REFERENCES `chat_rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_chat_messages_sender` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `call_history` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `room_code` VARCHAR(64) NOT NULL,
  `call_type` VARCHAR(32) NOT NULL,
  `host_user_id` INT NULL,
  `host_name` VARCHAR(255) NOT NULL,
  `participants` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'completed',
  `duration_seconds` INT NOT NULL DEFAULT 0,
  `started_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ended_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_call_history_host` FOREIGN KEY (`host_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `news_articles` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(191) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `summary` TEXT NOT NULL,
  `body` LONGTEXT NOT NULL,
  `author` VARCHAR(255) NOT NULL,
  `cover_art` TEXT NOT NULL,
  `published_at` VARCHAR(64) NOT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `news_articles_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `gaming_events` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `game_title` VARCHAR(255) NOT NULL,
  `event_type` VARCHAR(64) NOT NULL,
  `start_date` VARCHAR(64) NOT NULL,
  `end_date` VARCHAR(64) NOT NULL,
  `prize_pool` VARCHAR(64) NOT NULL,
  `participants_count` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'upcoming',
  `description` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `achievements` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(191) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `xp_reward` INT NOT NULL DEFAULT 100,
  `category` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `achievements_code_unique` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_achievements` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `achievement_id` INT NOT NULL,
  `unlocked_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_achievements_pair_idx` (`user_id`, `achievement_id`),
  CONSTRAINT `fk_user_achievements_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_achievements_ach` FOREIGN KEY (`achievement_id`) REFERENCES `achievements` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `support_tickets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NULL,
  `user_email` VARCHAR(191) NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `message` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'open',
  `admin_reply` LONGTEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_support_tickets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `actor_id` INT NULL,
  `actor_name` VARCHAR(255) NOT NULL,
  `action` VARCHAR(128) NOT NULL,
  `entity_type` VARCHAR(64) NOT NULL,
  `entity_id` VARCHAR(64) NOT NULL DEFAULT '',
  `details` LONGTEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `system_config` (
  `key` VARCHAR(191) NOT NULL,
  `value` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- Safe Sample Records for College / phpMyAdmin Demonstration
INSERT INTO `users` (`uid`, `username`, `display_name`, `email`, `bio`, `avatar_url`, `banner_url`, `favorite_game_ids`, `role`, `xp`, `level`, `status`, `privacy_settings`) VALUES
('demo-player-1', 'player_demo', 'Demo Player', 'player@example.com', 'Exploring new worlds on MTP Games.', '', '', '[1,2]', 'user', 650, 3, 'online', '{"showOnlineStatus":true,"allowFriendRequests":true,"allowIncomingCalls":true,"publicLibrary":true}'),
('demo-admin-1', 'admin_demo', 'MTP Admin', 'admin@example.com', 'Platform administrator account.', '', '', '[]', 'admin', 1200, 5, 'online', '{"showOnlineStatus":true,"allowFriendRequests":true,"allowIncomingCalls":true,"publicLibrary":true}');

INSERT INTO `games` (`slug`, `title`, `subtitle`, `description`, `genre`, `tags`, `developer`, `publisher`, `release_date`, `platforms`, `rating`, `review_count`, `price_cents`, `discount_percent`, `is_free`, `is_featured`, `size_gb`, `languages`, `min_specs`, `rec_specs`, `cover_art`, `hero_banner`, `screenshots`, `trailer_url`, `browser_game_url`, `download_package_url`, `official_store_url`, `store_links`, `distribution_license`, `version`, `download_count`) VALUES
('minecraft-java-bedrock', 'Minecraft: Java & Bedrock Edition', 'Build, Explore & Survive', 'Explore infinite worlds and build everything from homes to grand castles.', 'Sandbox', '["Survival","Crafting","Multiplayer"]', 'Mojang Studios', 'Xbox Game Studios', '2011-11-18', '["Windows","PlayStation","Xbox","Nintendo Switch"]', 4.9, 9385, 2999, 0, 0, 1, 4.0, '["English","Spanish","French"]', '{}', '{}', '', '', '[]', '', '', '', 'https://www.minecraft.net/', '[]', 'Commercial', '1.21', 980000),
('valorant', 'Valorant', '5v5 Character-Based Tactical Shooter', 'Blend your style and experience on a global competitive stage.', 'Shooting', '["Tactical","FPS","Competitive"]', 'Riot Games', 'Riot Games', '2020-06-02', '["Windows","PlayStation","Xbox"]', 4.7, 6240, 0, 0, 1, 1, 30.0, '["English","French","German","Japanese"]', '{}', '{}', '', '', '[]', '', '', '', 'https://playvalorant.com/', '[]', 'Free-to-Play', '1.12.0', 740000),
('fortnite', 'Fortnite', 'Battle Royale & Creative Platform', 'Jump in to be the last one standing in Battle Royale or create your own worlds.', 'Multiplayer', '["Battle Royale","Action","Cross-Platform"]', 'Epic Games', 'Epic Games', '2017-07-21', '["Windows","PlayStation","Xbox","Nintendo Switch","Mobile"]', 4.6, 8120, 0, 0, 1, 1, 55.0, '["English","Spanish","Portuguese"]', '{}', '{}', '', '', '[]', '', '', '', 'https://www.fortnite.com/', '[]', 'Free-to-Play', '5.4', 860000);

INSERT INTO `user_library` (`user_id`, `game_id`, `status`, `playtime_minutes`, `is_favorite`) VALUES
(1, 1, 'installed', 420, 1),
(1, 2, 'owned', 180, 1);

INSERT INTO `wishlist` (`user_id`, `game_id`) VALUES
(1, 3);

INSERT INTO `reviews` (`user_id`, `game_id`, `author_name`, `rating`, `title`, `body`, `recommended`, `helpful_count`) VALUES
(1, 1, 'Demo Player', 5, 'Endless creativity', 'Great sandbox experience across PC and consoles.', 1, 12);

INSERT INTO `chat_rooms` (`slug`, `name`, `is_group`, `created_by_id`) VALUES
('global-lobby', 'Global Lobby', 1, 2);

INSERT INTO `chat_messages` (`room_id`, `sender_id`, `sender_name`, `content`, `message_type`, `media_url`, `reactions`) VALUES
(1, 2, 'MTP Admin', 'Welcome to MTP Games!', 'text', '', '{}');

INSERT INTO `achievements` (`code`, `title`, `description`, `xp_reward`, `category`) VALUES
('FIRST_LOGIN', 'Welcome to MTP Games', 'Signed in to the MTP Games platform.', 100, 'Onboarding'),
('FIRST_REVIEW', 'Critic Unlocked', 'Posted your first game review.', 150, 'Community');

INSERT INTO `user_achievements` (`user_id`, `achievement_id`) VALUES
(1, 1);

INSERT INTO `news_articles` (`slug`, `title`, `category`, `summary`, `body`, `author`, `cover_art`, `published_at`, `is_featured`) VALUES
('mtp-games-launch', 'MTP Games Platform Launch', 'Announcement', 'Unified multi-platform game store and community hub.', 'Explore 290+ titles, trailers, reviews, and live WebRTC voice/video chat in one place.', 'MTP Editorial', '', '2026-12-01', 1);

INSERT INTO `gaming_events` (`title`, `game_title`, `event_type`, `start_date`, `end_date`, `prize_pool`, `participants_count`, `status`, `description`) VALUES
('Winter Tactical Cup', 'Valorant', 'Tournament', '2026-12-25', '2026-12-28', '$5,000', 128, 'upcoming', 'Community 5v5 knockout championship hosted on MTP Games.');

INSERT INTO `support_tickets` (`user_id`, `user_email`, `category`, `subject`, `message`, `status`) VALUES
(1, 'player@example.com', 'General', 'Sample Support Ticket', 'Testing database import in phpMyAdmin.', 'open');

INSERT INTO `audit_logs` (`actor_id`, `actor_name`, `action`, `entity_type`, `entity_id`, `details`) VALUES
(2, 'MTP Admin', 'SEED_DATABASE', 'system', '1', 'Initialized XAMPP / MySQL demonstration schema.');

INSERT INTO `system_config` (`key`, `value`) VALUES
('featured_hero_limit', '6'),
('default_currency', 'INR');

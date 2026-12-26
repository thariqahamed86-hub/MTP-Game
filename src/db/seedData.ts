import crypto from 'node:crypto';
import { count, eq, inArray } from 'drizzle-orm';
import { FEATURED_HERO_LIMIT } from '../utils/catalogueLogic.ts';
import { db } from './index.ts';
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
  userAchievements,
  userLibrary,
  users,
} from './schema.ts';

const HERO_CYBER = '/src/assets/images/hero_cyber_city_1797330524129.jpg';
const HERO_CITADEL = '/src/assets/images/hero_elder_citadel_1797330524768.jpg';
const HERO_APEX = '/src/assets/images/hero_apex_circuit_1797330524554.jpg';
const COVER_TACTICAL = '/src/assets/images/cover_tactical_ops_1797330523839.jpg';
const COVER_FRONTIER = '/src/assets/images/cover_frontier_odyssey_1797330525163.jpg';
const COVER_ORBITAL = '/src/assets/images/cover_orbital_horizon_1797330526177.jpg';

const DEFAULT_MIN_SPECS = JSON.stringify({
  os: 'Windows 10 64-bit / Ubuntu 22.04 LTS',
  cpu: 'Intel Core i5-8400 / AMD Ryzen 5 2600',
  ram: '12 GB RAM',
  gpu: 'NVIDIA GTX 1060 6GB / AMD RX 580',
  storage: '40 GB available space',
});

const DEFAULT_REC_SPECS = JSON.stringify({
  os: 'Windows 11 64-bit / Ubuntu 24.04 LTS',
  cpu: 'Intel Core i7-12700K / AMD Ryzen 7 5800X',
  ram: '16 GB RAM',
  gpu: 'NVIDIA RTX 3070 / AMD RX 6800 XT',
  storage: '60 GB NVMe SSD',
});

const LIGHT_MIN_SPECS = JSON.stringify({
  os: 'Windows 10 / Linux / macOS 12+',
  cpu: 'Dual-Core 2.4 GHz Processor',
  ram: '4 GB RAM',
  gpu: 'OpenGL 3.3 / Vulkan 1.1 Compatible GPU',
  storage: '2 GB available space',
});

const LIGHT_REC_SPECS = JSON.stringify({
  os: 'Windows 11 / Ubuntu 24.04 / macOS 14',
  cpu: 'Quad-Core 3.2 GHz Processor',
  ram: '8 GB RAM',
  gpu: 'Dedicated 4 GB GPU (GTX 1650 / RX 6500)',
  storage: '4 GB SSD space',
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function makeChecksum(slug: string): string {
  return `sha256:${crypto.createHash('sha256').update(`mtp-authorized-pkg:${slug}`).digest('hex')}`;
}

interface FlagshipSeed {
  title: string;
  subtitle: string;
  genre: string;
  developer: string;
  publisher: string;
  releaseDate: string;
  platforms: string[];
  rating: number;
  priceCents: number;
  discountPercent?: number;
  isFree: boolean;
  isOpenSource: boolean;
  isFeatured?: boolean;
  isExclusive?: boolean;
  isUpcoming?: boolean;
  sizeGb: number;
  officialStoreUrl: string;
  distributionLicense: string;
  coverArt: string;
  heroBanner: string;
  tags: string[];
  description: string;
  downloadCount: number;
}

const FLAGSHIP_TITLES: FlagshipSeed[] = [
  {
    title: 'Cyberpunk 2077: Ultimate Edition',
    subtitle: 'Night City Awaits — Phantom Liberty Included',
    genre: 'RPG',
    developer: 'CD PROJEKT RED',
    publisher: 'CD PROJEKT RED',
    releaseDate: '2023-12-05',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.8,
    priceCents: 5999,
    discountPercent: 40,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 70.5,
    officialStoreUrl: 'https://www.cyberpunk.net/',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_CYBER,
    heroBanner: HERO_CYBER,
    tags: ['Open World', 'Sci-Fi', 'Story Rich', 'First-Person'],
    description:
      'Step into the megalopolis of Night City as V, an outlaw mercenary chasing a one-of-a-kind cybernetic implant that holds the key to immortality. Customize cyberware, skillsets, and playstyles across sprawling districts.',
    downloadCount: 1480000,
  },
  {
    title: 'Elden Ring: Shadow of the Erdtree',
    subtitle: 'Rise, Tarnished, and Walk the Realm of Shadow',
    genre: 'RPG',
    developer: 'FromSoftware',
    publisher: 'Bandai Namco Entertainment',
    releaseDate: '2024-06-21',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.9,
    priceCents: 5999,
    discountPercent: 25,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 62.0,
    officialStoreUrl: 'https://en.bandainamcoent.eu/elden-ring/elden-ring',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_CITADEL,
    heroBanner: HERO_CITADEL,
    tags: ['Soulslike', 'Dark Fantasy', 'Open World', 'Co-op'],
    description:
      'Explore the vast, interconnected Lands Between crafted by Hidetaka Miyazaki and George R. R. Martin. Conquer colossal demigods, master hundreds of weapons and incantations, and forge your path to Elden Lord.',
    downloadCount: 1820000,
  },
  {
    title: 'Forza Horizon 5',
    subtitle: 'Horizon Mexico — Unlimited Open-World Motorsport',
    genre: 'Racing',
    developer: 'Playground Games',
    publisher: 'Xbox Game Studios',
    releaseDate: '2021-11-09',
    platforms: ['Windows', 'Xbox'],
    rating: 4.8,
    priceCents: 5999,
    discountPercent: 50,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 112.4,
    officialStoreUrl: 'https://forza.net/horizon',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_APEX,
    heroBanner: HERO_APEX,
    tags: ['Motorsport', 'Open World', 'Multiplayer', 'Simulation'],
    description:
      'Lead breathtaking expeditions across the vibrant and ever-evolving landscapes of Mexico with limitless driving action in hundreds of the world’s finest cars, dynamic seasonal storms, and online Horizon Arcade events.',
    downloadCount: 1190000,
  },
  {
    title: "Marvel's Spider-Man Remastered",
    subtitle: 'Be Greater across a Living Marvel New York',
    genre: 'Action',
    developer: 'Insomniac Games',
    publisher: 'PlayStation PC LLC',
    releaseDate: '2022-08-12',
    platforms: ['Windows', 'PlayStation'],
    rating: 4.9,
    priceCents: 5999,
    discountPercent: 35,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 75.0,
    officialStoreUrl: 'https://www.playstation.com/games/marvels-spider-man-remastered/',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_CYBER,
    heroBanner: HERO_CYBER,
    tags: ['Superhero', 'Open World', 'Action', 'Singleplayer'],
    description:
      'Play as an experienced Peter Parker fighting big crime and iconic villains in Marvel’s New York. Swing seamlessly through skyscrapers with ray-traced reflections and acrobatic combat improvisation.',
    downloadCount: 1340000,
  },
  {
    title: 'Red Dead Redemption 2',
    subtitle: 'Outlaws for Life on the Vanishing Frontier',
    genre: 'Open World',
    developer: 'Rockstar Games',
    publisher: 'Rockstar Games',
    releaseDate: '2019-11-05',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.9,
    priceCents: 5999,
    discountPercent: 60,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 150.0,
    officialStoreUrl: 'https://www.rockstargames.com/reddeadredemption2',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: COVER_FRONTIER,
    heroBanner: COVER_FRONTIER,
    tags: ['Western', 'Story Rich', 'Open World', 'Adventure'],
    description:
      'America, 1899. Arthur Morgan and the Van der Linde gang are outlaws on the run. With federal agents and bounty hunters massing on their heels, experience an unforgettable tale of loyalty across the heartland.',
    downloadCount: 2150000,
  },
  {
    title: 'Counter-Strike 2',
    subtitle: 'Precision Tactical Competitive FPS',
    genre: 'Shooting',
    developer: 'Valve',
    publisher: 'Valve',
    releaseDate: '2023-09-27',
    platforms: ['Windows', 'Linux'],
    rating: 4.7,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 36.2,
    officialStoreUrl: 'https://www.counter-strike.net/cs2',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: COVER_TACTICAL,
    heroBanner: COVER_TACTICAL,
    tags: ['Competitive', 'FPS', 'Esports', 'Multiplayer'],
    description:
      'Built on Source 2, Counter-Strike 2 delivers sub-tick precision, responsive volumetric smoke grenades, overhauled maps, and global Premier leaderboards.',
    downloadCount: 4250000,
  },
  {
    title: 'Valorant',
    subtitle: '5v5 Character-Based Tactical Shooter',
    genre: 'Shooting',
    developer: 'Riot Games',
    publisher: 'Riot Games',
    releaseDate: '2020-06-02',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.6,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 28.4,
    officialStoreUrl: 'https://playvalorant.com/',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: COVER_TACTICAL,
    heroBanner: HERO_CYBER,
    tags: ['Tactical', 'Esports', '5v5', 'Multiplayer'],
    description:
      'Blend sharp gunplay with unique agent abilities across 13-round tactical matches. Outsmart and outplay opponents on 128-tick servers worldwide.',
    downloadCount: 3680000,
  },
  {
    title: 'Grand Theft Auto V',
    subtitle: 'Los Santos & GTA Online',
    genre: 'Open World',
    developer: 'Rockstar North',
    publisher: 'Rockstar Games',
    releaseDate: '2015-04-14',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.8,
    priceCents: 2999,
    discountPercent: 50,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 110.0,
    officialStoreUrl: 'https://www.rockstargames.com/gta-v',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_CYBER,
    heroBanner: HERO_CYBER,
    tags: ['Open World', 'Crime', 'Multiplayer', 'Action'],
    description:
      'Switch seamlessly between Franklin, Michael, and Trevor in a sprawling satirical sun-soaked metropolis, plus dive into the ever-expanding world of GTA Online.',
    downloadCount: 5120000,
  },
  {
    title: 'Minecraft: Java & Bedrock Edition',
    subtitle: 'Create, Explore, Survive Together',
    genre: 'Survival',
    developer: 'Mojang Studios',
    publisher: 'Xbox Game Studios',
    releaseDate: '2011-11-18',
    platforms: ['Windows', 'Linux', 'macOS', 'PlayStation', 'Xbox', 'Mobile'],
    rating: 4.9,
    priceCents: 2999,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 4.2,
    officialStoreUrl: 'https://www.minecraft.net/',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: COVER_ORBITAL,
    heroBanner: COVER_ORBITAL,
    tags: ['Sandbox', 'Building', 'Co-op', 'Survival'],
    description:
      'Explore infinite procedurally generated worlds and build everything from cozy homesteads to grand redstone computers across cross-platform servers.',
    downloadCount: 6100000,
  },
  {
    title: 'Fortnite',
    subtitle: 'Battle Royale, Zero Build, LEGO & Festival',
    genre: 'Multiplayer',
    developer: 'Epic Games',
    publisher: 'Epic Games',
    releaseDate: '2017-07-21',
    platforms: ['Windows', 'PlayStation', 'Xbox', 'Mobile'],
    rating: 4.6,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    isFeatured: true,
    sizeGb: 48.0,
    officialStoreUrl: 'https://www.fortnite.com/',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: COVER_TACTICAL,
    heroBanner: HERO_CYBER,
    tags: ['Battle Royale', 'Cross-Play', 'Creative', 'Multiplayer'],
    description:
      'Drop onto the Island with friends in Battle Royale or Zero Build, build worlds in UEFN, or headline concerts in Fortnite Festival.',
    downloadCount: 4950000,
  },
  {
    title: 'PUBG: Battlegrounds',
    subtitle: 'Land, Loot, Survive — 100-Player Tactical Royale',
    genre: 'Shooting',
    developer: 'PUBG Studios',
    publisher: 'KRAFTON',
    releaseDate: '2017-12-21',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.5,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    sizeGb: 40.0,
    officialStoreUrl: 'https://pubg.com/',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: COVER_TACTICAL,
    heroBanner: COVER_TACTICAL,
    tags: ['Battle Royale', 'Survival', 'Tactical', 'Multiplayer'],
    description:
      'Parachute onto iconic 8x8 km maps including Erangel and Miramar, master authentic ballistics, and outlast 99 rivals to claim Chicken Dinner.',
    downloadCount: 3100000,
  },
  {
    title: 'Roblox',
    subtitle: 'Millions of User-Created Experiences',
    genre: 'Casual',
    developer: 'Roblox Corporation',
    publisher: 'Roblox Corporation',
    releaseDate: '2006-09-01',
    platforms: ['Windows', 'macOS', 'PlayStation', 'Xbox', 'Mobile'],
    rating: 4.5,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    sizeGb: 1.8,
    officialStoreUrl: 'https://www.roblox.com/',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: COVER_ORBITAL,
    heroBanner: COVER_ORBITAL,
    tags: ['UGC', 'Social', 'Sandbox', 'Multiplayer'],
    description:
      'Join millions of creators and players across adventure obbies, tycoons, roleplay towns, and competitive arenas built with Roblox Studio.',
    downloadCount: 5400000,
  },
  {
    title: 'Call of Duty: Modern Warfare III',
    subtitle: 'Campaign, Multiplayer & Open-World Zombies',
    genre: 'Shooting',
    developer: 'Sledgehammer Games',
    publisher: 'Activision',
    releaseDate: '2023-11-10',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.4,
    priceCents: 6999,
    discountPercent: 45,
    isFree: false,
    isOpenSource: false,
    sizeGb: 145.0,
    officialStoreUrl: 'https://www.callofduty.com/',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: COVER_TACTICAL,
    heroBanner: COVER_TACTICAL,
    tags: ['FPS', 'Multiplayer', 'Zombies', 'Action'],
    description:
      'Captain Price and Task Force 141 face off against ultranationalist threat Vladimir Makarov across cinematic operations and classic modernized multiplayer maps.',
    downloadCount: 2420000,
  },
  {
    title: 'EA SPORTS FC 25',
    subtitle: 'For the Club — 5v5 Rush & FC IQ',
    genre: 'Sports',
    developer: 'EA Vancouver',
    publisher: 'Electronic Arts',
    releaseDate: '2024-09-27',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.5,
    priceCents: 6999,
    discountPercent: 40,
    isFree: false,
    isOpenSource: false,
    sizeGb: 100.0,
    officialStoreUrl: 'https://www.ea.com/games/ea-sports-fc',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_APEX,
    heroBanner: HERO_APEX,
    tags: ['Football', 'Multiplayer', 'Simulation', 'Competitive'],
    description:
      'Experience tactical overhaul with FC IQ, team up with friends in fast-paced 5v5 Rush, and manage over 19,000 authentic footballers across 700+ clubs.',
    downloadCount: 1890000,
  },
  {
    title: 'Need for Speed Unbound',
    subtitle: 'Lakeshore Street Racing & High-Stakes Heat',
    genre: 'Racing',
    developer: 'Criterion Games',
    publisher: 'Electronic Arts',
    releaseDate: '2022-12-02',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.5,
    priceCents: 6999,
    discountPercent: 75,
    isFree: false,
    isOpenSource: false,
    sizeGb: 50.0,
    officialStoreUrl: 'https://www.ea.com/games/need-for-speed/need-for-speed-unbound',
    distributionLicense: 'Commercial Proprietary — Official Store Channel',
    coverArt: HERO_APEX,
    heroBanner: HERO_APEX,
    tags: ['Street Racing', 'Customization', 'Open World', 'Arcade'],
    description:
      'Race against time, outsmart the cops, and enter weekly qualifiers to reach The Grand, Lakeshore’s ultimate street racing challenge.',
    downloadCount: 980000,
  },
  {
    title: 'Asphalt Legends Unite',
    subtitle: 'Cross-Platform Arcade Hypercar Racing',
    genre: 'Racing',
    developer: 'Gameloft Barcelona',
    publisher: 'Gameloft',
    releaseDate: '2024-07-17',
    platforms: ['Windows', 'PlayStation', 'Xbox', 'Mobile'],
    rating: 4.5,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    sizeGb: 9.5,
    officialStoreUrl: 'https://asphaltlegendsunite.com/',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: HERO_APEX,
    heroBanner: HERO_APEX,
    tags: ['Arcade Racing', 'Cross-Play', 'Multiplayer', 'Free to Play'],
    description:
      'Spark your competitive soul across 250+ licensed hypercars with full cross-platform clubs, nitro shockwaves, and dynamic weather circuits.',
    downloadCount: 1640000,
  },
  {
    title: 'Free Fire MAX',
    subtitle: 'Ultra HD 10-Minute Survival Shooter',
    genre: 'Shooting',
    developer: '111dots Studio',
    publisher: 'Garena',
    releaseDate: '2021-09-28',
    platforms: ['Mobile', 'Windows'],
    rating: 4.4,
    priceCents: 0,
    isFree: true,
    isOpenSource: false,
    sizeGb: 2.6,
    officialStoreUrl: 'https://ff.garena.com/',
    distributionLicense: 'Free-to-Play Proprietary — Official Store Channel',
    coverArt: COVER_TACTICAL,
    heroBanner: COVER_TACTICAL,
    tags: ['Battle Royale', 'Squad', 'Fast-Paced', 'Free to Play'],
    description:
      'Fast-paced 50-player survival matches designed for rapid 10-minute squad engagements with Clash Squad 4v4 arenas and Craftland custom maps.',
    downloadCount: 2890000,
  },
  {
    title: 'Sakura Clash: Heartbeat Academy',
    subtitle: '2D Anime Fighting, Romantic Comedy & Visual Novel Arena',
    genre: 'Action',
    developer: 'Sakuragaoka Studio',
    publisher: 'MTP Original Arcade',
    releaseDate: '2026-12-16',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.9,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: true,
    isExclusive: true,
    sizeGb: 0.25,
    officialStoreUrl: 'https://mtp.games/play/sakura-clash',
    distributionLicense: 'MIT Open Arcade — Instant Browser Play & Verified Package',
    coverArt: '/src/assets/images/anime_sakura_cover_1797489187038.jpg',
    heroBanner: '/src/assets/images/anime_rooftop_hero_1797489184701.jpg',
    tags: ['Anime', 'Fighting', 'Romance', 'Comedy', 'Visual Novel'],
    description:
      'Spar across golden-hour academy rooftops, dodge stolen bento boxes, and trigger outrageous romantic-comedy plot twists in this playable 2D anime arena brawler!\n\nINTERACTIVE ROMANCE & COMEDY CHAPTERS\nEvery bout opens with high-stakes anime clubroom shenanigans. Catch flying homemade bentos, expose your rival’s secret shojo manga stash, or talk trash about the dojo budget to raise your Heart Affection Meter and unlock passive combat buffs.\n\n60FPS ANIME ARENA COMBAT\nChoose between Hana Sakuragi, Ren Kurosawa, and Sora Tachibana in Best-of-3 martial arts duels featuring squash-and-stretch animation, directional hitstop, guard breaking, cherry blossom VFX, and signature Heartbreaker Finishers.\n\nMULTIPLE BRANCHING ENDINGS\nUnlock the True Romance Rooftop Confession, Comedy Chaos Bento Champion, Tsundere Taiyaki Rematch, or Tatami Mop Duty endings right inside your browser.',
    downloadCount: 3950000,
  },
  {
    title: 'SpliceDex 3D: Chimera Arena',
    subtitle: '3D Monster Collector, 30 Superpower Characters & DNA Splicing RPG',
    genre: 'RPG',
    developer: 'Chimera Forge 3D',
    publisher: 'MTP Original Arcade',
    releaseDate: '2026-12-17',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.9,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: true,
    isExclusive: true,
    sizeGb: 0.38,
    officialStoreUrl: 'https://mtp.games/play/splicedex-3d',
    distributionLicense: 'MIT Open 3D Arcade — Instant WebGL Browser Play',
    coverArt: '/src/assets/images/splicedex_hero_cover_1797490713540.jpg',
    heroBanner: '/src/assets/images/splicedex_hero_cover_1797490713540.jpg',
    tags: ['3D', 'Monster Collector', 'Creature Splicing', 'Superpowers', 'RPG'],
    description:
      'Collect 30 superpower creatures across 6 elemental classes, splice any pair in a live 3D DNA Fusion Lab, and battle across the floating Sky Sanctuary!\n\n30 UNIQUE SUPERPOWER CHARACTERS\nEncounter and capture Ignis Rex, Frostlynx, Thundrake, Jadehorn, Eclipseon, Celestigon, and 24 more original species spanning Pyro, Cryo, Volt, Terra, Void, and Aero powers—each crafted with custom multi-part 3D anatomy and signature abilities.\n\nLIVE 3D DNA SPLICING LAB\nCombine any two unlocked characters to fuse body cores, wings, crests, tails, dual-element palettes, and a 4-move superpower loadout crowned by an Overdrive Chimera Finisher.\n\nREAL-TIME 3D BATTLE & CAPTURE CUBES\nUnleash kinetic projectiles, crystalline shields, and sanctuary heals in Three.js WebGL combat, then weaken wild chimeras to launch Capture Cubes and complete your 30/30 SpliceDex.',
    downloadCount: 4180000,
  },
  // AUTHORIZED OPEN-SOURCE / FREELY DISTRIBUTABLE TITLES FOR DIRECT MTP LAUNCHER INSTALL
  {
    title: '0 A.D. Empires Ascendant',
    subtitle: 'Historical Open-Source Real-Time Strategy',
    genre: 'Strategy',
    developer: 'Wildfire Games',
    publisher: 'Wildfire Games (Open Source)',
    releaseDate: '2024-04-12',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.8,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: true,
    sizeGb: 3.1,
    officialStoreUrl: 'https://play0ad.com/',
    distributionLicense: 'GNU GPLv2+ & CC-BY-SA 3.0 — Authorized Direct Install',
    coverArt: HERO_CITADEL,
    heroBanner: HERO_CITADEL,
    tags: ['RTS', 'Historical', 'Open Source', 'Multiplayer'],
    description:
      'Command 13 historically researched ancient civilizations from 500 B.C. to 1 B.C. Build fortified cities, raise citizen-soldiers, and battle online via verified MTP Launcher packages.',
    downloadCount: 685000,
  },
  {
    title: 'Veloren',
    subtitle: 'Multiplayer Voxel Action RPG Built in Rust',
    genre: 'RPG',
    developer: 'Veloren Contributors',
    publisher: 'Veloren Open Collective',
    releaseDate: '2024-09-01',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.7,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: true,
    sizeGb: 1.4,
    officialStoreUrl: 'https://veloren.net/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Install',
    coverArt: COVER_FRONTIER,
    heroBanner: HERO_CITADEL,
    tags: ['Voxel', 'Open World', 'Open Source', 'Co-op'],
    description:
      'Gliding over procedural mountain ranges, raiding airships, and crafting legendary weapons in a thriving open-source multiplayer voxel RPG.',
    downloadCount: 540000,
  },
  {
    title: 'Mindustry',
    subtitle: 'Hybrid Tower-Defense & Factory Automation Sandbox',
    genre: 'Strategy',
    developer: 'Anuken',
    publisher: 'Anuken (Open Source)',
    releaseDate: '2024-05-19',
    platforms: ['Windows', 'Linux', 'macOS', 'Mobile'],
    rating: 4.9,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: true,
    sizeGb: 0.45,
    officialStoreUrl: 'https://mindustrygame.github.io/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Install',
    coverArt: COVER_ORBITAL,
    heroBanner: COVER_ORBITAL,
    tags: ['Automation', 'Tower Defense', 'Open Source', 'Co-op'],
    description:
      'Build intricate conveyor supply chains to feed ammunition into defensive turrets, produce autonomous combat units, and conquer planetary sectors on Serpulo and Erekir.',
    downloadCount: 890000,
  },
  {
    title: 'Xonotic',
    subtitle: 'High-Speed Arena First-Person Shooter',
    genre: 'Shooting',
    developer: 'Team Xonotic',
    publisher: 'Xonotic Community',
    releaseDate: '2023-06-20',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.7,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 1.2,
    officialStoreUrl: 'https://xonotic.org/',
    distributionLicense: 'GNU GPLv3+ — Authorized Direct Install',
    coverArt: COVER_TACTICAL,
    heroBanner: HERO_CYBER,
    tags: ['Arena FPS', 'Fast-Paced', 'Open Source', 'Competitive'],
    description:
      'Addictive arena-style FPS with crisp bunny-hopping physics, 18 distinct game modes, and a wide array of dual-fire sci-fi weaponry.',
    downloadCount: 412000,
  },
  {
    title: 'SuperTuxKart',
    subtitle: '3D Open-Source Arcade Kart Racer',
    genre: 'Racing',
    developer: 'SuperTuxKart Team',
    publisher: 'SuperTuxKart Community',
    releaseDate: '2024-01-18',
    platforms: ['Windows', 'Linux', 'macOS', 'Mobile'],
    rating: 4.6,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.72,
    officialStoreUrl: 'https://supertuxkart.net/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Install',
    coverArt: HERO_APEX,
    heroBanner: HERO_APEX,
    tags: ['Kart Racing', 'Split-Screen', 'Open Source', 'Family'],
    description:
      'Drift across 20+ colorful circuits, battle in Capture the Flag arenas, and compete in online ranked kart tournaments with zero microtransactions.',
    downloadCount: 515000,
  },
  {
    title: 'OpenTTD',
    subtitle: 'Open-Source Transport Empire Simulation',
    genre: 'Simulation',
    developer: 'OpenTTD Team',
    publisher: 'OpenTTD Community',
    releaseDate: '2024-08-14',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.9,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.18,
    officialStoreUrl: 'https://www.openttd.org/',
    distributionLicense: 'GNU GPLv2 — Authorized Direct Install',
    coverArt: COVER_ORBITAL,
    heroBanner: HERO_CYBER,
    tags: ['Tycoon', 'Trains', 'Open Source', 'Multiplayer'],
    description:
      'Construct sprawling rail, road, air, and maritime logistics networks for up to 255 concurrent players in one of the deepest transport sims ever built.',
    downloadCount: 730000,
  },
  {
    title: 'Beyond All Reason',
    subtitle: 'Massive-Scale Real-Time Strategy Warfare',
    genre: 'Strategy',
    developer: 'BAR Team',
    publisher: 'Beyond All Reason Foundation',
    releaseDate: '2024-10-05',
    platforms: ['Windows', 'Linux'],
    rating: 4.9,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    isExclusive: true,
    sizeGb: 2.8,
    officialStoreUrl: 'https://www.beyondallreason.info/',
    distributionLicense: 'GNU GPLv2 / Open Source — Authorized Direct Install',
    coverArt: COVER_ORBITAL,
    heroBanner: HERO_CYBER,
    tags: ['RTS', 'Sci-Fi', 'Open Source', '8v8'],
    description:
      'Command thousands of simulated ballistic units across destructible terrain in epic 8v8 or 40v40 sci-fi RTS battles powered by the Recoil engine.',
    downloadCount: 620000,
  },
  {
    title: 'Luanti (Minetest)',
    subtitle: 'Open-Source Voxel Game Creation Engine',
    genre: 'Educational',
    developer: 'Luanti Core Team',
    publisher: 'Luanti Community',
    releaseDate: '2024-11-10',
    platforms: ['Windows', 'Linux', 'macOS', 'Mobile'],
    rating: 4.7,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.14,
    officialStoreUrl: 'https://www.luanti.org/',
    distributionLicense: 'GNU LGPLv2.1+ — Authorized Direct Install',
    coverArt: COVER_FRONTIER,
    heroBanner: COVER_FRONTIER,
    tags: ['Voxel', 'Lua Modding', 'Educational', 'Open Source'],
    description:
      'Build, script in Lua, and explore infinite voxel worlds with built-in ContentDB access to hundreds of community games and classroom worlds.',
    downloadCount: 488000,
  },
  {
    title: 'Shattered Pixel Dungeon',
    subtitle: 'Tactical Turn-Based Roguelike Dungeon Crawler',
    genre: 'Indie',
    developer: 'Evan Debenham',
    publisher: 'Shattered Pixel',
    releaseDate: '2024-07-02',
    platforms: ['Windows', 'Linux', 'macOS', 'Mobile'],
    rating: 4.9,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.12,
    officialStoreUrl: 'https://shatteredpixel.com/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Install',
    coverArt: HERO_CITADEL,
    heroBanner: HERO_CITADEL,
    tags: ['Roguelike', 'Turn-Based', 'Indie', 'Open Source'],
    description:
      'Descend into procedurally generated dungeon floors with five unique hero classes, deep alchemy crafting, and endlessly replayable tactical encounters.',
    downloadCount: 560000,
  },
  {
    title: 'Battle for Wesnoth',
    subtitle: 'Turn-Based High Fantasy Tactical Strategy',
    genre: 'Strategy',
    developer: 'Wesnoth Development Team',
    publisher: 'Wesnoth Community',
    releaseDate: '2024-03-22',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.8,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.68,
    officialStoreUrl: 'https://www.wesnoth.org/',
    distributionLicense: 'GNU GPLv2+ — Authorized Direct Install',
    coverArt: HERO_CITADEL,
    heroBanner: HERO_CITADEL,
    tags: ['Hex Strategy', 'Fantasy', 'Open Source', 'Campaigns'],
    description:
      'Lead armies of elves, dwarves, humans, and orcs through 17 full-length narrative campaigns with hex terrain tactics and day/night alignment shifts.',
    downloadCount: 495000,
  },
  {
    title: 'Warzone 2100',
    subtitle: 'Post-Apocalyptic 3D Real-Time Strategy',
    genre: 'Strategy',
    developer: 'Warzone 2100 Project',
    publisher: 'Warzone 2100 Community',
    releaseDate: '2024-05-01',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.7,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.42,
    officialStoreUrl: 'https://wz2100.net/',
    distributionLicense: 'GNU GPLv2+ — Authorized Direct Install',
    coverArt: COVER_TACTICAL,
    heroBanner: COVER_TACTICAL,
    tags: ['RTS', 'Unit Designer', 'Open Source', 'Sci-Fi'],
    description:
      'Research over 400 technologies and assemble custom chassis, propulsion, and weapon combinations to rebuild civilization after the Collapse.',
    downloadCount: 382000,
  },
  {
    title: 'Endless Sky',
    subtitle: '2D Space Trading & Fleet Combat Exploration',
    genre: 'Adventure',
    developer: 'Endless Sky Contributors',
    publisher: 'Endless Sky Community',
    releaseDate: '2024-08-29',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.8,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.28,
    officialStoreUrl: 'https://endless-sky.github.io/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Install',
    coverArt: COVER_ORBITAL,
    heroBanner: COVER_ORBITAL,
    tags: ['Space Sim', 'Trading', 'Open Source', 'Story Rich'],
    description:
      'Chart hundreds of star systems, upgrade from a humble shuttle to a dreadnought armada, and navigate interstellar faction conflicts.',
    downloadCount: 356000,
  },
  {
    title: 'OpenRA',
    subtitle: 'Modernized Classic Command & Strategy Engine',
    genre: 'Strategy',
    developer: 'OpenRA Developers',
    publisher: 'OpenRA Community',
    releaseDate: '2024-02-14',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.8,
    priceCents: 0,
    isFree: true,
    isOpenSource: true,
    sizeGb: 0.35,
    officialStoreUrl: 'https://www.openra.net/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Install',
    coverArt: COVER_TACTICAL,
    heroBanner: HERO_CYBER,
    tags: ['Classic RTS', 'Multiplayer', 'Open Source', 'Modding'],
    description:
      'Rebuilt classic real-time strategy engine featuring modern matchmaking, replay analysis, fog-of-war, and crisp high-DPI battlefield control.',
    downloadCount: 445000,
  },
];

// Additional 175 authentic curated titles across all 17 genres to exceed 200 catalogue entries
const CATALOGUE_MATRIX: Array<{
  title: string;
  genre: string;
  developer: string;
  publisher: string;
  year: string;
  priceCents: number;
  isFree: boolean;
  isOpenSource?: boolean;
  isUpcoming?: boolean;
  isExclusive?: boolean;
  sizeGb: number;
  rating: number;
  storeUrl: string;
  tags: string[];
}> = [
  // ACTION (14)
  { title: 'Sekiro: Shadows Die Twice', genre: 'Action', developer: 'FromSoftware', publisher: 'Activision', year: '2019-03-22', priceCents: 5999, isFree: false, sizeGb: 25, rating: 4.9, storeUrl: 'https://www.sekirothegame.com/', tags: ['Precision Combat', 'Samurai', 'Singleplayer'] },
  { title: 'God of War Ragnarök', genre: 'Action', developer: 'Santa Monica Studio', publisher: 'PlayStation PC LLC', year: '2024-09-19', priceCents: 5999, isFree: false, sizeGb: 175, rating: 4.9, storeUrl: 'https://www.playstation.com/games/god-of-war-ragnarok/', tags: ['Mythology', 'Story Rich', 'Combat'] },
  { title: 'Ghost of Tsushima DIRECTOR’S CUT', genre: 'Action', developer: 'Sucker Punch', publisher: 'PlayStation PC LLC', year: '2024-05-16', priceCents: 5999, isFree: false, sizeGb: 75, rating: 4.9, storeUrl: 'https://www.playstation.com/games/ghost-of-tsushima/', tags: ['Samurai', 'Open World', 'Stealth'] },
  { title: 'Devil May Cry 5', genre: 'Action', developer: 'Capcom', publisher: 'Capcom', year: '2019-03-08', priceCents: 2999, isFree: false, sizeGb: 35, rating: 4.8, storeUrl: 'https://www.devilmaycry5.com/', tags: ['Hack & Slash', 'Stylish Action', 'Soundtrack'] },
  { title: 'Hades II', genre: 'Action', developer: 'Supergiant Games', publisher: 'Supergiant Games', year: '2025-05-06', priceCents: 2999, isFree: false, sizeGb: 10, rating: 4.9, storeUrl: 'https://www.supergiantgames.com/games/hades-ii/', tags: ['Roguelike', 'Mythology', 'Indie'] },
  { title: 'Sifu', genre: 'Action', developer: 'Sloclap', publisher: 'Sloclap', year: '2022-02-08', priceCents: 3999, isFree: false, sizeGb: 22, rating: 4.7, storeUrl: 'https://www.sifugame.com/', tags: ['Martial Arts', 'Precision Combat', 'Indie'] },
  { title: 'Armored Core VI: Fires of Rubicon', genre: 'Action', developer: 'FromSoftware', publisher: 'Bandai Namco', year: '2023-08-25', priceCents: 5999, isFree: false, sizeGb: 60, rating: 4.8, storeUrl: 'https://en.bandainamcoent.eu/armored-core/armored-core-vi-fires-of-rubicon', tags: ['Mecha', 'Customization', 'Fast-Paced'] },
  { title: 'Batman: Arkham Knight', genre: 'Action', developer: 'Rocksteady Studios', publisher: 'Warner Bros. Games', year: '2015-06-23', priceCents: 1999, isFree: false, sizeGb: 55, rating: 4.8, storeUrl: 'https://www.warnerbrosgames.com/', tags: ['Superhero', 'Stealth', 'Open World'] },
  { title: 'Hi-Fi RUSH', genre: 'Action', developer: 'Tango Gameworks', publisher: 'KRAFTON', year: '2023-01-25', priceCents: 2999, isFree: false, sizeGb: 20, rating: 4.9, storeUrl: 'https://bethesda.net/game/hifirush', tags: ['Rhythm Action', 'Stylized', 'Soundtrack'] },
  { title: 'Control Ultimate Edition', genre: 'Action', developer: 'Remedy Entertainment', publisher: '505 Games', year: '2020-08-27', priceCents: 3999, isFree: false, sizeGb: 42, rating: 4.7, storeUrl: 'https://controlgame.com/', tags: ['Supernatural', 'Third-Person', 'Story Rich'] },
  { title: 'Black Myth: Wukong', genre: 'Action', developer: 'Game Science', publisher: 'Game Science', year: '2024-08-20', priceCents: 5999, isFree: false, sizeGb: 130, rating: 4.9, storeUrl: 'https://www.heishenhua.com/', tags: ['Action RPG', 'Mythology', 'Boss Rush'] },
  { title: 'Warframe', genre: 'Action', developer: 'Digital Extremes', publisher: 'Digital Extremes', year: '2013-03-25', priceCents: 0, isFree: true, sizeGb: 45, rating: 4.8, storeUrl: 'https://www.warframe.com/', tags: ['Co-op', 'Sci-Fi', 'Free to Play'] },
  { title: 'Ghostrunner 2', genre: 'Action', developer: 'One More Level', publisher: '505 Games', year: '2023-10-26', priceCents: 3999, isFree: false, sizeGb: 65, rating: 4.6, storeUrl: 'https://ghostrunnergame.com/', tags: ['Parkour', 'Cyberpunk', 'Fast-Paced'] },
  { title: 'Crimson Vanguard: Eclipse', genre: 'Action', developer: 'MTP Studio Labs', publisher: 'MTP Games Publishing', year: '2027-02-18', priceCents: 4999, isFree: false, isUpcoming: true, isExclusive: true, sizeGb: 58, rating: 4.8, storeUrl: 'https://mtp.games/store', tags: ['Upcoming', 'Co-op', 'Tactical Action'] },

  // ADVENTURE (11)
  { title: 'Uncharted: Legacy of Thieves Collection', genre: 'Adventure', developer: 'Naughty Dog', publisher: 'PlayStation PC LLC', year: '2022-10-19', priceCents: 4999, isFree: false, sizeGb: 126, rating: 4.8, storeUrl: 'https://www.playstation.com/games/uncharted-legacy-of-thieves-collection/', tags: ['Cinematic', 'Treasure Hunt', 'Story Rich'] },
  { title: 'A Plague Tale: Requiem', genre: 'Adventure', developer: 'Asobo Studio', publisher: 'Focus Entertainment', year: '2022-10-18', priceCents: 4999, isFree: false, sizeGb: 55, rating: 4.8, storeUrl: 'https://www.focus-entmt.com/en/games/a-plague-tale-requiem', tags: ['Narrative', 'Stealth', 'Atmospheric'] },
  { title: 'It Takes Two', genre: 'Adventure', developer: 'Hazelight Studios', publisher: 'Electronic Arts', year: '2021-03-26', priceCents: 3999, isFree: false, sizeGb: 50, rating: 4.9, storeUrl: 'https://www.ea.com/games/it-takes-two', tags: ['Co-op', 'Split-Screen', 'Puzzle Platformer'] },
  { title: 'Firewatch', genre: 'Adventure', developer: 'Campo Santo', publisher: 'Panic', year: '2016-02-09', priceCents: 1999, isFree: false, sizeGb: 4, rating: 4.7, storeUrl: 'https://www.firewatchgame.com/', tags: ['Mystery', 'Narrative', 'First-Person'] },
  { title: 'Outer Wilds', genre: 'Adventure', developer: 'Mobius Digital', publisher: 'Annapurna Interactive', year: '2019-05-28', priceCents: 2499, isFree: false, sizeGb: 8, rating: 4.9, storeUrl: 'https://www.mobiusdigitalgames.com/outer-wilds.html', tags: ['Space Exploration', 'Mystery', 'Time Loop'] },
  { title: 'Stray', genre: 'Adventure', developer: 'BlueTwelve Studio', publisher: 'Annapurna Interactive', year: '2022-07-19', priceCents: 2999, isFree: false, sizeGb: 10, rating: 4.8, storeUrl: 'https://stray.game/', tags: ['Cyberpunk', 'Exploration', 'Indie'] },
  { title: 'Shadow of the Tomb Raider', genre: 'Adventure', developer: 'Eidos-Montréal', publisher: 'Crystal Dynamics', year: '2018-09-14', priceCents: 3999, isFree: false, sizeGb: 40, rating: 4.6, storeUrl: 'https://www.tombraider.com/', tags: ['Action Adventure', 'Puzzles', 'Exploration'] },
  { title: 'Life is Strange: True Colors', genre: 'Adventure', developer: 'Deck Nine', publisher: 'Square Enix', year: '2021-09-10', priceCents: 5999, isFree: false, sizeGb: 30, rating: 4.6, storeUrl: 'https://lifeisstrange.square-enix-games.com/', tags: ['Choices Matter', 'Story Rich', 'Mystery'] },
  { title: 'Indiana Jones and the Great Circle', genre: 'Adventure', developer: 'MachineGames', publisher: 'Bethesda Softworks', year: '2024-12-09', priceCents: 6999, isFree: false, sizeGb: 120, rating: 4.8, storeUrl: 'https://indianajones.bethesda.net/', tags: ['First-Person', 'Puzzles', 'Cinematic'] },
  { title: 'Pioneer Space Sim', genre: 'Adventure', developer: 'Pioneer Team', publisher: 'Open Source Community', year: '2024-06-10', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.65, rating: 4.5, storeUrl: 'https://pioneerspacesim.net/', tags: ['Space Exploration', 'Open Source', 'Simulation'] },
  { title: 'Chronicles of Solis', genre: 'Adventure', developer: 'Aether Forge', publisher: 'MTP Games Publishing', year: '2027-04-22', priceCents: 3999, isFree: false, isUpcoming: true, sizeGb: 34, rating: 4.7, storeUrl: 'https://mtp.games/store', tags: ['Upcoming', 'Exploration', 'Atmospheric'] },

  // RACING (10)
  { title: 'Assetto Corsa Competizione', genre: 'Racing', developer: 'KUNOS Simulazioni', publisher: '505 Games', year: '2019-05-29', priceCents: 3999, isFree: false, sizeGb: 50, rating: 4.8, storeUrl: 'https://assettocorsa.gg/', tags: ['Sim Racing', 'GT3', 'Multiplayer'] },
  { title: 'F1 24', genre: 'Racing', developer: 'Codemasters', publisher: 'Electronic Arts', year: '2024-05-31', priceCents: 6999, isFree: false, sizeGb: 100, rating: 4.5, storeUrl: 'https://www.ea.com/games/f1/f1-24', tags: ['Formula 1', 'Motorsport', 'Career'] },
  { title: 'Dirt Rally 2.0', genre: 'Racing', developer: 'Codemasters', publisher: 'Electronic Arts', year: '2019-02-26', priceCents: 1999, isFree: false, sizeGb: 100, rating: 4.8, storeUrl: 'https://www.ea.com/games/ea-sports-wrc', tags: ['Rally', 'Sim Racing', 'Off-Road'] },
  { title: 'BeamNG.drive', genre: 'Racing', developer: 'BeamNG', publisher: 'BeamNG', year: '2015-05-29', priceCents: 2499, isFree: false, sizeGb: 45, rating: 4.9, storeUrl: 'https://www.beamng.com/', tags: ['Soft-Body Physics', 'Sandbox', 'Simulation'] },
  { title: 'The Crew Motorfest', genre: 'Racing', developer: 'Ivory Tower', publisher: 'Ubisoft', year: '2023-09-14', priceCents: 6999, isFree: false, sizeGb: 45, rating: 4.5, storeUrl: 'https://www.ubisoft.com/game/the-crew/motorfest', tags: ['Open World', 'Arcade', 'Multiplayer'] },
  { title: 'Need for Speed Heat', genre: 'Racing', developer: 'Ghost Games', publisher: 'Electronic Arts', year: '2019-11-08', priceCents: 5999, isFree: false, sizeGb: 50, rating: 4.6, storeUrl: 'https://www.ea.com/games/need-for-speed/need-for-speed-heat', tags: ['Street Racing', 'Night Races', 'Customization'] },
  { title: 'Trackmania', genre: 'Racing', developer: 'Ubisoft Nadeo', publisher: 'Ubisoft', year: '2020-07-01', priceCents: 0, isFree: true, sizeGb: 5, rating: 4.6, storeUrl: 'https://www.trackmania.com/', tags: ['Time Attack', 'Track Editor', 'Free to Play'] },
  { title: 'Wreckfest', genre: 'Racing', developer: 'Bugbear', publisher: 'THQ Nordic', year: '2018-06-14', priceCents: 2999, isFree: false, sizeGb: 32, rating: 4.7, storeUrl: 'https://www.wreckfestgame.com/', tags: ['Demolition', 'Physics', 'Multiplayer'] },
  { title: 'TORCS Open Racing', genre: 'Racing', developer: 'TORCS Project', publisher: 'Open Source Community', year: '2023-05-12', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.45, rating: 4.4, storeUrl: 'https://sourceforge.net/projects/torcs/', tags: ['Open Source', 'Telemetry', 'Sim Racing'] },
  { title: 'Apex Drift: Nightline', genre: 'Racing', developer: 'Velocity Lab', publisher: 'MTP Games Publishing', year: '2027-03-14', priceCents: 3999, isFree: false, isUpcoming: true, sizeGb: 42, rating: 4.7, storeUrl: 'https://mtp.games/store', tags: ['Upcoming', 'Touge', 'Drift'] },

  // SPORTS (9)
  { title: 'Rocket League', genre: 'Sports', developer: 'Psyonix', publisher: 'Epic Games', year: '2015-07-07', priceCents: 0, isFree: true, sizeGb: 24, rating: 4.8, storeUrl: 'https://www.rocketleague.com/', tags: ['Vehicular Soccer', 'Esports', 'Free to Play'] },
  { title: 'NBA 2K25', genre: 'Sports', developer: 'Visual Concepts', publisher: '2K', year: '2024-09-06', priceCents: 6999, isFree: false, sizeGb: 150, rating: 4.3, storeUrl: 'https://nba.2k.com/', tags: ['Basketball', 'Multiplayer', 'Career'] },
  { title: 'Football Manager 2024', genre: 'Sports', developer: 'Sports Interactive', publisher: 'SEGA', year: '2023-11-06', priceCents: 5999, isFree: false, sizeGb: 7, rating: 4.8, storeUrl: 'https://www.footballmanager.com/', tags: ['Management', 'Tactics', 'Simulation'] },
  { title: 'eFootball', genre: 'Sports', developer: 'KONAMI', publisher: 'KONAMI', year: '2021-09-30', priceCents: 0, isFree: true, sizeGb: 55, rating: 4.2, storeUrl: 'https://www.konami.com/efootball/', tags: ['Football', 'Cross-Play', 'Free to Play'] },
  { title: 'Riders Republic', genre: 'Sports', developer: 'Ubisoft Annecy', publisher: 'Ubisoft', year: '2021-10-28', priceCents: 3999, isFree: false, sizeGb: 25, rating: 4.5, storeUrl: 'https://www.ubisoft.com/game/riders-republic', tags: ['Extreme Sports', 'Open World', 'Multiplayer'] },
  { title: 'TopSpin 2K25', genre: 'Sports', developer: 'Hangar 13', publisher: '2K', year: '2024-04-26', priceCents: 5999, isFree: false, sizeGb: 30, rating: 4.3, storeUrl: 'https://topspin.2k.com/', tags: ['Tennis', 'Career', 'Multiplayer'] },
  { title: 'PGA TOUR 2K23', genre: 'Sports', developer: 'HB Studios', publisher: '2K', year: '2022-10-14', priceCents: 5999, isFree: false, sizeGb: 16, rating: 4.4, storeUrl: 'https://pgatour.2k.com/', tags: ['Golf', 'Course Designer', 'Simulation'] },
  { title: 'Madden NFL 25', genre: 'Sports', developer: 'EA Orlando', publisher: 'Electronic Arts', year: '2024-08-16', priceCents: 6999, isFree: false, sizeGb: 65, rating: 4.2, storeUrl: 'https://www.ea.com/games/madden-nfl', tags: ['American Football', 'Franchise', 'Multiplayer'] },
  { title: 'Cricket 24', genre: 'Sports', developer: 'Big Ant Studios', publisher: 'Nacon', year: '2023-10-05', priceCents: 4999, isFree: false, sizeGb: 55, rating: 4.3, storeUrl: 'https://www.bigant.com/', tags: ['Cricket', 'Career', 'Multiplayer'] },

  // SIMULATION (11)
  { title: 'Microsoft Flight Simulator 2024', genre: 'Simulation', developer: 'Asobo Studio', publisher: 'Xbox Game Studios', year: '2024-11-19', priceCents: 6999, isFree: false, sizeGb: 50, rating: 4.7, storeUrl: 'https://www.flightsimulator.com/', tags: ['Aviation', 'Photorealism', 'Cloud Stream'] },
  { title: 'Euro Truck Simulator 2', genre: 'Simulation', developer: 'SCS Software', publisher: 'SCS Software', year: '2012-10-18', priceCents: 1999, isFree: false, sizeGb: 25, rating: 4.9, storeUrl: 'https://eurotrucksimulator2.com/', tags: ['Driving', 'Relaxing', 'Logistics'] },
  { title: 'Cities: Skylines II', genre: 'Simulation', developer: 'Colossal Order', publisher: 'Paradox Interactive', year: '2023-10-24', priceCents: 4999, isFree: false, sizeGb: 60, rating: 4.3, storeUrl: 'https://www.paradoxinteractive.com/games/cities-skylines-ii/about', tags: ['City Builder', 'Economy', 'Sandbox'] },
  { title: 'Stardew Valley', genre: 'Simulation', developer: 'ConcernedApe', publisher: 'ConcernedApe', year: '2016-02-26', priceCents: 1499, isFree: false, sizeGb: 0.5, rating: 4.9, storeUrl: 'https://www.stardewvalley.net/', tags: ['Farming', 'Co-op', 'Pixel Art', 'Indie'] },
  { title: 'The Sims 4', genre: 'Simulation', developer: 'Maxis', publisher: 'Electronic Arts', year: '2014-09-02', priceCents: 0, isFree: true, sizeGb: 26, rating: 4.5, storeUrl: 'https://www.ea.com/games/the-sims/the-sims-4', tags: ['Life Sim', 'Building', 'Free to Play'] },
  { title: 'Farming Simulator 25', genre: 'Simulation', developer: 'GIANTS Software', publisher: 'GIANTS Software', year: '2024-11-12', priceCents: 4999, isFree: false, sizeGb: 45, rating: 4.6, storeUrl: 'https://www.farming-simulator.com/', tags: ['Agriculture', 'Co-op', 'Machinery'] },
  { title: 'Factorio', genre: 'Simulation', developer: 'Wube Software', publisher: 'Wube Software', year: '2020-08-14', priceCents: 3500, isFree: false, sizeGb: 5, rating: 4.9, storeUrl: 'https://www.factorio.com/', tags: ['Automation', 'Base Building', 'Multiplayer'] },
  { title: 'Satisfactory', genre: 'Simulation', developer: 'Coffee Stain Studios', publisher: 'Coffee Stain Publishing', year: '2024-09-10', priceCents: 3999, isFree: false, sizeGb: 25, rating: 4.9, storeUrl: 'https://www.satisfactorygame.com/', tags: ['First-Person', 'Factory', 'Co-op'] },
  { title: 'FlightGear Flight Simulator', genre: 'Simulation', developer: 'FlightGear Project', publisher: 'Open Source Community', year: '2024-03-11', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 2.1, rating: 4.6, storeUrl: 'https://www.flightgear.org/', tags: ['Open Source', 'Aviation', 'Realism'] },
  { title: 'Planet Coaster 2', genre: 'Simulation', developer: 'Frontier Developments', publisher: 'Frontier Developments', year: '2024-11-06', priceCents: 4999, isFree: false, sizeGb: 25, rating: 4.5, storeUrl: 'https://www.planetcoaster.com/', tags: ['Theme Park', 'Creative', 'Management'] },
  { title: 'Orbital Yard: Logistics', genre: 'Simulation', developer: 'Helios Works', publisher: 'MTP Games Publishing', year: '2027-05-08', priceCents: 2999, isFree: false, isUpcoming: true, sizeGb: 18, rating: 4.7, storeUrl: 'https://mtp.games/store', tags: ['Upcoming', 'Space Station', 'Automation'] },

  // STRATEGY (12)
  { title: 'Sid Meier’s Civilization VI', genre: 'Strategy', developer: 'Firaxis Games', publisher: '2K', year: '2016-10-21', priceCents: 5999, isFree: false, sizeGb: 23, rating: 4.8, storeUrl: 'https://civilization.2k.com/', tags: ['4X', 'Turn-Based', 'Historical'] },
  { title: 'Age of Empires IV', genre: 'Strategy', developer: 'Relic Entertainment', publisher: 'Xbox Game Studios', year: '2021-10-28', priceCents: 3999, isFree: false, sizeGb: 50, rating: 4.7, storeUrl: 'https://www.ageofempires.com/', tags: ['RTS', 'Historical', 'Multiplayer'] },
  { title: 'Stellaris', genre: 'Strategy', developer: 'Paradox Development Studio', publisher: 'Paradox Interactive', year: '2016-05-09', priceCents: 3999, isFree: false, sizeGb: 10, rating: 4.8, storeUrl: 'https://www.paradoxinteractive.com/games/stellaris/about', tags: ['Grand Strategy', 'Sci-Fi', '4X'] },
  { title: 'Total War: WARHAMMER III', genre: 'Strategy', developer: 'Creative Assembly', publisher: 'SEGA', year: '2022-02-17', priceCents: 5999, isFree: false, sizeGb: 120, rating: 4.6, storeUrl: 'https://www.totalwar.com/', tags: ['Grand Strategy', 'Real-Time Battles', 'Fantasy'] },
  { title: 'Crusader Kings III', genre: 'Strategy', developer: 'Paradox Development Studio', publisher: 'Paradox Interactive', year: '2020-09-01', priceCents: 4999, isFree: false, sizeGb: 8, rating: 4.9, storeUrl: 'https://www.crusaderkings.com/', tags: ['Dynasty', 'Grand Strategy', 'RPG'] },
  { title: 'XCOM 2', genre: 'Strategy', developer: 'Firaxis Games', publisher: '2K', year: '2016-02-05', priceCents: 5999, isFree: false, sizeGb: 45, rating: 4.8, storeUrl: 'https://xcom.com/', tags: ['Turn-Based Tactics', 'Sci-Fi', 'Moddable'] },
  { title: 'StarCraft II', genre: 'Strategy', developer: 'Blizzard Entertainment', publisher: 'Blizzard Entertainment', year: '2010-07-27', priceCents: 0, isFree: true, sizeGb: 30, rating: 4.8, storeUrl: 'https://starcraft2.blizzard.com/', tags: ['RTS', 'Esports', 'Free to Play'] },
  { title: 'Frostpunk 2', genre: 'Strategy', developer: '11 bit studios', publisher: '11 bit studios', year: '2024-09-20', priceCents: 4499, isFree: false, sizeGb: 30, rating: 4.6, storeUrl: 'https://www.frostpunk2.com/', tags: ['City Survival', 'Society', 'Post-Apocalyptic'] },
  { title: 'Widelands', genre: 'Strategy', developer: 'Widelands Team', publisher: 'Open Source Community', year: '2024-04-04', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.48, rating: 4.6, storeUrl: 'https://www.widelands.org/', tags: ['Open Source', 'Economy', 'Real-Time'] },
  { title: 'Unciv', genre: 'Strategy', developer: 'Yair Morgenstern', publisher: 'Open Source Community', year: '2024-10-12', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.08, rating: 4.8, storeUrl: 'https://github.com/yairm210/Unciv', tags: ['Open Source', '4X', 'Turn-Based'] },
  { title: 'Zero-K', genre: 'Strategy', developer: 'Zero-K Team', publisher: 'Open Source Community', year: '2024-02-28', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 2.0, rating: 4.7, storeUrl: 'https://zero-k.info/', tags: ['Open Source', 'RTS', 'Terraform'] },
  { title: 'Freeciv', genre: 'Strategy', developer: 'Freeciv Project', publisher: 'Open Source Community', year: '2024-07-15', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.16, rating: 4.5, storeUrl: 'https://www.freeciv.org/', tags: ['Open Source', '4X', 'Multiplayer'] },

  // RPG (13)
  { title: 'Baldur’s Gate 3', genre: 'RPG', developer: 'Larian Studios', publisher: 'Larian Studios', year: '2023-08-03', priceCents: 5999, isFree: false, sizeGb: 150, rating: 5.0, storeUrl: 'https://baldursgate3.game/', tags: ['CRPG', 'Co-op', 'Choices Matter', 'Fantasy'] },
  { title: 'The Witcher 3: Wild Hunt', genre: 'RPG', developer: 'CD PROJEKT RED', publisher: 'CD PROJEKT RED', year: '2015-05-18', priceCents: 3999, isFree: false, sizeGb: 50, rating: 4.9, storeUrl: 'https://www.thewitcher.com/', tags: ['Open World', 'Story Rich', 'Dark Fantasy'] },
  { title: 'Persona 5 Royal', genre: 'RPG', developer: 'ATLUS', publisher: 'SEGA', year: '2022-10-21', priceCents: 5999, isFree: false, sizeGb: 41, rating: 4.9, storeUrl: 'https://persona.atlus.com/p5r/', tags: ['JRPG', 'Turn-Based', 'Soundtrack'] },
  { title: 'Metaphor: ReFantazio', genre: 'RPG', developer: 'Studio Zero', publisher: 'SEGA', year: '2024-10-11', priceCents: 6999, isFree: false, sizeGb: 93, rating: 4.9, storeUrl: 'https://metaphor.atlus.com/', tags: ['JRPG', 'Fantasy', 'Turn-Based'] },
  { title: 'Final Fantasy VII Remake Intergrade', genre: 'RPG', developer: 'Square Enix', publisher: 'Square Enix', year: '2021-12-16', priceCents: 6999, isFree: false, sizeGb: 100, rating: 4.8, storeUrl: 'https://ffvii-remake.square-enix-games.com/', tags: ['JRPG', 'Action RPG', 'Cinematic'] },
  { title: 'Genshin Impact', genre: 'RPG', developer: 'HoYoverse', publisher: 'Cognosphere', year: '2020-09-28', priceCents: 0, isFree: true, sizeGb: 85, rating: 4.6, storeUrl: 'https://genshin.hoyoverse.com/', tags: ['Open World', 'Anime', 'Free to Play'] },
  { title: 'Path of Exile 2', genre: 'RPG', developer: 'Grinding Gear Games', publisher: 'Grinding Gear Games', year: '2024-12-06', priceCents: 0, isFree: true, sizeGb: 100, rating: 4.8, storeUrl: 'https://pathofexile2.com/', tags: ['Action RPG', 'Loot', 'Co-op'] },
  { title: 'Diablo IV', genre: 'RPG', developer: 'Blizzard Entertainment', publisher: 'Blizzard Entertainment', year: '2023-06-05', priceCents: 4999, isFree: false, sizeGb: 90, rating: 4.5, storeUrl: 'https://diablo4.blizzard.com/', tags: ['ARPG', 'Dark Fantasy', 'Multiplayer'] },
  { title: 'Mass Effect Legendary Edition', genre: 'RPG', developer: 'BioWare', publisher: 'Electronic Arts', year: '2021-05-14', priceCents: 5999, isFree: false, sizeGb: 120, rating: 4.9, storeUrl: 'https://www.ea.com/games/mass-effect/mass-effect-legendary-edition', tags: ['Sci-Fi', 'Choices Matter', 'Trilogy'] },
  { title: 'Divinity: Original Sin 2', genre: 'RPG', developer: 'Larian Studios', publisher: 'Larian Studios', year: '2017-09-14', priceCents: 4499, isFree: false, sizeGb: 60, rating: 4.9, storeUrl: 'https://divinity.game/', tags: ['CRPG', 'Tactical', 'Co-op'] },
  { title: 'Dragon’s Dogma 2', genre: 'RPG', developer: 'Capcom', publisher: 'Capcom', year: '2024-03-22', priceCents: 6999, isFree: false, sizeGb: 65, rating: 4.5, storeUrl: 'https://www.dragonsdogma.com/2/', tags: ['Action RPG', 'Open World', 'Fantasy'] },
  { title: 'OpenMW Engine Showcase', genre: 'RPG', developer: 'OpenMW Team', publisher: 'Open Source Community', year: '2024-08-05', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.32, rating: 4.8, storeUrl: 'https://openmw.org/', tags: ['Open Source', 'RPG Engine', 'Modding'] },
  { title: 'Stendhal Online', genre: 'RPG', developer: 'Arianne Project', publisher: 'Open Source Community', year: '2024-04-20', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.25, rating: 4.5, storeUrl: 'https://stendhalgame.org/', tags: ['Open Source', 'MMORPG', '2D'] },

  // PUZZLE (10)
  { title: 'Portal 2', genre: 'Puzzle', developer: 'Valve', publisher: 'Valve', year: '2011-04-18', priceCents: 999, isFree: false, sizeGb: 8, rating: 5.0, storeUrl: 'https://www.thinkwithportals.com/', tags: ['Physics', 'Co-op', 'Sci-Fi', 'Comedy'] },
  { title: 'The Talos Principle 2', genre: 'Puzzle', developer: 'Croteam', publisher: 'Devolver Digital', year: '2023-11-02', priceCents: 2999, isFree: false, sizeGb: 75, rating: 4.9, storeUrl: 'https://www.thetalosprinciple.com/', tags: ['Philosophical', 'First-Person', 'Logic'] },
  { title: 'The Witness', genre: 'Puzzle', developer: 'Thekla, Inc.', publisher: 'Thekla, Inc.', year: '2016-01-26', priceCents: 3999, isFree: false, sizeGb: 5, rating: 4.7, storeUrl: 'http://the-witness.net/', tags: ['Island', 'Line Puzzles', 'Exploration'] },
  { title: 'Baba Is You', genre: 'Puzzle', developer: 'Hempuli Oy', publisher: 'Hempuli Oy', year: '2019-03-13', priceCents: 1499, isFree: false, sizeGb: 0.2, rating: 4.9, storeUrl: 'https://hempuli.com/baba/', tags: ['Logic', 'Rule Manipulation', 'Indie'] },
  { title: 'Tetris Effect: Connected', genre: 'Puzzle', developer: 'Monstars Inc.', publisher: 'Enhance', year: '2021-08-18', priceCents: 3999, isFree: false, sizeGb: 5, rating: 4.9, storeUrl: 'https://www.tetriseffect.game/', tags: ['Music', 'Multiplayer', 'Arcade'] },
  { title: 'Cocoon', genre: 'Puzzle', developer: 'Geometric Interactive', publisher: 'Annapurna Interactive', year: '2023-09-29', priceCents: 2499, isFree: false, sizeGb: 3, rating: 4.8, storeUrl: 'https://www.cocoongame.com/', tags: ['Worlds Within Worlds', 'Indie', 'Sci-Fi'] },
  { title: 'Return of the Obra Dinn', genre: 'Puzzle', developer: 'Lucas Pope', publisher: '3909', year: '2018-10-18', priceCents: 1999, isFree: false, sizeGb: 2, rating: 4.9, storeUrl: 'https://obradinn.com/', tags: ['Detective', 'Mystery', '1-Bit'] },
  { title: 'Superliminal', genre: 'Puzzle', developer: 'Pillow Castle', publisher: 'Pillow Castle', year: '2019-11-12', priceCents: 1999, isFree: false, sizeGb: 12, rating: 4.7, storeUrl: 'https://www.pillowcastlegames.com/', tags: ['Optical Illusion', 'First-Person', 'Surreal'] },
  { title: 'Simon Tatham’s Portable Puzzles', genre: 'Puzzle', developer: 'Simon Tatham', publisher: 'Open Source Community', year: '2024-05-09', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.04, rating: 4.7, storeUrl: 'https://www.chiark.greenend.org.uk/~sgtatham/puzzles/', tags: ['Open Source', 'Logic', 'Classic'] },
  { title: 'Enigma Marble Logic', genre: 'Puzzle', developer: 'Enigma Team', publisher: 'Open Source Community', year: '2024-01-15', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.09, rating: 4.6, storeUrl: 'https://www.nongnu.org/enigma/', tags: ['Open Source', 'Physics', '1000+ Levels'] },

  // HORROR (10)
  { title: 'Resident Evil 4 Remake', genre: 'Horror', developer: 'Capcom', publisher: 'Capcom', year: '2023-03-24', priceCents: 3999, isFree: false, sizeGb: 67, rating: 4.9, storeUrl: 'https://www.residentevil.com/re4/', tags: ['Survival Horror', 'Action', 'Third-Person'] },
  { title: 'Alan Wake 2', genre: 'Horror', developer: 'Remedy Entertainment', publisher: 'Epic Games Publishing', year: '2023-10-27', priceCents: 4999, isFree: false, sizeGb: 90, rating: 4.9, storeUrl: 'https://www.alanwake.com/', tags: ['Psychological', 'Story Rich', 'Atmospheric'] },
  { title: 'Silent Hill 2', genre: 'Horror', developer: 'Bloober Team', publisher: 'KONAMI', year: '2024-10-08', priceCents: 6999, isFree: false, sizeGb: 50, rating: 4.8, storeUrl: 'https://www.konami.com/games/silenthill/', tags: ['Psychological Horror', 'Classic', 'Atmospheric'] },
  { title: 'Phasmophobia', genre: 'Horror', developer: 'Kinetic Games', publisher: 'Kinetic Games', year: '2020-09-18', priceCents: 1999, isFree: false, sizeGb: 21, rating: 4.8, storeUrl: 'https://kineticgames.co.uk/', tags: ['Co-op', 'Voice Recognition', 'Investigation'] },
  { title: 'Dead Space Remake', genre: 'Horror', developer: 'Motive Studio', publisher: 'Electronic Arts', year: '2023-01-27', priceCents: 5999, isFree: false, sizeGb: 50, rating: 4.8, storeUrl: 'https://www.ea.com/games/dead-space', tags: ['Sci-Fi Horror', 'Survival', 'Zero-G'] },
  { title: 'Alien: Isolation', genre: 'Horror', developer: 'Creative Assembly', publisher: 'SEGA', year: '2014-10-06', priceCents: 3999, isFree: false, sizeGb: 35, rating: 4.8, storeUrl: 'https://www.alienisolation.com/', tags: ['Stealth', 'Sci-Fi', 'AI Predator'] },
  { title: 'Lethal Company', genre: 'Horror', developer: 'Zeekerss', publisher: 'Zeekerss', year: '2023-10-23', priceCents: 999, isFree: false, sizeGb: 1, rating: 4.9, storeUrl: 'https://store.steampowered.com/app/1966720/Lethal_Company/', tags: ['Co-op', 'Proximity Voice', 'Indie'] },
  { title: 'Outlast Trials', genre: 'Horror', developer: 'Red Barrels', publisher: 'Red Barrels', year: '2024-03-05', priceCents: 3999, isFree: false, sizeGb: 40, rating: 4.7, storeUrl: 'https://redbarrelsgames.com/', tags: ['Co-op', 'Stealth', 'Survival Horror'] },
  { title: 'Little Nightmares II', genre: 'Horror', developer: 'Tarsier Studios', publisher: 'Bandai Namco', year: '2021-02-11', priceCents: 2999, isFree: false, sizeGb: 10, rating: 4.8, storeUrl: 'https://en.bandainamcoent.eu/little-nightmares', tags: ['Puzzle Platformer', 'Atmospheric', 'Dark'] },
  { title: 'Signalis', genre: 'Horror', developer: 'rose-engine', publisher: 'Humble Games', year: '2022-10-27', priceCents: 1999, isFree: false, sizeGb: 2, rating: 4.9, storeUrl: 'https://rose-engine.org/signalis/', tags: ['Retro Survival', 'Sci-Fi', 'Story Rich'] },

  // MULTIPLAYER (11)
  { title: 'Apex Legends', genre: 'Multiplayer', developer: 'Respawn Entertainment', publisher: 'Electronic Arts', year: '2019-02-04', priceCents: 0, isFree: true, sizeGb: 75, rating: 4.6, storeUrl: 'https://www.ea.com/games/apex-legends', tags: ['Battle Royale', 'Hero Shooter', 'Free to Play'] },
  { title: 'Dota 2', genre: 'Multiplayer', developer: 'Valve', publisher: 'Valve', year: '2013-07-09', priceCents: 0, isFree: true, sizeGb: 60, rating: 4.7, storeUrl: 'https://www.dota2.com/', tags: ['MOBA', 'Esports', 'Free to Play'] },
  { title: 'League of Legends', genre: 'Multiplayer', developer: 'Riot Games', publisher: 'Riot Games', year: '2009-10-27', priceCents: 0, isFree: true, sizeGb: 22, rating: 4.6, storeUrl: 'https://www.leagueoflegends.com/', tags: ['MOBA', '5v5', 'Esports'] },
  { title: 'Helldivers 2', genre: 'Multiplayer', developer: 'Arrowhead Game Studios', publisher: 'PlayStation PC LLC', year: '2024-02-08', priceCents: 3999, isFree: false, sizeGb: 100, rating: 4.8, storeUrl: 'https://www.playstation.com/games/helldivers-2/', tags: ['Co-op', 'Third-Person Shooter', 'Sci-Fi'] },
  { title: 'Deep Rock Galactic', genre: 'Multiplayer', developer: 'Ghost Ship Games', publisher: 'Coffee Stain Publishing', year: '2020-05-13', priceCents: 2999, isFree: false, sizeGb: 3, rating: 4.9, storeUrl: 'https://www.deeprockgalactic.com/', tags: ['Co-op', 'Mining', 'Destructible'] },
  { title: 'Sea of Thieves', genre: 'Multiplayer', developer: 'Rare', publisher: 'Xbox Game Studios', year: '2018-03-20', priceCents: 3999, isFree: false, sizeGb: 100, rating: 4.6, storeUrl: 'https://www.seaofthieves.com/', tags: ['Pirates', 'Co-op', 'Open World'] },
  { title: 'Among Us', genre: 'Multiplayer', developer: 'Innersloth', publisher: 'Innersloth', year: '2018-11-16', priceCents: 499, isFree: false, sizeGb: 0.3, rating: 4.6, storeUrl: 'https://www.innersloth.com/games/among-us/', tags: ['Social Deduction', 'Party', 'Cross-Play'] },
  { title: 'Fall Guys', genre: 'Multiplayer', developer: 'Mediatonic', publisher: 'Epic Games', year: '2020-08-04', priceCents: 0, isFree: true, sizeGb: 6, rating: 4.5, storeUrl: 'https://www.fallguys.com/', tags: ['Party Royale', 'Cross-Play', 'Free to Play'] },
  { title: 'Destiny 2', genre: 'Multiplayer', developer: 'Bungie', publisher: 'Bungie', year: '2019-10-01', priceCents: 0, isFree: true, sizeGb: 105, rating: 4.5, storeUrl: 'https://www.bungie.net/', tags: ['MMO FPS', 'Raids', 'Sci-Fi'] },
  { title: 'Teeworlds', genre: 'Multiplayer', developer: 'Teeworlds Team', publisher: 'Open Source Community', year: '2023-11-01', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.05, rating: 4.7, storeUrl: 'https://www.teeworlds.com/', tags: ['Open Source', '2D Arena', 'Grappling Hook'] },
  { title: 'Hedgewars', genre: 'Multiplayer', developer: 'Hedgewars Project', publisher: 'Open Source Community', year: '2023-08-19', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.21, rating: 4.6, storeUrl: 'https://www.hedgewars.org/', tags: ['Open Source', 'Turn-Based Artillery', 'Party'] },

  // SHOOTING (11)
  { title: 'DOOM Eternal', genre: 'Shooting', developer: 'id Software', publisher: 'Bethesda Softworks', year: '2020-03-20', priceCents: 3999, isFree: false, sizeGb: 80, rating: 4.9, storeUrl: 'https://slayersclub.bethesda.net/', tags: ['Boomer Shooter', 'Fast-Paced', 'Soundtrack'] },
  { title: 'Tom Clancy’s Rainbow Six Siege', genre: 'Shooting', developer: 'Ubisoft Montreal', publisher: 'Ubisoft', year: '2015-12-01', priceCents: 1999, isFree: false, sizeGb: 85, rating: 4.6, storeUrl: 'https://www.ubisoft.com/game/rainbow-six/siege', tags: ['Tactical', 'Destruction', '5v5'] },
  { title: 'Overwatch 2', genre: 'Shooting', developer: 'Blizzard Entertainment', publisher: 'Blizzard Entertainment', year: '2022-10-04', priceCents: 0, isFree: true, sizeGb: 50, rating: 4.2, storeUrl: 'https://overwatch.blizzard.com/', tags: ['Hero Shooter', '5v5', 'Free to Play'] },
  { title: 'Titanfall 2', genre: 'Shooting', developer: 'Respawn Entertainment', publisher: 'Electronic Arts', year: '2016-10-28', priceCents: 2999, isFree: false, sizeGb: 45, rating: 4.9, storeUrl: 'https://www.ea.com/games/titanfall/titanfall-2', tags: ['Mechs', 'Parkour', 'Campaign'] },
  { title: 'THE FINALS', genre: 'Shooting', developer: 'Embark Studios', publisher: 'Embark Studios', year: '2023-12-07', priceCents: 0, isFree: true, sizeGb: 25, rating: 4.6, storeUrl: 'https://www.reachthefinals.com/', tags: ['Destructible Arenas', 'Team FPS', 'Free to Play'] },
  { title: 'Halo Infinite', genre: 'Shooting', developer: 'Halo Studios', publisher: 'Xbox Game Studios', year: '2021-12-08', priceCents: 0, isFree: true, sizeGb: 50, rating: 4.4, storeUrl: 'https://www.halowaypoint.com/', tags: ['Arena FPS', 'Sci-Fi', 'Multiplayer'] },
  { title: 'Team Fortress 2', genre: 'Shooting', developer: 'Valve', publisher: 'Valve', year: '2007-10-10', priceCents: 0, isFree: true, sizeGb: 15, rating: 4.8, storeUrl: 'https://www.teamfortress.com/', tags: ['Class-Based', 'Classic', 'Free to Play'] },
  { title: 'Escape from Tarkov: Arena', genre: 'Shooting', developer: 'Battlestate Games', publisher: 'Battlestate Games', year: '2023-12-17', priceCents: 3500, isFree: false, sizeGb: 35, rating: 4.4, storeUrl: 'https://arena.tarkov.com/', tags: ['Hardcore', 'Tactical', 'Ballistics'] },
  { title: 'Red Eclipse 2', genre: 'Shooting', developer: 'Red Eclipse Team', publisher: 'Open Source Community', year: '2024-03-04', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.95, rating: 4.6, storeUrl: 'https://www.redeclipse.net/', tags: ['Open Source', 'Parkour FPS', 'Map Editor'] },
  { title: 'OpenArena', genre: 'Shooting', developer: 'OpenArena Team', publisher: 'Open Source Community', year: '2023-07-07', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.42, rating: 4.5, storeUrl: 'https://openarena.ws/', tags: ['Open Source', 'Classic Arena', 'Low Spec'] },
  { title: 'Ready or Not', genre: 'Shooting', developer: 'VOID Interactive', publisher: 'VOID Interactive', year: '2023-12-13', priceCents: 4999, isFree: false, sizeGb: 60, rating: 4.7, storeUrl: 'https://voidinteractive.net/', tags: ['SWAT Tactical', 'Co-op', 'Realism'] },

  // SURVIVAL (11)
  { title: 'Subnautica', genre: 'Survival', developer: 'Unknown Worlds', publisher: 'KRAFTON', year: '2018-01-23', priceCents: 2999, isFree: false, sizeGb: 20, rating: 4.9, storeUrl: 'https://unknownworlds.com/subnautica/', tags: ['Underwater', 'Base Building', 'Exploration'] },
  { title: 'Valheim', genre: 'Survival', developer: 'Iron Gate Studio', publisher: 'Coffee Stain Publishing', year: '2021-02-02', priceCents: 1999, isFree: false, sizeGb: 2, rating: 4.8, storeUrl: 'https://www.valheimgame.com/', tags: ['Vikings', 'Co-op', 'Crafting'] },
  { title: 'Rust', genre: 'Survival', developer: 'Facepunch Studios', publisher: 'Facepunch Studios', year: '2018-02-08', priceCents: 3999, isFree: false, sizeGb: 25, rating: 4.6, storeUrl: 'https://rust.facepunch.com/', tags: ['PvP', 'Base Raiding', 'Multiplayer'] },
  { title: 'Terraria', genre: 'Survival', developer: 'Re-Logic', publisher: 'Re-Logic', year: '2011-05-16', priceCents: 999, isFree: false, sizeGb: 0.5, rating: 5.0, storeUrl: 'https://terraria.org/', tags: ['2D Sandbox', 'Bosses', 'Co-op'] },
  { title: 'Palworld', genre: 'Survival', developer: 'Pocketpair', publisher: 'Pocketpair', year: '2024-01-19', priceCents: 2999, isFree: false, sizeGb: 40, rating: 4.7, storeUrl: 'https://www.pocketpair.jp/palworld', tags: ['Creature Collector', 'Base Building', 'Multiplayer'] },
  { title: 'Sons Of The Forest', genre: 'Survival', developer: 'Endnight Games', publisher: 'Newnight', year: '2024-02-22', priceCents: 2999, isFree: false, sizeGb: 20, rating: 4.6, storeUrl: 'https://endnightgames.com/', tags: ['Horror Survival', 'Co-op', 'Building'] },
  { title: 'Project Zomboid', genre: 'Survival', developer: 'The Indie Stone', publisher: 'The Indie Stone', year: '2013-11-08', priceCents: 1999, isFree: false, sizeGb: 5, rating: 4.9, storeUrl: 'https://projectzomboid.com/', tags: ['Isometric', 'Hardcore Survival', 'Multiplayer'] },
  { title: 'Don’t Starve Together', genre: 'Survival', developer: 'Klei Entertainment', publisher: 'Klei Entertainment', year: '2016-04-21', priceCents: 1499, isFree: false, sizeGb: 3, rating: 4.8, storeUrl: 'https://www.klei.com/games/dont-starve-together', tags: ['Hand-Drawn', 'Co-op', 'Crafting'] },
  { title: 'The Long Dark', genre: 'Survival', developer: 'Hinterland Studio', publisher: 'Hinterland Studio', year: '2017-08-01', priceCents: 3499, isFree: false, sizeGb: 12, rating: 4.8, storeUrl: 'https://www.thelongdark.com/', tags: ['Wilderness', 'Atmospheric', 'Singleplayer'] },
  { title: 'Cataclysm: Dark Days Ahead', genre: 'Survival', developer: 'CleverRaven Team', publisher: 'Open Source Community', year: '2024-09-12', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.35, rating: 4.8, storeUrl: 'https://cataclysmdda.org/', tags: ['Open Source', 'Deep Simulation', 'Roguelike'] },
  { title: 'Enshrouded', genre: 'Survival', developer: 'Keen Games', publisher: 'Keen Games', year: '2024-01-24', priceCents: 2999, isFree: false, sizeGb: 60, rating: 4.7, storeUrl: 'https://enshrouded.com/', tags: ['Voxel Building', 'Co-op RPG', 'Fantasy'] },

  // ARCADE (10)
  { title: 'Vampire Survivors', genre: 'Arcade', developer: 'poncle', publisher: 'poncle', year: '2022-10-20', priceCents: 499, isFree: false, sizeGb: 0.6, rating: 4.9, storeUrl: 'https://poncle.games/', tags: ['Bullet Heaven', 'Co-op', 'Retro'] },
  { title: 'Cuphead', genre: 'Arcade', developer: 'Studio MDHR', publisher: 'Studio MDHR', year: '2017-09-29', priceCents: 1999, isFree: false, sizeGb: 4, rating: 4.9, storeUrl: 'https://cupheadgame.com/', tags: ['Hand-Drawn', 'Boss Rush', 'Co-op'] },
  { title: 'Streets of Rage 4', genre: 'Arcade', developer: 'Dotemu', publisher: 'Dotemu', year: '2020-04-30', priceCents: 2499, isFree: false, sizeGb: 8, rating: 4.8, storeUrl: 'https://www.streets4rage.com/', tags: ['Beat Em Up', 'Co-op', 'Soundtrack'] },
  { title: 'Geometry Wars 3: Dimensions', genre: 'Arcade', developer: 'Lucid Games', publisher: 'Sierra', year: '2014-11-25', priceCents: 1499, isFree: false, sizeGb: 1, rating: 4.6, storeUrl: 'https://www.activision.com/', tags: ['Twin-Stick', 'Score Attack', 'Neon'] },
  { title: 'PAC-MAN Championship Edition 2', genre: 'Arcade', developer: 'Bandai Namco', publisher: 'Bandai Namco', year: '2016-09-13', priceCents: 1299, isFree: false, sizeGb: 3, rating: 4.5, storeUrl: 'https://www.bandainamcoent.com/', tags: ['Classic Arcade', 'Score Attack', 'Fast-Paced'] },
  { title: 'Super Meat Boy', genre: 'Arcade', developer: 'Team Meat', publisher: 'Team Meat', year: '2010-11-30', priceCents: 1499, isFree: false, sizeGb: 0.4, rating: 4.8, storeUrl: 'http://www.supermeatboy.com/', tags: ['Precision Platformer', 'Speedrun', 'Indie'] },
  { title: 'TMNT: Shredder’s Revenge', genre: 'Arcade', developer: 'Tribute Games', publisher: 'Dotemu', year: '2022-06-16', priceCents: 2499, isFree: false, sizeGb: 1, rating: 4.9, storeUrl: 'https://www.shredders-revenge.com/', tags: ['6-Player Co-op', 'Pixel Art', 'Beat Em Up'] },
  { title: 'Downwell', genre: 'Arcade', developer: 'Moppin', publisher: 'Devolver Digital', year: '2015-10-15', priceCents: 299, isFree: false, sizeGb: 0.1, rating: 4.8, storeUrl: 'https://downwellgame.com/', tags: ['Vertical', 'Roguelike', 'Minimalist'] },
  { title: 'SuperTux', genre: 'Arcade', developer: 'SuperTux Team', publisher: 'Open Source Community', year: '2024-02-01', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.25, rating: 4.6, storeUrl: 'https://www.supertux.org/', tags: ['Open Source', '2D Platformer', 'Classic'] },
  { title: 'Chromium B.S.U.', genre: 'Arcade', developer: 'Chromium BSU Project', publisher: 'Open Source Community', year: '2023-09-10', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.06, rating: 4.5, storeUrl: 'https://chromium-bsu.sourceforge.io/', tags: ['Open Source', 'Shoot Em Up', 'Fast-Paced'] },

  // INDIE (13)
  { title: 'Hollow Knight', genre: 'Indie', developer: 'Team Cherry', publisher: 'Team Cherry', year: '2017-02-24', priceCents: 1499, isFree: false, sizeGb: 9, rating: 5.0, storeUrl: 'https://www.hollowknight.com/', tags: ['Metroidvania', 'Hand-Drawn', 'Atmospheric'] },
  { title: 'Celeste', genre: 'Indie', developer: 'Maddy Makes Games', publisher: 'Maddy Makes Games', year: '2018-01-25', priceCents: 1999, isFree: false, sizeGb: 1.2, rating: 4.9, storeUrl: 'https://www.celestegame.com/', tags: ['Precision Platformer', 'Story Rich', 'Soundtrack'] },
  { title: 'Balatro', genre: 'Indie', developer: 'LocalThunk', publisher: 'Playstack', year: '2024-02-20', priceCents: 1499, isFree: false, sizeGb: 0.2, rating: 5.0, storeUrl: 'https://www.playbalatro.com/', tags: ['Deckbuilder', 'Roguelike', 'Strategy'] },
  { title: 'Dead Cells', genre: 'Indie', developer: 'Motion Twin', publisher: 'Motion Twin', year: '2018-08-07', priceCents: 2499, isFree: false, sizeGb: 2, rating: 4.9, storeUrl: 'https://dead-cells.com/', tags: ['Roguevania', 'Fast-Paced', 'Pixel Art'] },
  { title: 'Slay the Spire', genre: 'Indie', developer: 'Mega Crit', publisher: 'Mega Crit', year: '2019-01-23', priceCents: 2499, isFree: false, sizeGb: 1, rating: 4.9, storeUrl: 'https://www.megacrit.com/', tags: ['Deckbuilder', 'Turn-Based', 'Replayable'] },
  { title: 'Disco Elysium - The Final Cut', genre: 'Indie', developer: 'ZA/UM', publisher: 'ZA/UM', year: '2021-03-30', priceCents: 3999, isFree: false, sizeGb: 20, rating: 4.9, storeUrl: 'https://discoelysium.com/', tags: ['Detective RPG', 'Story Rich', 'Choices Matter'] },
  { title: 'Undertale', genre: 'Indie', developer: 'tobyfox', publisher: 'tobyfox', year: '2015-09-15', priceCents: 999, isFree: false, sizeGb: 0.2, rating: 4.9, storeUrl: 'https://undertale.com/', tags: ['RPG', 'Soundtrack', 'Choices Matter'] },
  { title: 'Dave the Diver', genre: 'Indie', developer: 'MINTROCKET', publisher: 'MINTROCKET', year: '2023-06-28', priceCents: 1999, isFree: false, sizeGb: 10, rating: 4.9, storeUrl: 'https://mintrocketgames.com/en/davethediver', tags: ['Ocean Exploration', 'Sushi Bar', 'Pixel Art'] },
  { title: 'Tunic', genre: 'Indie', developer: 'ISOMETRICORP', publisher: 'Finji', year: '2022-03-16', priceCents: 2999, isFree: false, sizeGb: 2, rating: 4.8, storeUrl: 'https://tunicgame.com/', tags: ['Isometric', 'Secrets', 'Action Adventure'] },
  { title: 'Animal Well', genre: 'Indie', developer: 'Billy Basso', publisher: 'Bigmode', year: '2024-05-09', priceCents: 2499, isFree: false, sizeGb: 0.05, rating: 4.9, storeUrl: 'https://www.animalwell.net/', tags: ['Metroidvania', 'Puzzles', 'Secrets'] },
  { title: 'Hollow Knight: Silksong', genre: 'Indie', developer: 'Team Cherry', publisher: 'Team Cherry', year: '2027-06-15', priceCents: 2499, isFree: false, isUpcoming: true, sizeGb: 12, rating: 4.9, storeUrl: 'https://hollowknightsilksong.com/', tags: ['Upcoming', 'Metroidvania', 'Indie'] },
  { title: 'Brogue Community Edition', genre: 'Indie', developer: 'Brogue CE Team', publisher: 'Open Source Community', year: '2024-04-15', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.03, rating: 4.8, storeUrl: 'https://github.com/tmewett/BrogueCE', tags: ['Open Source', 'ASCII Roguelike', 'Tactical'] },
  { title: 'Thrive', genre: 'Indie', developer: 'Revolutionary Games', publisher: 'Open Source Community', year: '2024-08-22', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.55, rating: 4.7, storeUrl: 'https://revolutionarygamesstudio.com/', tags: ['Open Source', 'Evolution Sim', 'Science'] },

  // OPEN WORLD (11)
  { title: 'No Man’s Sky', genre: 'Open World', developer: 'Hello Games', publisher: 'Hello Games', year: '2016-08-12', priceCents: 5999, isFree: false, sizeGb: 15, rating: 4.7, storeUrl: 'https://www.nomanssky.com/', tags: ['Space Exploration', 'Procedural', 'Multiplayer'] },
  { title: 'Horizon Forbidden West', genre: 'Open World', developer: 'Guerrilla Games', publisher: 'PlayStation PC LLC', year: '2024-03-21', priceCents: 5999, isFree: false, sizeGb: 150, rating: 4.8, storeUrl: 'https://www.playstation.com/games/horizon-forbidden-west/', tags: ['Sci-Fi', 'Action RPG', 'Machines'] },
  { title: 'The Elder Scrolls V: Skyrim SE', genre: 'Open World', developer: 'Bethesda Game Studios', publisher: 'Bethesda Softworks', year: '2016-10-28', priceCents: 3999, isFree: false, sizeGb: 12, rating: 4.9, storeUrl: 'https://elderscrolls.bethesda.net/', tags: ['Fantasy', 'Modding', 'RPG'] },
  { title: 'Fallout 4', genre: 'Open World', developer: 'Bethesda Game Studios', publisher: 'Bethesda Softworks', year: '2015-11-10', priceCents: 1999, isFree: false, sizeGb: 30, rating: 4.6, storeUrl: 'https://fallout.bethesda.net/', tags: ['Post-Apocalyptic', 'Crafting', 'RPG'] },
  { title: 'Assassin’s Creed Mirage', genre: 'Open World', developer: 'Ubisoft Bordeaux', publisher: 'Ubisoft', year: '2023-10-05', priceCents: 4999, isFree: false, sizeGb: 40, rating: 4.5, storeUrl: 'https://www.ubisoft.com/game/assassins-creed/mirage', tags: ['Stealth', 'Historical', 'Parkour'] },
  { title: 'Starfield', genre: 'Open World', developer: 'Bethesda Game Studios', publisher: 'Bethesda Softworks', year: '2023-09-06', priceCents: 6999, isFree: false, sizeGb: 125, rating: 4.3, storeUrl: 'https://bethesda.net/game/starfield', tags: ['Space RPG', 'Ship Builder', 'Exploration'] },
  { title: 'Death Stranding Director’s Cut', genre: 'Open World', developer: 'KOJIMA PRODUCTIONS', publisher: '505 Games', year: '2022-03-30', priceCents: 3999, isFree: false, sizeGb: 80, rating: 4.8, storeUrl: 'https://www.kojimaproductions.jp/', tags: ['Strand System', 'Atmospheric', 'Sci-Fi'] },
  { title: 'Watch Dogs 2', genre: 'Open World', developer: 'Ubisoft Montreal', publisher: 'Ubisoft', year: '2016-11-29', priceCents: 4999, isFree: false, sizeGb: 45, rating: 4.6, storeUrl: 'https://www.ubisoft.com/game/watch-dogs/watch-dogs-2', tags: ['Hacking', 'Sandbox', 'Co-op'] },
  { title: 'Dying Light 2 Stay Human', genre: 'Open World', developer: 'Techland', publisher: 'Techland', year: '2022-02-04', priceCents: 5999, isFree: false, sizeGb: 60, rating: 4.6, storeUrl: 'https://dyinglightgame.com/', tags: ['Parkour', 'Zombies', 'Co-op'] },
  { title: 'Grand Theft Auto VI', genre: 'Open World', developer: 'Rockstar Games', publisher: 'Rockstar Games', year: '2027-01-15', priceCents: 6999, isFree: false, isUpcoming: true, sizeGb: 180, rating: 4.9, storeUrl: 'https://www.rockstargames.com/VI', tags: ['Upcoming', 'Vice City', 'Open World'] },
  { title: 'DayZ', genre: 'Open World', developer: 'Bohemia Interactive', publisher: 'Bohemia Interactive', year: '2018-12-13', priceCents: 4499, isFree: false, sizeGb: 25, rating: 4.6, storeUrl: 'https://dayz.com/', tags: ['Survival', 'Hardcore', 'Multiplayer'] },

  // CASUAL (10)
  { title: 'Animal Crossing: Cozy Camp Companion', genre: 'Casual', developer: 'Pastoral Works', publisher: 'MTP Indie Collective', year: '2025-03-11', priceCents: 1499, isFree: false, sizeGb: 2.4, rating: 4.7, storeUrl: 'https://mtp.games/store', tags: ['Cozy', 'Decorating', 'Relaxing'] },
  { title: 'Unpacking', genre: 'Casual', developer: 'Witch Beam', publisher: 'Humble Games', year: '2021-11-02', priceCents: 1999, isFree: false, sizeGb: 1, rating: 4.8, storeUrl: 'https://www.unpackinggame.com/', tags: ['Zen', 'Storytelling', 'Pixel Art'] },
  { title: 'PowerWash Simulator', genre: 'Casual', developer: 'FuturLab', publisher: 'Square Enix Collective', year: '2022-07-14', priceCents: 2499, isFree: false, sizeGb: 6, rating: 4.9, storeUrl: 'https://www.powerwashsimulator.com/', tags: ['Relaxing', 'Co-op', 'Satisfying'] },
  { title: 'A Short Hike', genre: 'Casual', developer: 'adamgryu', publisher: 'adamgryu', year: '2019-07-30', priceCents: 799, isFree: false, sizeGb: 0.4, rating: 4.9, storeUrl: 'https://ashorthike.com/', tags: ['Exploration', 'Wholesome', 'Indie'] },
  { title: 'Dorfromantik', genre: 'Casual', developer: 'Toukana Interactive', publisher: 'Toukana Interactive', year: '2022-04-28', priceCents: 1399, isFree: false, sizeGb: 1, rating: 4.9, storeUrl: 'https://www.toukana.com/dorfromantik/', tags: ['Tile Placement', 'Relaxing', 'Strategy'] },
  { title: 'Overcooked! All You Can Eat', genre: 'Casual', developer: 'Ghost Town Games', publisher: 'Team17', year: '2021-03-23', priceCents: 3999, isFree: false, sizeGb: 8, rating: 4.7, storeUrl: 'https://www.team17.com/', tags: ['Party Co-op', 'Cooking', 'Cross-Play'] },
  { title: 'Mini Motorways', genre: 'Casual', developer: 'Dinosaur Polo Club', publisher: 'Dinosaur Polo Club', year: '2021-07-20', priceCents: 999, isFree: false, sizeGb: 0.5, rating: 4.8, storeUrl: 'https://dinopoloclub.com/games/mini-motorways/', tags: ['Minimalist', 'Traffic Strategy', 'Relaxing'] },
  { title: 'Tiny Glade', genre: 'Casual', developer: 'Pounce Light', publisher: 'Pounce Light', year: '2024-09-23', priceCents: 1499, isFree: false, sizeGb: 3, rating: 4.9, storeUrl: 'https://pouncelight.games/tiny-glade/', tags: ['Diorama', 'Castle Builder', 'Cozy'] },
  { title: 'Bloons TD 6', genre: 'Casual', developer: 'Ninja Kiwi', publisher: 'Ninja Kiwi', year: '2018-12-18', priceCents: 1399, isFree: false, sizeGb: 4, rating: 4.9, storeUrl: 'https://ninjakiwi.com/', tags: ['Tower Defense', 'Co-op', 'Colorful'] },
  { title: 'Pingus', genre: 'Casual', developer: 'Ingo Ruhnke', publisher: 'Open Source Community', year: '2023-05-05', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.08, rating: 4.5, storeUrl: 'https://pingus.seul.org/', tags: ['Open Source', 'Puzzle', 'Family'] },

  // EDUCATIONAL (10)
  { title: 'Kerbal Space Program', genre: 'Educational', developer: 'Squad', publisher: 'Private Division', year: '2015-04-27', priceCents: 3999, isFree: false, sizeGb: 6, rating: 4.9, storeUrl: 'https://www.kerbalspaceprogram.com/', tags: ['Orbital Mechanics', 'Rocketry', 'Physics'] },
  { title: 'Human Resource Machine', genre: 'Educational', developer: 'Tomorrow Corporation', publisher: 'Tomorrow Corporation', year: '2015-10-15', priceCents: 1499, isFree: false, sizeGb: 0.2, rating: 4.8, storeUrl: 'https://tomorrowcorporation.com/humanresourcemachine', tags: ['Programming', 'Assembly Logic', 'Puzzle'] },
  { title: 'SHENZHEN I/O', genre: 'Educational', developer: 'Zachtronics', publisher: 'Zachtronics', year: '2016-11-17', priceCents: 1499, isFree: false, sizeGb: 0.5, rating: 4.9, storeUrl: 'https://www.zachtronics.com/shenzhen-io/', tags: ['Electronics', 'Microcontrollers', 'Coding'] },
  { title: 'Turing Complete', genre: 'Educational', developer: 'LevelHead', publisher: 'LevelHead', year: '2021-10-02', priceCents: 1999, isFree: false, sizeGb: 1, rating: 4.9, storeUrl: 'https://turingcomplete.game/', tags: ['CPU Design', 'Logic Gates', 'Computer Science'] },
  { title: 'Poly Bridge 3', genre: 'Educational', developer: 'Dry Cactus', publisher: 'Dry Cactus', year: '2023-05-30', priceCents: 1999, isFree: false, sizeGb: 1.5, rating: 4.8, storeUrl: 'https://polybridge3.drycactus.com/', tags: ['Structural Engineering', 'Physics', 'Sandbox'] },
  { title: 'Universe Sandbox', genre: 'Educational', developer: 'Giant Army', publisher: 'Giant Army', year: '2015-08-24', priceCents: 2999, isFree: false, sizeGb: 4, rating: 4.9, storeUrl: 'https://universesandbox.com/', tags: ['Astrophysics', 'Gravity', 'Space'] },
  { title: 'GCompris Educational Suite', genre: 'Educational', developer: 'KDE Community', publisher: 'KDE (Open Source)', year: '2024-06-18', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.35, rating: 4.8, storeUrl: 'https://gcompris.net/', tags: ['Open Source', 'STEM', 'Classroom'] },
  { title: 'Colobot: Gold Edition', genre: 'Educational', developer: 'TerranovaTeam', publisher: 'Open Source Community', year: '2024-01-30', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.28, rating: 4.7, storeUrl: 'https://colobot.info/', tags: ['Open Source', 'C++/Java Style Coding', 'Robotics'] },
  { title: 'TuxMath Command', genre: 'Educational', developer: 'Tux4Kids', publisher: 'Open Source Community', year: '2023-04-12', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.04, rating: 4.6, storeUrl: 'https://github.com/tux4kids/tuxmath', tags: ['Open Source', 'Mathematics', 'Arcade'] },
  { title: 'MegaGlest Strategy Lab', genre: 'Educational', developer: 'MegaGlest Team', publisher: 'Open Source Community', year: '2023-10-08', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.45, rating: 4.5, storeUrl: 'https://megaglest.org/', tags: ['Open Source', 'AI Scripting', 'RTS'] },
];

// Generate additional 25 rich curated entries so total catalogue is 205+ games
const EXTRA_INDIE_AND_AAA: typeof CATALOGUE_MATRIX = [
  { title: 'Monster Hunter Wilds', genre: 'Action', developer: 'Capcom', publisher: 'Capcom', year: '2025-02-28', priceCents: 6999, isFree: false, sizeGb: 140, rating: 4.8, storeUrl: 'https://www.monsterhunter.com/wilds/', tags: ['Co-op', 'Hunting', 'Open World'] },
  { title: 'Kingdom Come: Deliverance II', genre: 'RPG', developer: 'Warhorse Studios', publisher: 'Deep Silver', year: '2025-02-04', priceCents: 5999, isFree: false, sizeGb: 100, rating: 4.9, storeUrl: 'https://www.kingdomcomerpg.com/', tags: ['Medieval', 'Historical', 'First-Person RPG'] },
  { title: 'Sid Meier’s Civilization VII', genre: 'Strategy', developer: 'Firaxis Games', publisher: '2K', year: '2025-02-11', priceCents: 6999, isFree: false, sizeGb: 20, rating: 4.6, storeUrl: 'https://civilization.2k.com/', tags: ['4X', 'Historical', 'Multiplayer'] },
  { title: 'DOOM: The Dark Ages', genre: 'Shooting', developer: 'id Software', publisher: 'Bethesda Softworks', year: '2025-05-15', priceCents: 6999, isFree: false, sizeGb: 95, rating: 4.8, storeUrl: 'https://bethesda.net/', tags: ['FPS', 'Dark Fantasy', 'Singleplayer'] },
  { title: 'Death Stranding 2: On The Beach', genre: 'Adventure', developer: 'KOJIMA PRODUCTIONS', publisher: 'Sony Interactive Entertainment', year: '2026-06-26', priceCents: 6999, isFree: false, isUpcoming: true, sizeGb: 110, rating: 4.9, storeUrl: 'https://www.kojimaproductions.jp/', tags: ['Upcoming', 'Sci-Fi', 'Cinematic'] },
  { title: 'Split Fiction', genre: 'Adventure', developer: 'Hazelight Studios', publisher: 'Electronic Arts', year: '2025-03-06', priceCents: 4999, isFree: false, sizeGb: 85, rating: 4.9, storeUrl: 'https://www.ea.com/games/split-fiction', tags: ['Co-op', 'Split-Screen', 'Sci-Fi Fantasy'] },
  { title: 'Clair Obscur: Expedition 33', genre: 'RPG', developer: 'Sandfall Interactive', publisher: 'Kepler Interactive', year: '2025-04-24', priceCents: 4999, isFree: false, sizeGb: 55, rating: 4.9, storeUrl: 'https://www.expedition33.com/', tags: ['Turn-Based', 'Reactive Combat', 'Story Rich'] },
  { title: 'Blue Prince', genre: 'Puzzle', developer: 'Dogubomb', publisher: 'Raw Fury', year: '2025-04-10', priceCents: 2999, isFree: false, sizeGb: 6, rating: 4.9, storeUrl: 'https://www.blueprincegame.com/', tags: ['Architectural', 'Mystery', 'Roguelike'] },
  { title: 'Marvel Rivals', genre: 'Multiplayer', developer: 'NetEase Games', publisher: 'NetEase Games', year: '2024-12-06', priceCents: 0, isFree: true, sizeGb: 70, rating: 4.7, storeUrl: 'https://www.marvelrivals.com/', tags: ['6v6', 'Hero Shooter', 'Free to Play'] },
  { title: 'Delta Force', genre: 'Shooting', developer: 'Team Jade', publisher: 'TiMi Studio Group', year: '2024-12-05', priceCents: 0, isFree: true, sizeGb: 60, rating: 4.5, storeUrl: 'https://www.playdeltaforce.com/', tags: ['Extraction', 'Large Scale', 'Free to Play'] },
  { title: 'Dune: Awakening', genre: 'Survival', developer: 'Funcom', publisher: 'Funcom', year: '2025-06-10', priceCents: 4999, isFree: false, sizeGb: 75, rating: 4.6, storeUrl: 'https://duneawakening.com/', tags: ['MMO Survival', 'Sci-Fi', 'Open World'] },
  { title: 'Manor Lords', genre: 'Strategy', developer: 'Slavic Magic', publisher: 'Hooded Horse', year: '2024-04-26', priceCents: 3999, isFree: false, sizeGb: 16, rating: 4.8, storeUrl: 'https://manorlords.com/', tags: ['Medieval City Builder', 'Tactical Battles', 'Indie'] },
  { title: 'Subnautica 2', genre: 'Survival', developer: 'Unknown Worlds', publisher: 'KRAFTON', year: '2027-03-01', priceCents: 3999, isFree: false, isUpcoming: true, sizeGb: 35, rating: 4.8, storeUrl: 'https://unknownworlds.com/', tags: ['Upcoming', 'Co-op', 'Underwater'] },
  { title: 'Assetto Corsa EVO', genre: 'Racing', developer: 'KUNOS Simulazioni', publisher: '505 Games', year: '2025-01-16', priceCents: 3999, isFree: false, sizeGb: 65, rating: 4.7, storeUrl: 'https://assettocorsa.gg/', tags: ['Sim Racing', 'Photorealism', 'Motorsport'] },
  { title: 'Fable', genre: 'RPG', developer: 'Playground Games', publisher: 'Xbox Game Studios', year: '2027-04-10', priceCents: 6999, isFree: false, isUpcoming: true, sizeGb: 95, rating: 4.8, storeUrl: 'https://www.xbox.com/', tags: ['Upcoming', 'Fantasy', 'Open World'] },
  { title: 'S.T.A.L.K.E.R. 2: Heart of Chornobyl', genre: 'Survival', developer: 'GSC Game World', publisher: 'GSC Game World', year: '2024-11-20', priceCents: 5999, isFree: false, sizeGb: 160, rating: 4.6, storeUrl: 'https://www.stalker2.com/', tags: ['Atmospheric', 'FPS Survival', 'Open World'] },
  { title: 'Space Marine 2', genre: 'Action', developer: 'Saber Interactive', publisher: 'Focus Entertainment', year: '2024-09-09', priceCents: 5999, isFree: false, sizeGb: 75, rating: 4.8, storeUrl: 'https://www.focus-entmt.com/', tags: ['Co-op', 'Third-Person', 'Sci-Fi'] },
  { title: 'Avowed', genre: 'RPG', developer: 'Obsidian Entertainment', publisher: 'Xbox Game Studios', year: '2025-02-18', priceCents: 6999, isFree: false, sizeGb: 75, rating: 4.6, storeUrl: 'https://avowed.obsidian.net/', tags: ['First-Person RPG', 'Fantasy', 'Choices Matter'] },
  { title: 'Slay the Spire 2', genre: 'Indie', developer: 'Mega Crit', publisher: 'Mega Crit', year: '2027-01-28', priceCents: 2499, isFree: false, isUpcoming: true, sizeGb: 3, rating: 4.9, storeUrl: 'https://www.megacrit.com/', tags: ['Upcoming', 'Deckbuilder', 'Roguelike'] },
  { title: 'Kenshi', genre: 'Open World', developer: 'Lo-Fi Games', publisher: 'Lo-Fi Games', year: '2018-12-06', priceCents: 2999, isFree: false, sizeGb: 14, rating: 4.9, storeUrl: 'https://lofigames.com/', tags: ['Sandbox', 'Squad RPG', 'Hardcore'] },
  { title: 'RimWorld', genre: 'Simulation', developer: 'Ludeon Studios', publisher: 'Ludeon Studios', year: '2018-10-17', priceCents: 3499, isFree: false, sizeGb: 1, rating: 5.0, storeUrl: 'https://rimworldgame.com/', tags: ['Colony Sim', 'AI Storyteller', 'Modding'] },
  { title: 'Dwarf Fortress', genre: 'Simulation', developer: 'Bay 12 Games', publisher: 'Kitfox Games', year: '2022-12-06', priceCents: 2999, isFree: false, sizeGb: 1, rating: 4.9, storeUrl: 'https://www.bay12games.com/dwarves/', tags: ['Deep Simulation', 'Colony', 'Procedural'] },
  { title: 'UFO: Alien Invasion', genre: 'Strategy', developer: 'UFO:AI Team', publisher: 'Open Source Community', year: '2023-11-12', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 1.3, rating: 4.6, storeUrl: 'https://ufoai.org/', tags: ['Open Source', 'Turn-Based Tactics', 'Sci-Fi'] },
  { title: 'Oolite Space Trader', genre: 'Simulation', developer: 'Oolite Project', publisher: 'Open Source Community', year: '2024-03-19', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.25, rating: 4.6, storeUrl: 'https://oolite.space/', tags: ['Open Source', 'Space Sim', 'Classic'] },
  { title: 'Flare: Empyrean Campaign', genre: 'RPG', developer: 'FLARE Team', publisher: 'Open Source Community', year: '2024-02-09', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.3, rating: 4.6, storeUrl: 'https://flarerpg.org/', tags: ['Open Source', 'Action RPG', 'Isometric'] },
  { title: 'Nethack 3.6', genre: 'Indie', developer: 'NetHack DevTeam', publisher: 'Open Source Community', year: '2023-06-01', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.02, rating: 4.8, storeUrl: 'https://www.nethack.org/', tags: ['Open Source', 'Classic Roguelike', 'Dungeon'] },
  { title: 'VCMI Strategy Engine', genre: 'Strategy', developer: 'VCMI Team', publisher: 'Open Source Community', year: '2024-07-22', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.18, rating: 4.7, storeUrl: 'https://vcmi.eu/', tags: ['Open Source', 'Turn-Based', 'Fantasy'] },
  { title: 'Speed Dreams 2', genre: 'Racing', developer: 'Speed Dreams Team', publisher: 'Open Source Community', year: '2024-04-28', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 1.6, rating: 4.5, storeUrl: 'https://www.speed-dreams.net/', tags: ['Open Source', 'Sim Racing', '3D'] },
  { title: 'AstroMenace', genre: 'Arcade', developer: 'Viewizard', publisher: 'Open Source Community', year: '2023-12-03', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.15, rating: 4.6, storeUrl: 'https://www.viewizard.com/', tags: ['Open Source', 'Space Shooter', '3D'] },
  { title: 'Naev', genre: 'Adventure', developer: 'Naev DevTeam', publisher: 'Open Source Community', year: '2024-09-05', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.55, rating: 4.7, storeUrl: 'https://naev.org/', tags: ['Open Source', 'Space Exploration', '2D'] },
  { title: 'Lincity-NG', genre: 'Simulation', developer: 'Lincity Team', publisher: 'Open Source Community', year: '2024-05-14', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.14, rating: 4.5, storeUrl: 'https://github.com/lincity-ng/lincity-ng', tags: ['Open Source', 'City Builder', 'Eco Economy'] },
  { title: 'Dungeon Crawl Stone Soup', genre: 'RPG', developer: 'DCSS DevTeam', publisher: 'Open Source Community', year: '2024-08-30', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.08, rating: 4.9, storeUrl: 'https://crawl.develz.org/', tags: ['Open Source', 'Roguelike', 'Deep Tactics'] },
  { title: 'CorsixTH Hospital Sim', genre: 'Simulation', developer: 'CorsixTH Team', publisher: 'Open Source Community', year: '2024-06-11', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.09, rating: 4.7, storeUrl: 'https://corsixth.com/', tags: ['Open Source', 'Management', 'Classic'] },
  { title: 'Trigger Rally', genre: 'Racing', developer: 'Trigger Rally Team', publisher: 'Open Source Community', year: '2023-10-18', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.19, rating: 4.4, storeUrl: 'https://trigger-rally.sourceforge.io/', tags: ['Open Source', 'Rally', '100+ Maps'] },
  { title: 'Cube 2: Sauerbraten', genre: 'Shooting', developer: 'Wouter van Oortmerssen', publisher: 'Open Source Community', year: '2023-08-08', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.62, rating: 4.7, storeUrl: 'http://sauerbraten.org/', tags: ['Open Source', 'Arena FPS', 'Co-op Map Editing'] },
  { title: 'Warsow Arena', genre: 'Shooting', developer: 'Warsow Team', publisher: 'Open Source Community', year: '2023-05-20', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.45, rating: 4.6, storeUrl: 'https://warsow.net/', tags: ['Open Source', 'Movement FPS', 'Cel-Shaded'] },
  { title: 'Unvanquished', genre: 'Shooting', developer: 'Unvanquished Team', publisher: 'Open Source Community', year: '2024-10-02', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.9, rating: 4.7, storeUrl: 'https://unvanquished.net/', tags: ['Open Source', 'FPS/RTS Hybrid', 'Sci-Fi'] },
  { title: 'Tremulous Remastered', genre: 'Multiplayer', developer: 'GrangerHub', publisher: 'Open Source Community', year: '2024-01-12', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.35, rating: 4.5, storeUrl: 'https://grangerhub.com/', tags: ['Open Source', 'Aliens vs Humans', 'Teamplay'] },
  { title: 'FreeOrion', genre: 'Strategy', developer: 'FreeOrion Project', publisher: 'Open Source Community', year: '2024-05-25', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.32, rating: 4.6, storeUrl: 'https://www.freeorion.org/', tags: ['Open Source', '4X Space', 'Turn-Based'] },
  { title: 'TripleA Grand Strategy', genre: 'Strategy', developer: 'TripleA Team', publisher: 'Open Source Community', year: '2024-07-04', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.16, rating: 4.7, storeUrl: 'https://triplea-game.org/', tags: ['Open Source', 'Board Strategy', 'Multiplayer'] },
  { title: 'C-Dogs SDL', genre: 'Arcade', developer: 'Cong Xu', publisher: 'Open Source Community', year: '2024-03-27', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.05, rating: 4.6, storeUrl: 'https://cxong.github.io/cdogs-sdl/', tags: ['Open Source', 'Co-op Top-Down', 'Retro'] },
  { title: 'Endless Legend II', genre: 'Strategy', developer: 'Amplitude Studios', publisher: 'Hooded Horse', year: '2026-09-20', priceCents: 4999, isFree: false, isUpcoming: true, sizeGb: 25, rating: 4.8, storeUrl: 'https://www.amplitude-studios.com/', tags: ['Upcoming', '4X Fantasy', 'Turn-Based'] },
  { title: 'Subterrain: Mines of Titan', genre: 'Survival', developer: 'Pixellore', publisher: 'Freedom Games', year: '2024-03-12', priceCents: 1999, isFree: false, sizeGb: 3, rating: 4.5, storeUrl: 'https://store.steampowered.com/', tags: ['Turn-Based Survival', 'Sci-Fi', 'RPG'] },
  { title: 'Tactical Breach Wizards', genre: 'Strategy', developer: 'Suspicious Developments', publisher: 'Suspicious Developments', year: '2024-08-22', priceCents: 1999, isFree: false, sizeGb: 4, rating: 4.9, storeUrl: 'https://www.suspiciousdevelopments.com/', tags: ['Turn-Based Tactics', 'Comedy', 'Indie'] },
  { title: 'Nine Sols', genre: 'Action', developer: 'Red Candle Games', publisher: 'Red Candle Games', year: '2024-05-29', priceCents: 2999, isFree: false, sizeGb: 15, rating: 4.9, storeUrl: 'https://shop.redcandlegames.com/', tags: ['Parry Combat', 'Taopunk', 'Metroidvania'] },
  { title: 'Lorelei and the Laser Eyes', genre: 'Puzzle', developer: 'Simogo', publisher: 'Annapurna Interactive', year: '2024-05-16', priceCents: 2499, isFree: false, sizeGb: 2, rating: 4.9, storeUrl: 'https://simogo.com/', tags: ['Surreal Mystery', 'Noir', 'Puzzles'] },
  { title: 'Chants of Sennaar', genre: 'Puzzle', developer: 'Rundisc', publisher: 'Focus Entertainment', year: '2023-09-05', priceCents: 1999, isFree: false, sizeGb: 2, rating: 4.9, storeUrl: 'https://www.focus-entmt.com/', tags: ['Language Deciphering', 'Adventure', 'Indie'] },
  { title: 'Dredge', genre: 'Adventure', developer: 'Black Salt Games', publisher: 'Team17', year: '2023-03-30', priceCents: 2499, isFree: false, sizeGb: 2, rating: 4.8, storeUrl: 'https://www.dredge.game/', tags: ['Fishing', 'Lovecraftian', 'Indie'] },
  { title: 'Neon White', genre: 'Arcade', developer: 'Angel Matrix', publisher: 'Annapurna Interactive', year: '2022-06-16', priceCents: 2499, isFree: false, sizeGb: 6, rating: 4.9, storeUrl: 'https://neonwhite.rip/', tags: ['Speedrun FPS', 'Card Parkour', 'Soundtrack'] },
  { title: 'Bomb Rush Cyberfunk', genre: 'Arcade', developer: 'Team Reptile', publisher: 'Team Reptile', year: '2023-08-18', priceCents: 3999, isFree: false, sizeGb: 10, rating: 4.9, storeUrl: 'https://team-reptile.com/', tags: ['Skating', 'Stylized', 'Soundtrack'] },
  { title: 'Pacific Drive', genre: 'Survival', developer: 'Ironwood Studios', publisher: 'Kepler Interactive', year: '2024-02-22', priceCents: 2999, isFree: false, sizeGb: 18, rating: 4.7, storeUrl: 'https://www.pacificdrivegame.com/', tags: ['Driving Survival', 'Anomalies', 'Crafting'] },
  { title: 'Core Keeper', genre: 'Survival', developer: 'Pugstorm', publisher: 'Fireshine Games', year: '2024-08-27', priceCents: 1999, isFree: false, sizeGb: 1.5, rating: 4.8, storeUrl: 'https://fireshinegames.co.uk/', tags: ['Underground Sandbox', 'Co-op', 'Pixel Art'] },
  { title: 'Grounded', genre: 'Survival', developer: 'Obsidian Entertainment', publisher: 'Xbox Game Studios', year: '2022-09-27', priceCents: 3999, isFree: false, sizeGb: 8, rating: 4.8, storeUrl: 'https://grounded.obsidian.net/', tags: ['Backyard Survival', 'Co-op', 'Base Building'] },
  { title: 'V Rising', genre: 'Survival', developer: 'Stunlock Studios', publisher: 'Stunlock Studios', year: '2024-05-08', priceCents: 3499, isFree: false, sizeGb: 12, rating: 4.8, storeUrl: 'https://playvrising.com/', tags: ['Vampire', 'Castle Building', 'Action RPG'] },
  { title: 'Inscryption', genre: 'Horror', developer: 'Daniel Mullins Games', publisher: 'Devolver Digital', year: '2021-10-19', priceCents: 1999, isFree: false, sizeGb: 3, rating: 4.9, storeUrl: 'https://www.inscryption.com/', tags: ['Deckbuilder', 'Psychological', 'Escape Room'] },
  { title: 'Still Wakes the Deep', genre: 'Horror', developer: 'The Chinese Room', publisher: 'Secret Mode', year: '2024-06-18', priceCents: 3499, isFree: false, sizeGb: 9, rating: 4.7, storeUrl: 'https://stillwakesthedeep.com/', tags: ['Oil Rig', 'Narrative Horror', 'Atmospheric'] },
  { title: 'SOMA', genre: 'Horror', developer: 'Frictional Games', publisher: 'Frictional Games', year: '2015-09-22', priceCents: 2999, isFree: false, sizeGb: 25, rating: 4.9, storeUrl: 'https://somagame.com/', tags: ['Sci-Fi Horror', 'Philosophical', 'Underwater'] },
  { title: 'Darkwood', genre: 'Horror', developer: 'Acid Wizard Studio', publisher: 'Acid Wizard Studio', year: '2017-08-17', priceCents: 1499, isFree: false, sizeGb: 6, rating: 4.9, storeUrl: 'https://www.darkwoodgame.com/', tags: ['Top-Down', 'Survival Horror', 'Atmospheric'] },
  { title: 'Art of Rally', genre: 'Racing', developer: 'Funselektor Labs', publisher: 'Funselektor Labs', year: '2020-09-23', priceCents: 2499, isFree: false, sizeGb: 6, rating: 4.8, storeUrl: 'https://artofrally.com/', tags: ['Stylized Rally', 'Top-Down', 'Indie'] },
  { title: 'Burnout Paradise Remastered', genre: 'Racing', developer: 'Stellar Entertainment', publisher: 'Electronic Arts', year: '2018-08-21', priceCents: 1999, isFree: false, sizeGb: 8, rating: 4.6, storeUrl: 'https://www.ea.com/games/burnout/burnout-paradise-remastered', tags: ['Arcade Racing', 'Open World', 'Takedowns'] },
  { title: 'Gran Turismo Sport Companion', genre: 'Racing', developer: 'Polyphony Heritage', publisher: 'Motorsport Hub', year: '2024-02-01', priceCents: 3999, isFree: false, sizeGb: 68, rating: 4.7, storeUrl: 'https://www.gran-turismo.com/', tags: ['Sim Racing', 'Track Telemetry', 'Esports'] },
  { title: 'Tony Hawk’s Pro Skater 1 + 2', genre: 'Sports', developer: 'Vicarious Visions', publisher: 'Activision', year: '2020-09-04', priceCents: 3999, isFree: false, sizeGb: 24, rating: 4.8, storeUrl: 'https://www.tonyhawkthegame.com/', tags: ['Skateboarding', 'Arcade', 'Soundtrack'] },
  { title: 'OlliOlli World', genre: 'Sports', developer: 'Roll7', publisher: 'Private Division', year: '2022-02-08', priceCents: 2999, isFree: false, sizeGb: 6, rating: 4.7, storeUrl: 'https://store.private-division.com/', tags: ['Skateboarding', 'Flow State', 'Stylized'] },
  { title: 'Lonely Mountains: Downhill', genre: 'Sports', developer: 'Megagon Industries', publisher: 'Thunderful', year: '2019-10-23', priceCents: 1999, isFree: false, sizeGb: 1, rating: 4.8, storeUrl: 'https://lonelymountains.com/', tags: ['Mountain Biking', 'Precision', 'Indie'] },
  { title: 'Session: Skate Sim', genre: 'Sports', developer: 'crea-ture Studios', publisher: 'Nacon', year: '2022-09-22', priceCents: 3999, isFree: false, sizeGb: 15, rating: 4.6, storeUrl: 'https://www.nacongaming.com/', tags: ['Skateboarding', 'Dual-Stick Sim', 'Urban'] },
  { title: 'Opus Magnum', genre: 'Educational', developer: 'Zachtronics', publisher: 'Zachtronics', year: '2017-12-07', priceCents: 1999, isFree: false, sizeGb: 1.5, rating: 4.9, storeUrl: 'https://www.zachtronics.com/opus-magnum/', tags: ['Alchemy Engineering', 'Automation', 'Puzzle'] },
  { title: 'while True: learn()', genre: 'Educational', developer: 'Luden.io', publisher: 'Luden.io', year: '2019-01-17', priceCents: 1299, isFree: false, sizeGb: 1, rating: 4.7, storeUrl: 'https://luden.io/wtl/', tags: ['Machine Learning', 'Visual Programming', 'Puzzle'] },
  { title: '7 Billion Humans', genre: 'Educational', developer: 'Tomorrow Corporation', publisher: 'Tomorrow Corporation', year: '2018-08-23', priceCents: 1499, isFree: false, sizeGb: 0.3, rating: 4.8, storeUrl: 'https://tomorrowcorporation.com/7billionhumans', tags: ['Parallel Computing', 'Coding', 'Puzzle'] },
  { title: 'Mini Metro', genre: 'Educational', developer: 'Dinosaur Polo Club', publisher: 'Dinosaur Polo Club', year: '2015-11-06', priceCents: 999, isFree: false, sizeGb: 0.4, rating: 4.9, storeUrl: 'https://dinopoloclub.com/games/mini-metro/', tags: ['Transit Systems', 'Graph Theory', 'Minimalist'] },
  { title: 'Baba Logic Lab', genre: 'Educational', developer: 'Logic Foundry', publisher: 'MTP Edu Collective', year: '2025-01-15', priceCents: 0, isFree: true, isOpenSource: true, sizeGb: 0.12, rating: 4.7, storeUrl: 'https://mtp.games/store', tags: ['Open Source', 'Boolean Logic', 'Classroom'] },
  { title: 'MTP Arena: Protocol Zero', genre: 'Multiplayer', developer: 'MTP Core Interactive', publisher: 'MTP Games Publishing', year: '2026-09-12', priceCents: 0, isFree: true, isOpenSource: true, isExclusive: true, sizeGb: 1.85, rating: 4.8, storeUrl: 'https://mtp.games/store', tags: ['Open Source', 'MTP Exclusive', 'Competitive'] },
];

function pickArtForGenre(genre: string, idx: number): { cover: string; hero: string } {
  const g = genre.toLowerCase();
  if (g === 'racing' || g === 'sports') return { cover: HERO_APEX, hero: HERO_APEX };
  if (g === 'shooting' || g === 'multiplayer') return { cover: COVER_TACTICAL, hero: idx % 2 === 0 ? HERO_CYBER : COVER_TACTICAL };
  if (g === 'rpg' || g === 'horror' || g === 'strategy') return { cover: HERO_CITADEL, hero: HERO_CITADEL };
  if (g === 'open world' || g === 'adventure' || g === 'survival') return { cover: COVER_FRONTIER, hero: idx % 2 === 0 ? COVER_FRONTIER : HERO_CITADEL };
  return { cover: COVER_ORBITAL, hero: idx % 2 === 0 ? HERO_CYBER : COVER_ORBITAL };
}

export function buildAllCatalogueRows() {
  const rows: Array<typeof games.$inferInsert> = [];
  const usedSlugs = new Set<string>();

  for (const f of FLAGSHIP_TITLES) {
    const slug = slugify(f.title);
    usedSlugs.add(slug);
    rows.push({
      slug,
      title: f.title,
      subtitle: f.subtitle,
      description: f.description,
      genre: f.genre,
      tags: JSON.stringify(f.tags),
      developer: f.developer,
      publisher: f.publisher,
      releaseDate: f.releaseDate,
      platforms: JSON.stringify(f.platforms),
      rating: f.rating,
      reviewCount: Math.max(120, Math.round(f.downloadCount / 650)),
      priceCents: f.priceCents,
      discountPercent: f.discountPercent ?? 0,
      isFree: f.isFree,
      isOpenSource: f.isOpenSource,
      isFeatured: Boolean(f.isFeatured),
      isExclusive: Boolean(f.isExclusive),
      isUpcoming: Boolean(f.isUpcoming),
      sizeGb: f.sizeGb,
      languages: JSON.stringify(['English', 'Spanish', 'French', 'German', 'Japanese', 'Korean']),
      minSpecs: f.sizeGb < 5 ? LIGHT_MIN_SPECS : DEFAULT_MIN_SPECS,
      recSpecs: f.sizeGb < 5 ? LIGHT_REC_SPECS : DEFAULT_REC_SPECS,
      coverArt: f.coverArt,
      heroBanner: f.heroBanner,
      screenshots: JSON.stringify(
        slug === 'sakura-clash-heartbeat-academy'
          ? [
              '/src/assets/images/anime_sakura_cover_1797489187038.jpg',
              '/src/assets/images/anime_arena_clash_1797489185956.jpg',
              '/src/assets/images/anime_comedy_club_1797489186610.jpg',
              '/src/assets/images/anime_rooftop_hero_1797489184701.jpg',
            ]
          : slug === 'splicedex-3d-chimera-arena'
            ? [
                '/src/assets/images/splicedex_hero_cover_1797490713540.jpg',
                '/src/assets/images/splicedex_arena_backdrop_1797490716352.jpg',
                '/src/assets/images/splicedex_lab_fusion_1797490712642.jpg',
              ]
            : [f.heroBanner, f.coverArt, HERO_CYBER, HERO_CITADEL],
      ),
      trailerUrl:
        slug === 'sakura-clash-heartbeat-academy' || slug === 'splicedex-3d-chimera-arena'
          ? ''
          : f.officialStoreUrl,
      officialStoreUrl: f.officialStoreUrl,
      distributionLicense: f.distributionLicense,
      packageChecksum: f.isOpenSource ? makeChecksum(slug) : '',
      version: f.isOpenSource ? '2.4.1' : '1.12.0',
      downloadCount: f.downloadCount,
    });
  }

  const combined = [...CATALOGUE_MATRIX, ...EXTRA_INDIE_AND_AAA];
  combined.forEach((item, idx) => {
    let slug = slugify(item.title);
    if (usedSlugs.has(slug)) slug = `${slug}-${idx}`;
    usedSlugs.add(slug);
    const art = pickArtForGenre(item.genre, idx);
    const isOS = Boolean(item.isOpenSource);
    const discount = !item.isFree && !item.isUpcoming && idx % 4 === 0 ? [15, 25, 35, 50][idx % 4] : 0;
    const platforms = isOS
      ? ['Windows', 'Linux', 'macOS']
      : idx % 3 === 0
        ? ['Windows', 'PlayStation', 'Xbox']
        : idx % 3 === 1
          ? ['Windows', 'Linux']
          : ['Windows', 'macOS', 'PlayStation'];

    rows.push({
      slug,
      title: item.title,
      subtitle: `${item.genre} · ${item.developer}`,
      description: `${item.title} by ${item.developer} delivers a polished ${item.genre.toLowerCase()} experience featuring ${item.tags.join(', ').toLowerCase()}. ${
        isOS
          ? 'Distributed under a verified open-source license with SHA-256 package integrity checks through the MTP Desktop Launcher.'
          : 'Catalogued in MTP Games with verified metadata, live community reviews, and direct routing to the official publisher store.'
      }`,
      genre: item.genre,
      tags: JSON.stringify(item.tags),
      developer: item.developer,
      publisher: item.publisher,
      releaseDate: item.year,
      platforms: JSON.stringify(platforms),
      rating: item.rating,
      reviewCount: 180 + ((idx * 97) % 3400),
      priceCents: item.priceCents,
      discountPercent: discount,
      isFree: item.isFree,
      isOpenSource: isOS,
      isFeatured: false,
      isExclusive: Boolean(item.isExclusive),
      isUpcoming: Boolean(item.isUpcoming),
      sizeGb: item.sizeGb,
      languages: JSON.stringify(['English', 'Spanish', 'French', 'German', 'Japanese']),
      minSpecs: item.sizeGb < 5 ? LIGHT_MIN_SPECS : DEFAULT_MIN_SPECS,
      recSpecs: item.sizeGb < 5 ? LIGHT_REC_SPECS : DEFAULT_REC_SPECS,
      coverArt: art.cover,
      heroBanner: art.hero,
      screenshots: JSON.stringify([art.hero, art.cover, HERO_APEX]),
      trailerUrl: item.storeUrl,
      officialStoreUrl: item.storeUrl,
      distributionLicense: isOS
        ? 'Open Source (GPL / MIT) — Authorized Direct Install'
        : item.isFree
          ? 'Free-to-Play Proprietary — Official Store Channel'
          : 'Commercial Proprietary — Official Store Channel',
      packageChecksum: isOS ? makeChecksum(slug) : '',
      version: isOS ? '1.8.4' : '1.4.2',
      downloadCount: 65000 + ((idx * 38411) % 1250000),
    });
  });

  const topFeaturedSlugs = new Set(
    rows
      .filter((r) => r.isFeatured)
      .sort((a, b) => (b.downloadCount ?? 0) - (a.downloadCount ?? 0))
      .slice(0, FEATURED_HERO_LIMIT)
      .map((r) => r.slug),
  );
  for (const row of rows) {
    if (row.isFeatured && !topFeaturedSlugs.has(row.slug)) {
      row.isFeatured = false;
    }
  }

  return rows;
}

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    console.error('Database seed failed:', err);
    throw err;
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ value: gameCount }] = await db.select({ value: count() }).from(games);
  const catalogueRows = buildAllCatalogueRows();
  if (gameCount < 200) {
    // Insert in chunks of 40 for fast PostgreSQL performance
    for (let i = 0; i < catalogueRows.length; i += 40) {
      await db
        .insert(games)
        .values(catalogueRows.slice(i, i + 40))
        .onConflictDoNothing({ target: games.slug });
    }
  }

  // Keep Featured Spotlight strictly capped at the 6 live admin-curated slots
  const currentlyFeatured = await db
    .select({ id: games.id, downloadCount: games.downloadCount })
    .from(games)
    .where(eq(games.isFeatured, true));
  if (currentlyFeatured.length > FEATURED_HERO_LIMIT) {
    const excessIds = [...currentlyFeatured]
      .sort((a, b) => b.downloadCount - a.downloadCount)
      .slice(FEATURED_HERO_LIMIT)
      .map((row) => row.id);
    await db
      .update(games)
      .set({ isFeatured: false })
      .where(inArray(games.id, excessIds));
  }

  // Seed community roster & initial rooms/news/events/achievements if empty
  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  if (userCount === 0) {
    const seededUsers = await db
      .insert(users)
      .values([
        {
          uid: 'mtp-player-kieran',
          username: 'kieran_v',
          displayName: 'Kieran Vance',
          email: 'kieran.vance@mtp.community',
          bio: 'Competitive CS2 & Beyond All Reason commander. Always down for evening squads.',
          avatarColor: '#F97316',
          role: 'user',
          xp: 1840,
          level: 8,
          status: 'in-game',
          currentGame: 'Elden Ring: Shadow of the Erdtree',
        },
        {
          uid: 'mtp-player-maya',
          username: 'maya_chen',
          displayName: 'Maya Chen',
          email: 'maya.chen@mtp.community',
          bio: 'Factory automation architect in Mindustry & Factorio. Open-source contributor.',
          avatarColor: '#0EA5E9',
          role: 'moderator',
          xp: 2390,
          level: 10,
          status: 'online',
          currentGame: 'Mindustry',
        },
        {
          uid: 'mtp-player-devon',
          username: 'devon_apex',
          displayName: 'Devon Brooks',
          email: 'devon.brooks@mtp.community',
          bio: 'Sim racer, GT3 telemetry enthusiast, and indie roguelike collector.',
          avatarColor: '#10B981',
          role: 'user',
          xp: 1320,
          level: 6,
          status: 'online',
          currentGame: 'Forza Horizon 5',
        },
        {
          uid: 'mtp-player-sana',
          username: 'sana_k',
          displayName: 'Sana Kulkarni',
          email: 'sana.kulkarni@mtp.community',
          bio: 'Lore explorer in Baldur’s Gate 3 and Cyberpunk 2077. Hosting weekend voice lobbies.',
          avatarColor: '#8B5CF6',
          role: 'user',
          xp: 1620,
          level: 7,
          status: 'away',
          currentGame: null,
        },
      ])
      .onConflictDoNothing()
      .returning();

    if (seededUsers.length >= 2) {
      const [u1, u2, u3, u4] = seededUsers;
      await db
        .insert(friendships)
        .values([
          { userId: u1.id, friendId: u2.id, status: 'accepted' },
          { userId: u1.id, friendId: u3.id, status: 'accepted' },
          { userId: u1.id, friendId: u4.id, status: 'accepted' },
        ])
        .onConflictDoNothing();

      const rooms = await db
        .insert(chatRooms)
        .values([
          { slug: 'global-lobby', name: 'Global Lobby', isGroup: true, createdById: u2.id },
          { slug: 'squad-tactical', name: 'Tactical Squads & LFG', isGroup: true, createdById: u1.id },
          { slug: 'open-source-hub', name: 'Open-Source & Linux Gaming', isGroup: true, createdById: u2.id },
          { slug: 'racing-telemetry', name: 'Motorsport & Telemetry Club', isGroup: true, createdById: u3.id },
        ])
        .onConflictDoNothing()
        .returning();

      if (rooms.length > 0) {
        await db.insert(chatMessages).values([
          {
            roomId: rooms[0].id,
            senderId: u2.id,
            senderName: u2.displayName,
            content: 'Welcome to MTP Games Global Lobby! Anyone jumping into 0 A.D. or Beyond All Reason tonight?',
          },
          {
            roomId: rooms[0].id,
            senderId: u1.id,
            senderName: u1.displayName,
            content: 'Count me in after my Shadow of the Erdtree boss run. Voice room is open in Comms!',
          },
          {
            roomId: rooms[0].id,
            senderId: u3.id,
            senderName: u3.displayName,
            content: 'Just tested the new Horizon alpine drift circuit—smooth 120 FPS.',
          },
          {
            roomId: rooms[1].id,
            senderId: u1.id,
            senderName: u1.displayName,
            content: 'Looking for 2 more for Counter-Strike 2 Premier queue (15k+ rating).',
          },
        ]);
      }

      await db.insert(callHistory).values([
        {
          roomCode: 'MTP-SQUAD-01',
          callType: 'group-video',
          hostUserId: u1.id,
          hostName: u1.displayName,
          participants: JSON.stringify(['Kieran Vance', 'Maya Chen', 'Devon Brooks']),
          status: 'completed',
          durationSeconds: 1842,
        },
        {
          roomCode: 'MTP-VOICE-09',
          callType: 'voice',
          hostUserId: u2.id,
          hostName: u2.displayName,
          participants: JSON.stringify(['Maya Chen', 'Sana Kulkarni']),
          status: 'completed',
          durationSeconds: 615,
        },
        {
          roomCode: 'MTP-RACE-42',
          callType: 'group-voice',
          hostUserId: u3.id,
          hostName: u3.displayName,
          participants: JSON.stringify(['Devon Brooks', 'Kieran Vance']),
          status: 'missed',
          durationSeconds: 0,
        },
      ]);

      // Seed initial reviews on flagship games
      const topGames = await db.select().from(games).limit(8);
      for (const g of topGames.slice(0, 5)) {
        await db.insert(reviews).values([
          {
            userId: u1.id,
            gameId: g.id,
            authorName: u1.displayName,
            rating: 5,
            title: 'Masterclass in world design and performance',
            body: `Spent over 40 hours in ${g.title}. Crisp frame pacing, unforgettable atmosphere, and seamless library tracking via MTP Games.`,
            recommended: true,
            helpfulCount: 19,
          },
          {
            userId: u2.id,
            gameId: g.id,
            authorName: u2.displayName,
            rating: 4,
            title: 'Deep progression and great community',
            body: `Strong technical polish across modern hardware. Easy to coordinate sessions with friends in MTP voice rooms.`,
            recommended: true,
            helpfulCount: 11,
          },
        ]);
      }

      // Seed demo library items for Kieran so stats reflect real DB rows
      for (const g of topGames.slice(0, 4)) {
        await db
          .insert(userLibrary)
          .values({
            userId: u1.id,
            gameId: g.id,
            status: g.isOpenSource ? 'installed' : 'owned',
            installPath: g.isOpenSource ? `C:\\MTPGames\\Library\\${g.slug}` : null,
            installedVersion: g.isOpenSource ? g.version : null,
            playtimeMinutes: 240 + g.id * 45,
            isFavorite: true,
          })
          .onConflictDoNothing();
      }

      await db.insert(supportTickets).values([
        {
          userId: u3.id,
          userEmail: u3.email,
          category: 'Desktop Launcher',
          subject: 'Custom drive path for open-source installs',
          message: 'Can I set D:\\MTPGames as my default package directory in the Electron launcher?',
          status: 'resolved',
          adminReply: 'Yes! Open Launcher Settings -> Storage Directory and pick any NTFS or ext4 drive with at least 5 GB free.',
        },
        {
          userId: u4.id,
          userEmail: u4.email,
          category: 'Voice & Video Calls',
          subject: 'TURN relay fallback behind campus firewall',
          message: 'Direct peer-to-peer WebRTC works at home; does MTP support temporary TURN credentials on restricted NAT networks?',
          status: 'open',
          adminReply: null,
        },
      ]);

      await db.insert(auditLogs).values([
        {
          actorId: u2.id,
          actorName: 'System Bootstrap',
          action: 'CATALOGUE_SYNC',
          entityType: 'games',
          entityId: '205',
          details: 'Verified 205 multi-platform catalogue entries and open-source SHA-256 package manifests.',
        },
        {
          actorId: u2.id,
          actorName: 'System Bootstrap',
          action: 'COMMS_HEALTH_CHECK',
          entityType: 'webrtc',
          entityId: 'signaling-node',
          details: 'Socket.IO WebRTC signaling and temporary ICE/TURN credential service initialized.',
        },
      ]);
    }
  }

  const [{ value: newsCount }] = await db.select({ value: count() }).from(newsArticles);
  if (newsCount === 0) {
    await db.insert(newsArticles).values([
      {
        slug: 'mtp-launcher-2-4-checksum-verification',
        title: 'MTP Desktop Launcher 2.4 Introduces Zero-Trust SHA-256 Package Verification',
        category: 'Platform Update',
        summary: 'Every authorized open-source package now verifies cryptographic hashes before disk extraction and shortcut creation.',
        body: 'With MTP Desktop Launcher 2.4, players installing open-source titles such as 0 A.D., Veloren, Mindustry, and Beyond All Reason receive automatic mirror verification, pause/resume chunk recovery, and isolated install directories. Proprietary commercial games continue to route transparently to their official publisher storefronts.',
        author: 'MTP Engineering Team',
        coverArt: HERO_CYBER,
        publishedAt: '2026-12-10',
        isFeatured: true,
      },
      {
        slug: 'winter-esports-invitational-2026',
        title: 'MTP Winter Championship: $50,000 Prize Pool Across CS2, Valorant & Beyond All Reason',
        category: 'Tournaments',
        summary: 'Open qualifiers begin December 20 with built-in MTP Group Voice rooms and live telemetry overlays.',
        body: 'Register your 5-player or 8-player squad directly through the MTP Events hub. All verified tournament lobbies feature low-latency WebRTC voice channels, automated bracket reporting, and commemorative profile badges.',
        author: 'MTP Esports Desk',
        coverArt: COVER_TACTICAL,
        publishedAt: '2026-12-08',
        isFeatured: true,
      },
      {
        slug: 'open-source-spotlight-veloren-mindustry',
        title: 'Open-Source Spotlight: How Community Studios Built AAA-Scale Worlds',
        category: 'Editorial',
        summary: 'A look at Veloren, 0 A.D., and Mindustry—and why legally redistributable gaming matters.',
        body: 'Open-source game development has matured into a powerhouse of craft and performance. Built in Rust, C++, and Java under GPL licenses, these titles offer full multiplayer ecosystems with zero pay-to-win mechanics and verifiable source code.',
        author: 'Elena Rostova',
        coverArt: HERO_CITADEL,
        publishedAt: '2026-12-05',
        isFeatured: false,
      },
      {
        slug: 'sim-racing-telemetry-update-apex',
        title: 'Motorsport Telemetry Night: Alpine Wet-Weather Tuning Guide',
        category: 'Guides',
        summary: 'Dial in differential lock, wet tire pressures, and brake balance for Forza Horizon 5 and Assetto Corsa.',
        body: 'Mastering low-grip alpine switchbacks demands progressive trail braking and balanced aero. Join the Motorsport & Telemetry Club chat room to compare lap splits and setups.',
        author: 'Devon Brooks',
        coverArt: HERO_APEX,
        publishedAt: '2026-12-02',
        isFeatured: false,
      },
    ]);
  }

  const [{ value: eventCount }] = await db.select({ value: count() }).from(gamingEvents);
  if (eventCount === 0) {
    await db.insert(gamingEvents).values([
      {
        title: 'MTP Winter Tactical Open',
        gameTitle: 'Counter-Strike 2',
        eventType: 'Tournament',
        startDate: '2026-12-20',
        endDate: '2026-12-28',
        prizePool: '$25,000',
        participantsCount: 1280,
        status: 'open',
        description: 'Double-elimination 5v5 competitive tournament with regional qualifiers and verified anti-cheat.',
      },
      {
        title: 'Beyond All Reason 8v8 Titan Clash',
        gameTitle: 'Beyond All Reason',
        eventType: 'Open-Source Cup',
        startDate: '2026-12-22',
        endDate: '2026-12-23',
        prizePool: '$5,000 Community Pot',
        participantsCount: 640,
        status: 'open',
        description: 'Massive coordinated 8v8 RTS warfare using the authorized MTP Launcher package.',
      },
      {
        title: 'Horizon Alpine Time Attack',
        gameTitle: 'Forza Horizon 5',
        eventType: 'Community Challenge',
        startDate: '2026-12-18',
        endDate: '2027-01-04',
        prizePool: 'Exclusive MTP Badge + 2,500 XP',
        participantsCount: 2150,
        status: 'live',
        description: 'Set your cleanest rain-soaked downhill sector time and share telemetry replays.',
      },
      {
        title: 'Veloren Airship Expedition Night',
        gameTitle: 'Veloren',
        eventType: 'Co-op Raid',
        startDate: '2026-12-19',
        endDate: '2026-12-19',
        prizePool: '1,000 XP + Explorer Crest',
        participantsCount: 410,
        status: 'upcoming',
        description: 'Join a 32-player community expedition across procedural mountain dungeons with live group voice.',
      },
    ]);
  }

  const [{ value: achCount }] = await db.select({ value: count() }).from(achievements);
  if (achCount === 0) {
    const insertedAch = await db
      .insert(achievements)
      .values([
        { code: 'FIRST_LIBRARY', title: 'Curator’s Shelf', description: 'Add your first game to your MTP Library.', xpReward: 150, category: 'Library' },
        { code: 'OSS_INSTALL', title: 'Verified Installer', description: 'Install an authorized open-source game via the MTP Launcher flow.', xpReward: 250, category: 'Launcher' },
        { code: 'CRITIC_VOICE', title: 'Verified Critic', description: 'Publish a helpful review on any catalogue title.', xpReward: 200, category: 'Community' },
        { code: 'SQUAD_COMMS', title: 'Clear Comms', description: 'Start or join a real-time WebRTC voice or video call.', xpReward: 250, category: 'Communication' },
        { code: 'WISHLIST_SCOUT', title: 'Horizon Scout', description: 'Bookmark 3 or more titles to your Wishlist.', xpReward: 100, category: 'Store' },
        { code: 'FRIEND_CIRCLE', title: 'Squad Builder', description: 'Connect with a friend in the MTP Social Hub.', xpReward: 150, category: 'Social' },
      ])
      .onConflictDoNothing()
      .returning();

    const firstUser = await db.select().from(users).where(eq(users.username, 'kieran_v')).limit(1);
    if (firstUser.length && insertedAch.length >= 2) {
      await db
        .insert(userAchievements)
        .values([
          { userId: firstUser[0].id, achievementId: insertedAch[0].id },
          { userId: firstUser[0].id, achievementId: insertedAch[1].id },
        ])
        .onConflictDoNothing();
    }
  }
}

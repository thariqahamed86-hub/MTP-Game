import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { games, newsArticles } from '../db/schema.ts';
import {
  htmlToCleanParagraphs,
  isSeedGenericSpecs,
  mergeSystemSpecs,
  needsOfficialDetailsEnrichment,
  parseSteamPcRequirements,
  parseSteamSupportedLanguages,
  parseStorageSizeGb,
  stripHtmlTags,
} from '../utils/gameDetailsParser.ts';
import {
  classifyTrailerUrl,
  dedupeMediaUrls,
  isGenericPlaceholderAsset,
  isSafeMediaUrl,
  normalizeGameSearchTitle,
  parseTrailerField,
  serializeTrailers,
} from '../utils/mediaHelpers.ts';
import type { SystemSpecs, TrailerItem } from '../types/mtp.ts';

export interface ResolvedGameMedia {
  coverArt: string;
  heroBanner: string;
  screenshots: string[];
  trailers: TrailerItem[];
  subtitle?: string;
  description?: string;
  minSpecs?: Partial<SystemSpecs>;
  recSpecs?: Partial<SystemSpecs>;
  developer?: string;
  publisher?: string;
  releaseDate?: string;
  languages?: string[];
  platforms?: string[];
  tags?: string[];
  sizeGb?: number;
  officialStoreUrl?: string;
}

// Curated exact Steam AppIDs for flagship and multi-edition titles so search never hits a DLC or soundtrack
const KNOWN_STEAM_APP_IDS: Record<string, number> = {
  'grand theft auto v': 271590,
  'counter-strike 2': 730,
  'pubg: battlegrounds': 578080,
  'call of duty: modern warfare iii': 2519060,
  'red dead redemption 2': 1174180,
  'ea sports fc 25': 2669320,
  'elden ring: shadow of the erdtree': 1245620,
  'asphalt legends unite': 1815780,
  'cyberpunk 2077: ultimate edition': 1091500,
  "marvel's spider-man remastered": 1817070,
  'forza horizon 5': 1551360,
  'zero-k': 334920,
  'the long dark': 305620,
  'marvel rivals': 2767030,
  'wreckfest': 228380,
  'outlast trials': 1304930,
  "death stranding director's cut": 1850570,
  'death stranding director’s cut': 1850570,
  'unciv': 1258210,
  "don't starve together": 322330,
  'don’t starve together': 322330,
  'blue prince': 1569580,
  'trackmania': 2225070,
  'lethal company': 1966720,
  'starfield': 1716740,
  'widelands': 2113460,
  'project zomboid': 108600,
  'clair obscur: expedition 33': 1903340,
  'need for speed heat': 1222680,
  'alien: isolation': 214490,
  "assassin's creed mirage": 3035570,
  'assassin’s creed mirage': 3035570,
  'frostpunk 2': 1601580,
  'sons of the forest': 1326470,
  'split fiction': 2001120,
  'the crew motorfest': 2698940,
  'dead space remake': 1693980,
  'fallout 4': 377160,
  'palworld': 1623730,
  'beamng.drive': 284160,
  'phasmophobia': 739630,
  'the elder scrolls v: skyrim se': 489830,
  'xcom 2': 268500,
  'terraria': 105600,
  'doom: the dark ages': 3017860,
  'mini metro': 287980,
  'dirt rally 2.0': 690790,
  'silent hill 2': 2124490,
  'horizon forbidden west': 2420110,
  'crusader kings iii': 1158310,
  'rust': 252490,
  'sid meier’s civilization vii': 1295660,
  "sid meier's civilization vii": 1295660,
  '7 billion humans': 792100,
  'f1 24': 2488620,
  'no man’s sky': 275850,
  "no man's sky": 275850,
  'total war: warhammer iii': 1142710,
  'valheim': 892970,
  'kingdom come: deliverance ii': 1771300,
  'while true: learn()': 619150,
  'assetto corsa competizione': 805550,
  'resident evil 4 remake': 2050650,
  'thrive': 1779200,
  'stellaris': 281990,
  'subnautica': 264710,
  'monster hunter wilds': 2246340,
  'baldur’s gate 3': 1086940,
  "baldur's gate 3": 1086940,
  'the witcher 3: wild hunt': 292030,
  'apex legends': 1172470,
  'dota 2': 570,
  'hollow knight': 367520,
  'hades': 1145360,
  'hades ii': 1145350,
  'stardew valley': 413150,
  'openttd': 1536610,
  'mindustry': 1127400,
  'battle for wesnoth': 599390,
  'the battle for wesnoth': 599390,
  'warzone 2100': 1241950,
  'endless sky': 404410,
  'shattered pixel dungeon': 1769170,
  'supertuxkart': 2466720,
  'god of war': 1593500,
  'god of war ragnarök': 2322010,
  'ghost of tsushima': 2215430,
  'sekiro: shadows die twice': 814380,
  'helldivers 2': 553850,
  'destiny 2': 1085660,
  'warframe': 230410,
  'war thunder': 236390,
  'rocket league': 252950,
  'overwatch 2': 2357570,
  'rainbow six siege': 359550,
  'tom clancy’s rainbow six siege': 359550,
  'team fortress 2': 440,
  'left 4 dead 2': 550,
  'portal 2': 620,
  'half-life: alyx': 546560,
  'celeste': 504230,
  'cuphead': 268910,
  'dead cells': 588650,
  'slay the spire': 646570,
  'balatro': 2379780,
  'vampire survivors': 1794680,
  'factorio': 427520,
  'satisfactory': 526870,
  'rimworld': 294100,
  'cities: skylines': 255710,
  'cities: skylines ii': 949230,
  'euro truck simulator 2': 227300,
  'microsoft flight simulator': 1250410,
  'kerbal space program': 220200,
  'among us': 945360,
  'fall guys': 1097150,
  'it takes two': 1426210,
  'deep rock galactic': 548430,
  'sea of thieves': 1172620,
  'the sims 4': 1222670,
  'nba 2k25': 2878980,
  'madden nfl 25': 2582560,
  'wwe 2k25': 2878960,
  'tekken 8': 1778820,
  'street fighter 6': 1364780,
  'mortal kombat 1': 1971870,
  'granblue fantasy: relink': 881020,
  'persona 5 royal': 1687950,
  'metaphor: refantazio': 2679460,
  'final fantasy vii remake intergrade': 1462040,
  'black myth: wukong': 2358720,
  'hollow knight: silksong': 1030300,
  'grand theft auto vi': 271590,
  'disco elysium - the final cut': 632470,
  'pga tour 2k23': 1588010,
  "tmnt: shredder's revenge": 1361510,
  'tmnt: shredder’s revenge': 1361510,
  'dying light 2 stay human': 534380,
  's.t.a.l.k.e.r. 2: heart of chornobyl': 1643320,
};

interface NonSteamOverride {
  freetogameId?: number;
  nativeTrailers?: TrailerItem[];
  youtubeTrailers: Array<{ id: string; title: string }>;
  coverArt?: string;
  heroBanner?: string;
  screenshots?: string[];
  subtitle?: string;
  description?: string;
  developer?: string;
  publisher?: string;
  releaseDate?: string;
  languages?: string[];
  platforms?: string[];
  tags?: string[];
  sizeGb?: number;
  minSpecs?: SystemSpecs;
  recSpecs?: SystemSpecs;
}

// Verified official non-Steam media, publisher overviews, and authentic PC system requirements
const NON_STEAM_OVERRIDES: Record<string, NonSteamOverride> = {
  'minecraft: java & bedrock edition': {
    nativeTrailers: [
      {
        title: 'Minecraft Official Gameplay Trailer',
        url: 'https://vulcan.dl.playstation.net/img/rnd/202501/3121/bae1bbdccaf8f2e0165d068a180769ccfb4da1bd4ecab910.mp4',
        kind: 'mp4',
        poster:
          'https://vulcan.dl.playstation.net/img/rnd/202501/3121/b0703f70eb96967eb4f2da26b0913f152917fc427a81115e.png',
      },
    ],
    youtubeTrailers: [
      { id: 'MmB9b5njVbA', title: 'Official Minecraft Trailer' },
      { id: 'Rla3FUlxJdE', title: 'Minecraft: Trails & Tales Official Trailer' },
    ],
    coverArt: 'https://i.ytimg.com/vi/MmB9b5njVbA/maxresdefault.jpg',
    heroBanner: 'https://i.ytimg.com/vi/MmB9b5njVbA/maxresdefault.jpg',
    screenshots: [
      'https://i.ytimg.com/vi/MmB9b5njVbA/maxresdefault.jpg',
      'https://i.ytimg.com/vi/Rla3FUlxJdE/maxresdefault.jpg',
      'https://i.ytimg.com/vi/1DhWXAiNgfQ/hqdefault.jpg',
    ],
    developer: 'Mojang Studios',
    publisher: 'Xbox Game Studios',
    releaseDate: '2011-11-18',
    sizeGb: 4,
    languages: [
      'English', 'Hindi', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Japanese', 'Korean', 'Simplified Chinese', 'Russian', 'Polish', 'Turkish',
    ],
    platforms: ['Windows', 'macOS', 'Linux', 'PlayStation', 'Xbox', 'Nintendo Switch', 'Android', 'iOS'],
    tags: ['Sandbox', 'Survival', 'Crafting', 'Cross-Platform Multiplayer', 'Creative', 'Open World', 'Moddable'],
    description:
      'Create, explore, survive, and repeat. Minecraft: Java & Bedrock Edition gives you access to both flagship PC editions from one unified launcher, letting you switch seamlessly between Java community servers and cross-platform Bedrock play with friends on console, mobile, and PC.\n\nExplore infinite procedurally generated worlds filled with lush caves, towering mountain peaks, ancient deep-dark cities, and treacherous Nether fortresses. Gather resources, craft tools and redstone contraptions, brew potions, and build anything from a humble timber cabin to sprawling megastructures.\n\n• Survival Mode: Craft weapons and armor to fend off nocturnal mobs, venture into the Nether, and defeat the Ender Dragon.\n• Creative Mode: Build without limits using unlimited resources, flight, and community-authored worlds.\n• Multiplayer & Realms: Team up with friends on cross-play Bedrock worlds or host customized Java modded servers.',
    minSpecs: {
      os: 'Windows 10 (1903+) 64-bit / macOS 10.14.5 / Linux 64-bit',
      cpu: 'Intel Core i3-3210 3.2 GHz / AMD A8-7600 APU 3.1 GHz or equivalent',
      ram: '4 GB RAM',
      gpu: 'Intel HD Graphics 4000 (Ivy Bridge) / AMD Radeon R5 series (OpenGL 4.4)',
      storage: '4 GB available space (HDD)',
      network: 'Broadband Internet connection for downloading files and online play',
      notes: 'Java Edition supports Windows, macOS & Linux; Bedrock Edition requires Windows 10/11',
    },
    recSpecs: {
      os: 'Windows 11 64-bit / macOS 13+ / Ubuntu 22.04 LTS',
      cpu: 'Intel Core i5-4690 3.5 GHz / AMD A10-7800 APU 3.5 GHz or equivalent',
      ram: '8 GB RAM',
      gpu: 'NVIDIA GeForce 700 Series / AMD Radeon Rx 200 Series (OpenGL 4.5) or RTX GPU for Ray Tracing',
      storage: '4 GB SSD available space',
      network: 'Broadband Internet connection for Realms and multiplayer servers',
      notes: 'Bedrock Ray Tracing requires DirectX 12 hardware ray-tracing capable GPU (RTX 2060+ / RX 6600+)',
    },
  },
  fortnite: {
    freetogameId: 57,
    nativeTrailers: [
      {
        title: 'Fortnite Official Hero Trailer',
        url: 'https://cdn.trailers.xboxservices.com/trailers/00000000-0000-0000-0000-000000000000/xbox/prod/videos/mainprofile/70702278257994163/3cbc0f2f-46e3-4c92-a4b8-35fde7fc6a5b/manifest.m3u8',
        kind: 'hls',
        poster:
          'https://store-images.s-microsoft.com/image/apps.63981.70702278257994163.d090ab68-ae28-4297-8757-a73a0626a1c2.e8e938ed-965a-42f1-9bf5-92eaa2bff57d',
      },
    ],
    youtubeTrailers: [
      { id: '2gUtfBmw86Y', title: 'Fortnite Battle Royale Official Trailer' },
    ],
    developer: 'Epic Games',
    publisher: 'Epic Games',
    releaseDate: '2017-07-25',
    sizeGb: 55,
    languages: [
      'English', 'Arabic', 'French', 'German', 'Italian', 'Japanese', 'Korean', 'Polish', 'Portuguese - Brazil', 'Russian', 'Spanish', 'Turkish',
    ],
    platforms: ['Windows', 'PlayStation', 'Xbox', 'Nintendo Switch', 'Android'],
    tags: ['Battle Royale', 'Zero Build', 'Cross-Platform Multiplayer', 'Third-Person Shooter', 'Creative', 'Free to Play'],
    description:
      'Create, play, and battle with friends for free in Fortnite. Be the last player standing in Battle Royale and Zero Build, experience live concerts and events, or discover over a million creator-made experiences including racing, parkour, zombie survival, and more.\n\nPowered by Unreal Engine 5 with Nanite virtualized geometry and Lumen global illumination on supported hardware, Fortnite continuously evolves through seasonal Chapters featuring new islands, mythic weapons, vehicles, and squad mechanics.\n\n• Battle Royale & Zero Build: Drop into a 100-player island solo, in duos, trios, or squads with full cross-platform progression.\n• LEGO Fortnite, Rocket Racing & Fortnite Festival: Multiple built-in official experiences alongside thousands of UEFN creator islands.',
    minSpecs: {
      os: 'Windows 10 64-bit version 1703 or higher',
      cpu: 'Intel Core i3-3225 3.3 GHz or AMD equivalent',
      ram: '8 GB RAM',
      gpu: 'Intel HD 4000 on PC; AMD Radeon Vega 8',
      directx: 'DirectX 11',
      network: 'Broadband Internet connection',
      storage: '55 GB available space',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit',
      cpu: 'Intel Core i5-7300U 3.5 GHz / AMD Ryzen 3 3300U or equivalent',
      ram: '16 GB RAM',
      gpu: 'NVIDIA GeForce GTX 960 / AMD Radeon R9 280 or equivalent DX11 GPU (2 GB VRAM)',
      directx: 'DirectX 12 (required for Nanite & Lumen)',
      network: 'Broadband Internet connection',
      storage: '55 GB NVMe SSD space',
      notes: 'Epic Quality Preset recommends NVIDIA RTX 3070 / AMD RX 6700 XT with NVMe SSD',
    },
  },
  valorant: {
    freetogameId: 466,
    nativeTrailers: [
      {
        title: 'VALORANT Official Trailer',
        url: 'https://cdn.trailers.xboxservices.com/trailers/00000000-0000-0000-0000-000000000000/xbox/prod/videos/mainprofile/13898029070941789/96f5d467-564d-4c65-92f8-6a890faedab8/manifest.m3u8',
        kind: 'hls',
        poster:
          'https://store-images.s-microsoft.com/image/apps.42205.13898029070941789.8d58b251-455c-4993-a1fd-1d77e8261eaf.65b38801-4c51-4d84-86b6-b6c699da92d5',
      },
    ],
    youtubeTrailers: [
      { id: 'e_E9W2vsRbQ', title: 'VALORANT Official Launch Gameplay Trailer' },
    ],
    developer: 'Riot Games',
    publisher: 'Riot Games',
    releaseDate: '2020-06-02',
    sizeGb: 30,
    languages: [
      'English', 'Arabic', 'French', 'German', 'Indonesian', 'Italian', 'Japanese', 'Korean', 'Polish', 'Portuguese - Brazil', 'Russian', 'Spanish', 'Thai', 'Turkish', 'Vietnamese',
    ],
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    tags: ['Tactical Shooter', '5v5', 'Hero Shooter', 'Competitive', 'Esports', 'Free to Play'],
    description:
      'Blend your style and experience on a global, competitive stage. You have 13 rounds to attack and defend your side using sharp gunplay and tactical abilities. With one life per round, you need to think faster than your opponent if you want to survive across Competitive, Unrated, Deathmatch, and Spike Rush modes.\n\nMore than guns and bullets, you choose an Agent armed with adaptive, swift, and lethal abilities that create opportunities to let your gunplay shine. Every map is purpose-built for team strategies, spectacular plays, and clutch moments backed by 128-tick global servers and Riot Vanguard anti-cheat.\n\n• 5v5 Character-Based Tactical FPS: Master Duelists, Initiators, Controllers, and Sentinels.\n• Built for High-FPS Precision: Engineered to run smoothly at 60–144+ FPS across a huge range of PC hardware.',
    minSpecs: {
      os: 'Windows 10 (Build 19041+) 64-bit or Windows 11 64-bit',
      cpu: 'Intel Core 2 Duo E8400 / AMD Athlon 200GE',
      ram: '4 GB RAM',
      gpu: 'Intel HD 4000 / AMD Radeon R5 200 (1 GB VRAM)',
      directx: 'DirectX 11',
      network: 'Broadband Internet connection',
      storage: '30 GB available space',
      notes: 'Windows 11 requires TPM 2.0 and UEFI Secure Boot enabled for Riot Vanguard',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit',
      cpu: 'Intel Core i3-4150 / AMD Ryzen 3 1200 (144+ FPS: Core i5-9400F / Ryzen 5 2600X)',
      ram: '4 GB RAM (8 GB recommended for multitasking)',
      gpu: 'NVIDIA GeForce GT 730 / AMD Radeon R7 240 (144+ FPS: GTX 1050 Ti / Radeon R7 370)',
      directx: 'DirectX 11',
      network: 'Broadband Internet connection',
      storage: '30 GB SSD space',
    },
  },
  'genshin impact': {
    freetogameId: 475,
    youtubeTrailers: [
      { id: 'HLUY1nICQRY', title: 'Genshin Impact Official Launch Trailer' },
    ],
    developer: 'HoYoverse (miHoYo)',
    publisher: 'Cognosphere / HoYoverse',
    releaseDate: '2020-09-28',
    sizeGb: 95,
    languages: [
      'English', 'Simplified Chinese', 'Traditional Chinese', 'Japanese', 'Korean', 'French', 'German', 'Spanish', 'Portuguese', 'Russian', 'Indonesian', 'Thai', 'Vietnamese', 'Turkish', 'Italian',
    ],
    platforms: ['Windows', 'PlayStation', 'Xbox', 'Android', 'iOS'],
    tags: ['Open World', 'Action RPG', 'Anime', 'Co-op', 'Cross-Platform', 'Free to Play'],
    description:
      'Step into Teyvat, a vast world teeming with life and flowing with elemental energy. You and your sibling arrived here from another world; separated by an unknown god, stripped of your powers, and cast into a deep slumber, you now awake to a world very different from when you first arrived.\n\nJourney across seven distinct nations—Mondstadt, Liyue, Inazuma, Sumeru, Fontaine, Natlan, and beyond—to seek answers from The Seven, the gods of each element. Climb any mountain, swim across any river, and glide over the world below while uncovering secrets, world quests, and elemental puzzles.\n\n• Elemental Combat System: Harness Anemo, Electro, Hydro, Pyro, Cryo, Dendro, and Geo to trigger tactical reactions.\n• Co-op & Cross-Save: Adventure solo or invite up to three friends across PC, PlayStation, Xbox, and mobile with shared progression.',
    minSpecs: {
      os: 'Windows 10 64-bit',
      cpu: 'Intel Core i5 (6th Gen) or equivalent AMD Ryzen processor',
      ram: '8 GB RAM',
      gpu: 'NVIDIA GeForce GT 1030 or equivalent discrete graphics card',
      directx: 'DirectX 11',
      network: 'Broadband Internet connection',
      storage: '95 GB available space (150 GB recommended during major patches)',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit',
      cpu: 'Intel Core i7 (7th Gen) or AMD Ryzen 5000 series or higher',
      ram: '16 GB RAM',
      gpu: 'NVIDIA GeForce GTX 1060 6GB or better',
      directx: 'DirectX 11',
      network: 'Broadband Internet connection',
      storage: '150 GB SSD available space',
    },
  },
  roblox: {
    youtubeTrailers: [
      { id: 'eAvXhNlO-rA', title: 'Roblox Official Trailer' },
    ],
    coverArt: 'https://i.ytimg.com/vi/eAvXhNlO-rA/maxresdefault.jpg',
    heroBanner: 'https://i.ytimg.com/vi/eAvXhNlO-rA/maxresdefault.jpg',
    screenshots: [
      'https://i.ytimg.com/vi/eAvXhNlO-rA/maxresdefault.jpg',
    ],
    developer: 'Roblox Corporation',
    publisher: 'Roblox Corporation',
    releaseDate: '2006-09-01',
    sizeGb: 2,
    languages: [
      'English', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Japanese', 'Korean', 'Simplified Chinese', 'Indonesian', 'Polish', 'Turkish', 'Vietnamese',
    ],
    platforms: ['Windows', 'macOS', 'PlayStation', 'Xbox', 'Android', 'iOS'],
    tags: ['Sandbox', 'Social', 'User-Generated Content', 'Cross-Platform Multiplayer', 'Free to Play'],
    description:
      'Roblox is the ultimate virtual universe that lets you create, share experiences with friends, and be anything you can imagine. Join millions of players and discover an infinite variety of immersive experiences created by a global community.\n\nAlready have an account? Log in with your existing Roblox profile and explore everything from competitive obbies, roleplay cities, and tycoon simulators to FPS arenas and horror adventures—with full cross-platform support across PC, console, and mobile.\n\n• Millions of Experiences: Jump into new community-built worlds every day.\n• Roblox Studio Included on PC & Mac: Build and script your own 3D experiences in Luau.',
    minSpecs: {
      os: 'Windows 10 64-bit or macOS 10.13 (High Sierra) and newer',
      cpu: '1.6 GHz or better processor (2005 or newer)',
      ram: '1 GB RAM (4 GB recommended on Windows 10)',
      gpu: 'DirectX 10 Feature Level 10.0 compatible GPU (less than 5 years old)',
      directx: 'DirectX 10 / 11',
      network: '4–8 Mb/s minimum broadband Internet connection',
      storage: '1 GB available space',
    },
    recSpecs: {
      os: 'Windows 11 64-bit / macOS 13+',
      cpu: 'Intel Core i5 / AMD Ryzen 5 or Apple Silicon M1+',
      ram: '8 GB RAM',
      gpu: 'NVIDIA GeForce GTX 1050 / AMD Radeon RX 560 or equivalent',
      directx: 'DirectX 11',
      network: '25+ Mb/s broadband Internet connection',
      storage: '4 GB SSD space (with experience cache)',
    },
  },
  'free fire max': {
    youtubeTrailers: [
      { id: 'oq2Rz2I11l0', title: 'Free Fire MAX Official Gameplay Trailer' },
    ],
    coverArt: 'https://i.ytimg.com/vi/oq2Rz2I11l0/maxresdefault.jpg',
    heroBanner: 'https://i.ytimg.com/vi/oq2Rz2I11l0/maxresdefault.jpg',
    screenshots: [
      'https://i.ytimg.com/vi/oq2Rz2I11l0/maxresdefault.jpg',
    ],
    developer: '111dots Studio / Garena',
    publisher: 'Garena International',
    releaseDate: '2021-09-28',
    sizeGb: 2.5,
    languages: ['English', 'Hindi', 'Indonesian', 'Portuguese', 'Spanish', 'Thai', 'Vietnamese', 'Arabic'],
    platforms: ['Android', 'iOS', 'Windows (Google Play Games)'],
    tags: ['Battle Royale', 'Clash Squad 4v4', 'Survival Shooter', 'Action', 'Free to Play'],
    description:
      'Free Fire MAX is designed exclusively to deliver a premium gameplay experience in a Battle Royale. Enjoy a variety of exciting game modes with all Free Fire players via exclusive Firelink technology, featuring Ultra HD resolutions, upgraded weapon animations, and breathtaking visual effects.\n\nFifty players parachute onto a remote island where there is only one winner. Over ten minutes of fast-paced action, scavenge weapons, stay in the safe zone, loot your enemies, and call in airdrops while coordinating 4-player squads with built-in voice chat.\n\n• 4v4 Clash Squad: Fast-paced economy-driven round combat where teamwork decides every match.\n• Craftland & Firelink: Design custom maps to share with friends while keeping full account parity with Free Fire.',
    minSpecs: {
      os: 'Android 4.4+ / iOS 11+ / Windows 10 (via Google Play Games PC)',
      cpu: 'Dual-Core 1.2 GHz (Mobile) / 4-core x86 CPU (PC)',
      ram: '2 GB RAM (Mobile) / 8 GB RAM (PC)',
      gpu: 'Adreno 506 / Mali-G71 or Intel UHD Graphics 630 (PC)',
      network: 'Stable 4G / Wi-Fi broadband connection',
      storage: '2.5 GB available space',
    },
    recSpecs: {
      os: 'Android 11+ / iOS 15+ / Windows 11 (Google Play Games PC)',
      cpu: 'Snapdragon 778G / Apple A14+ or Intel Core i5 (PC)',
      ram: '4 GB+ RAM (Mobile) / 16 GB RAM (PC)',
      gpu: 'Adreno 642L+ / Dedicated GTX 1050+ (PC)',
      network: 'Low-latency 5G / Fiber broadband',
      storage: '4 GB available space (with HD resource packs)',
    },
  },
  'starcraft ii': {
    freetogameId: 217,
    youtubeTrailers: [
      { id: 'MVbeoSPqRs4', title: 'StarCraft II Official Cinematic Trailer' },
    ],
    coverArt: 'https://i.ytimg.com/vi/MVbeoSPqRs4/hqdefault.jpg',
    heroBanner: 'https://i.ytimg.com/vi/MVbeoSPqRs4/hqdefault.jpg',
    developer: 'Blizzard Entertainment',
    publisher: 'Blizzard Entertainment',
    releaseDate: '2010-07-27',
    sizeGb: 30,
    languages: [
      'English', 'French', 'German', 'Spanish', 'Italian', 'Polish', 'Russian', 'Korean', 'Simplified Chinese', 'Traditional Chinese', 'Portuguese - Brazil',
    ],
    platforms: ['Windows', 'macOS'],
    tags: ['Real-Time Strategy', 'Sci-Fi', 'Esports', 'Competitive Multiplayer', 'Co-op', 'Story Rich'],
    description:
      'Experience the game that redefined the real-time strategy genre. Terran, Zerg, or Protoss—the galaxy is yours to conquer in StarCraft II, featuring the complete Wings of Liberty story campaign and full ranked multiplayer ladder free to play.\n\nCommand vast mechanized armies, swarming alien broods, or psionic Protoss fleets in lightning-fast macro and micro battles. Team up with a friend in Co-op Commanders to level up iconic heroes, or explore thousands of community Arcade mods including Tower Defense and Direct Strike.',
    minSpecs: {
      os: 'Windows 7 / Windows 8 / Windows 10 64-bit / macOS 10.15+',
      cpu: 'Intel Core 2 Duo / AMD Athlon 64 X2 5600+',
      ram: '2 GB RAM',
      gpu: 'NVIDIA GeForce 7600 GT / ATI Radeon HD 2600 XT / Intel HD Graphics 3000',
      network: 'Broadband Internet connection',
      storage: '30 GB available hard drive space',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit / macOS 12+',
      cpu: 'Intel Core i5 / AMD FX Series Processor or better',
      ram: '4 GB RAM (8 GB recommended)',
      gpu: 'NVIDIA GeForce GTX 650 / AMD Radeon HD 7790 or better',
      network: 'Broadband Internet connection',
      storage: '30 GB SSD space',
    },
  },
  'alan wake 2': {
    youtubeTrailers: [
      { id: 'dlQ3FeNu5Yw', title: 'Alan Wake 2 Official Reveal & Gameplay Trailer' },
    ],
    coverArt: 'https://i.ytimg.com/vi/dlQ3FeNu5Yw/maxresdefault.jpg',
    heroBanner: 'https://i.ytimg.com/vi/dlQ3FeNu5Yw/maxresdefault.jpg',
    screenshots: [
      'https://i.ytimg.com/vi/dlQ3FeNu5Yw/maxresdefault.jpg',
    ],
    developer: 'Remedy Entertainment',
    publisher: 'Epic Games Publishing',
    releaseDate: '2023-10-27',
    sizeGb: 90,
    languages: [
      'English', 'French', 'German', 'Spanish', 'Italian', 'Japanese', 'Korean', 'Polish', 'Portuguese - Brazil', 'Russian', 'Simplified Chinese', 'Traditional Chinese', 'Ukrainian',
    ],
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    tags: ['Survival Horror', 'Psychological Thriller', 'Story Rich', 'Singleplayer', 'Ray Tracing', 'Atmospheric'],
    description:
      'A string of ritualistic murders threatens Bright Falls, a small-town community surrounded by Pacific Northwest wilderness. Saga Anderson, an accomplished FBI profiler with a reputation for solving impossible cases, arrives to investigate the murders—only to discover pages of a horror story that start to come true around her.\n\nAlan Wake, a lost writer trapped in a nightmare beyond our world, writes a dark story in an attempt to shape the reality around him and escape his prison. Play both intertwined campaigns in any order you choose, wielding light as your ultimate weapon and refuge against supernatural darkness.',
    minSpecs: {
      os: 'Windows 10/11 64-bit',
      cpu: 'Intel Core i5-7600K or AMD equivalent',
      ram: '16 GB RAM',
      gpu: 'NVIDIA GeForce RTX 2060 / AMD Radeon RX 6600 (6 GB VRAM)',
      directx: 'DirectX 12',
      storage: '90 GB SSD available space',
      notes: '1080p 30 FPS Low preset with DLSS/FSR2 Quality; SSD strongly required',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit',
      cpu: 'AMD Ryzen 7 3700X or Intel equivalent',
      ram: '16 GB RAM',
      gpu: 'NVIDIA GeForce RTX 3070 / AMD Radeon RX 6700 XT (8 GB VRAM)',
      directx: 'DirectX 12',
      storage: '90 GB NVMe SSD space',
      notes: '1080p 60 FPS Medium preset with DLSS/FSR2 Performance; Path Tracing requires RTX 4070+',
    },
  },
  'league of legends': {
    freetogameId: 286,
    youtubeTrailers: [
      { id: 'IzMnCv_lPxI', title: 'League of Legends Official Gameplay Trailer' },
    ],
    developer: 'Riot Games',
    publisher: 'Riot Games',
    releaseDate: '2009-10-27',
    sizeGb: 22,
    languages: [
      'English', 'Korean', 'Japanese', 'French', 'German', 'Spanish', 'Italian', 'Polish', 'Portuguese - Brazil', 'Russian', 'Turkish', 'Vietnamese', 'Simplified Chinese',
    ],
    platforms: ['Windows', 'macOS'],
    tags: ['MOBA', '5v5', 'Esports', 'Strategy', 'Competitive', 'Free to Play'],
    description:
      'League of Legends is a team-based strategy game where two teams of five powerful champions face off to destroy the other’s base. Choose from over 160 champions to make epic plays, secure kills, and take down towers as you battle your way to victory on Summoner’s Rift.\n\nMaster five distinct roles—Top, Jungle, Mid, Bot, and Support—or jump into fast-paced ARAM teamfights and rotating Arena game modes. Regular balance updates, seasonal splits, and Clash tournaments keep competitive play fresh all year.',
    minSpecs: {
      os: 'Windows 10 (Build 19041+) 64-bit / macOS 10.13.6+',
      cpu: 'Intel Core i3-530 / AMD A6-3650 (SSE4 supported)',
      ram: '2 GB RAM (4 GB recommended)',
      gpu: 'NVIDIA GeForce 9600GT / AMD HD 6570 / Intel HD 4600 Integrated Graphics (1 GB VRAM)',
      directx: 'DirectX 11 Feature Level 10.0',
      network: 'Broadband Internet connection',
      storage: '22 GB available space (HDD)',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit / macOS 12+',
      cpu: 'Intel Core i5-3300 / AMD Ryzen 3 1200',
      ram: '4 GB RAM (8 GB recommended)',
      gpu: 'NVIDIA GeForce 560 / AMD Radeon HD 6950 / Intel UHD 630 Integrated Graphics (2 GB VRAM)',
      directx: 'DirectX 11 Feature Level 11.0',
      network: 'Broadband Internet connection',
      storage: '22 GB SSD space',
    },
  },
  'escape from tarkov: arena': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/en/2/20/Escape_from_Tarkov.jpg',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/en/2/20/Escape_from_Tarkov.jpg',
    developer: 'Battlestate Games',
    publisher: 'Battlestate Games',
    releaseDate: '2023-12-17',
    sizeGb: 35,
    languages: ['English', 'Russian', 'German', 'French', 'Spanish', 'Polish', 'Japanese', 'Korean', 'Simplified Chinese'],
    platforms: ['Windows'],
    tags: ['Hardcore FPS', 'Tactical Shooter', 'PvP Arena', 'Ballistics Simulation', 'Competitive'],
    description:
      'Escape from Tarkov: Arena is a standalone competitive first-person shooter combining the hardcore weapon handling, armor ballistics, and medical mechanics of Escape from Tarkov with rapid round-based PvP and PvE arena matches.\n\nCompete in TeamFight, BlastGang, CheckPoint, and LastHero across purpose-built close-quarters arenas set across Tarkov. Customize presets with authentic optics, ammunition calibers, and tactical rigs while syncing character progression directly with the main Escape from Tarkov experience.',
    minSpecs: {
      os: 'Windows 10 64-bit',
      cpu: 'Quad-core 3.2 GHz (Intel Core i5-8400 / AMD Ryzen 5 2600)',
      ram: '16 GB RAM',
      gpu: 'DX11 compatible graphics card with 6 GB VRAM (GTX 1060 / RX 580)',
      directx: 'DirectX 11',
      network: 'Permanent broadband Internet connection',
      storage: '35 GB available space (SSD recommended)',
    },
    recSpecs: {
      os: 'Windows 10/11 64-bit',
      cpu: 'Intel Core i7-10700 / AMD Ryzen 7 5800X3D',
      ram: '32 GB RAM',
      gpu: 'NVIDIA GeForce RTX 3070 / AMD Radeon RX 6800 (8+ GB VRAM)',
      directx: 'DirectX 11',
      network: 'Permanent broadband Internet connection',
      storage: '35 GB NVMe SSD space',
    },
  },
  '0 a.d. empires ascendant': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/commons/8/8e/0_A.D._alpha_25_-_playing_as_Spartans.jpg',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/commons/8/8e/0_A.D._alpha_25_-_playing_as_Spartans.jpg',
    screenshots: [
      'https://upload.wikimedia.org/wikipedia/commons/8/8e/0_A.D._alpha_25_-_playing_as_Spartans.jpg',
    ],
    developer: 'Wildfire Games',
    publisher: 'Wildfire Games (Open Source)',
    releaseDate: '2022-09-24',
    sizeGb: 3.2,
    languages: ['English', 'French', 'German', 'Spanish', 'Italian', 'Polish', 'Russian', 'Czech', 'Portuguese', 'Chinese'],
    platforms: ['Windows', 'macOS', 'Linux'],
    tags: ['Open Source', 'Historical RTS', 'Strategy', 'Multiplayer', 'Freeware', 'Moddable'],
    description:
      '0 A.D.: Empires Ascendant is a free, open-source historical real-time strategy game of ancient warfare set between 500 B.C. and 500 A.D. Lead one of thirteen historically researched civilizations—including the Athenians, Spartans, Romans, Mauryas, Carthaginians, Han, Persians, and Celts.\n\nGather resources, expand civic centers, train citizen-soldiers who both build and fight, research period-authentic technologies, and wage land and naval sieges in singleplayer skirmishes or online multiplayer matches. Distributed under GPLv2+ with built-in map editor and modding tools.',
    minSpecs: {
      os: 'Windows 10 / Ubuntu 20.04+ / macOS 10.15+',
      cpu: '1 GHz Intel or x86-64 compatible processor',
      ram: '2 GB RAM',
      gpu: 'OpenGL 2.1 capable GPU with 256 MB VRAM (GeForce 4 / Radeon 9000+)',
      storage: '3.2 GB available space',
      notes: '100% Free & Open Source (GPLv2+ code, CC BY-SA 3.0 art)',
    },
    recSpecs: {
      os: 'Windows 11 / Ubuntu 24.04 LTS / macOS 13+',
      cpu: 'Intel Core i5 / AMD Ryzen 3 (3.0 GHz+ multi-core)',
      ram: '8 GB RAM',
      gpu: 'Vulkan 1.1 / OpenGL 4.0 GPU with 2 GB VRAM',
      storage: '4 GB SSD available space',
    },
  },
  'luanti (minetest)': {
    youtubeTrailers: [],
    coverArt: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Minetest_logo.svg/960px-Minetest_logo.svg.png',
    heroBanner: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Minetest_logo.svg/960px-Minetest_logo.svg.png',
    screenshots: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Minetest_logo.svg/960px-Minetest_logo.svg.png',
    ],
    developer: 'Luanti Contributors',
    publisher: 'Luanti Project (LGPL-2.1)',
    releaseDate: '2024-11-10',
    sizeGb: 0.4,
    languages: ['English', 'German', 'French', 'Spanish', 'Russian', 'Japanese', 'Portuguese', 'Italian', 'Polish', 'Chinese'],
    platforms: ['Windows', 'macOS', 'Linux', 'Android'],
    tags: ['Open Source', 'Voxel Engine', 'Sandbox', 'Lua Modding', 'Multiplayer'],
    description:
      'Luanti (formerly Minetest) is an open-source voxel game creation platform and engine supporting massive 62,000 × 62,000 × 62,000 block worlds. Install complete community games and thousands of Lua mods directly from the built-in ContentDB.\n\nPlay solo or join hundreds of public multiplayer survival, creative, Skyblock, and RPG servers with ultra-lightweight performance on nearly any desktop, laptop, or Android device.',
    minSpecs: {
      os: 'Windows 8.1+ / Linux 64-bit / macOS 11+ / Android 6+',
      cpu: 'Dual-Core 1.5 GHz x86-64 or ARM64 processor',
      ram: '1 GB RAM',
      gpu: 'OpenGL 2.0 / OpenGL ES 2.0 compatible GPU',
      storage: '400 MB available space',
      notes: 'Open Source LGPLv2.1+ with integrated ContentDB package manager',
    },
    recSpecs: {
      os: 'Windows 11 / Ubuntu 24.04 / macOS 14',
      cpu: 'Quad-Core 2.6 GHz processor',
      ram: '4 GB RAM',
      gpu: 'OpenGL 3.3+ GPU with 1 GB VRAM (for dynamic shadows & shaders)',
      storage: '2 GB SSD space (for worlds and texture packs)',
    },
  },
  'openmw engine showcase': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/commons/3/38/Tes3Mod-logo-OpenMW.png',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/commons/3/38/Tes3Mod-logo-OpenMW.png',
    developer: 'OpenMW Team',
    publisher: 'OpenMW Project (GPLv3)',
    releaseDate: '2023-08-06',
    sizeGb: 0.5,
    languages: ['English', 'French', 'German', 'Polish', 'Russian', 'Spanish'],
    platforms: ['Windows', 'macOS', 'Linux'],
    tags: ['Open Source', 'RPG Engine', 'Moddable', '64-bit Native', 'Cross-Platform'],
    description:
      'OpenMW is a free, open-source, cross-platform RPG game engine reimplementation built from the ground up in C++ with OpenSceneGraph and Bullet physics. It delivers native 64-bit stability, modern widescreen resolutions, distant terrain rendering, advanced Lua scripting, and full OpenMW-CS world editing tools.\n\nRun completely original open-source games built on the OpenMW framework or modernize compatible TES3 data files with crisp shadows, water shaders, and high-frame-rate performance.',
    minSpecs: {
      os: 'Windows 10 64-bit / Linux 64-bit / macOS 10.15+',
      cpu: 'Dual-Core 2.0 GHz x86-64 processor',
      ram: '2 GB RAM',
      gpu: 'OpenGL 2.1 compatible GPU with 512 MB VRAM',
      storage: '500 MB available space',
      notes: 'Open Source GPLv3 engine + OpenMW-CS editor included',
    },
    recSpecs: {
      os: 'Windows 11 / Ubuntu 24.04 / macOS 14',
      cpu: 'Quad-Core 3.0 GHz+ processor',
      ram: '8 GB RAM',
      gpu: 'OpenGL 3.3+ GPU with 2 GB VRAM (GTX 1050 / RX 560+)',
      storage: '2 GB SSD space',
    },
  },
  'gcompris educational suite': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/commons/b/bf/Gcompris_0.61_screenshot.png',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/commons/b/bf/Gcompris_0.61_screenshot.png',
    developer: 'KDE Community',
    publisher: 'KDE e.V. (GPLv3)',
    releaseDate: '2024-02-21',
    sizeGb: 0.4,
    languages: ['English', 'Hindi', 'Tamil', 'Malayalam', 'French', 'Spanish', 'German', 'Italian', 'Portuguese', 'Arabic', 'Chinese'],
    platforms: ['Windows', 'macOS', 'Linux', 'Android'],
    tags: ['Educational', 'Open Source', 'Family Friendly', 'STEM', 'Ages 2-10'],
    description:
      'GCompris is a high-quality educational software suite maintained by the KDE community, comprising over 190 interactive learning activities for children aged 2 to 10. Topics cover computer discovery, reading, arithmetic, logic puzzles, geography, science experiments, music, and chess.\n\nCompletely free, ad-free, and privacy-respecting under the GNU GPLv3 license, GCompris is used by schools and families worldwide in over 40 languages.',
    minSpecs: {
      os: 'Windows 10 / Linux / macOS 11+ / Android 7+',
      cpu: '1.2 GHz Dual-Core processor',
      ram: '1 GB RAM',
      gpu: 'OpenGL 2.0 or software renderer',
      storage: '400 MB available space',
    },
    recSpecs: {
      os: 'Windows 11 / Ubuntu 24.04 / macOS 14',
      cpu: '2.0 GHz Dual-Core processor',
      ram: '2 GB RAM',
      gpu: 'Integrated GPU with OpenGL 3.0',
      storage: '600 MB available space (with optional voice packs)',
    },
  },
  'tuxmath command': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/commons/e/e6/TuxMath.png',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/commons/e/e6/TuxMath.png',
    developer: 'Tux4Kids',
    publisher: 'Tux4Kids (GPLv3)',
    releaseDate: '2011-05-03',
    sizeGb: 0.1,
    languages: ['English', 'French', 'Spanish', 'German', 'Italian', 'Polish', 'Hindi'],
    platforms: ['Windows', 'macOS', 'Linux'],
    tags: ['Educational', 'Math', 'Arcade', 'Open Source', 'Classroom'],
    description:
      'Tux, of Math Command (TuxMath) is a classic open-source educational arcade game where players defend Tux the penguin’s igloos from falling math-problem comets. Practice addition, subtraction, multiplication, division, negative numbers, and factoring across progressive training academy missions and LAN multiplayer contests.',
    minSpecs: {
      os: 'Windows 7+ / Linux / macOS',
      cpu: '1 GHz processor',
      ram: '512 MB RAM',
      gpu: 'SDL 2D graphics compatible display',
      storage: '100 MB available space',
    },
    recSpecs: {
      os: 'Windows 10/11 / Ubuntu 24.04',
      cpu: '1.6 GHz Dual-Core processor',
      ram: '1 GB RAM',
      gpu: 'Any integrated graphics adapter',
      storage: '150 MB available space',
    },
  },
  'nethack 3.6': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/commons/d/d6/NetHack.png',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/commons/d/d6/NetHack.png',
    developer: 'The NetHack DevTeam',
    publisher: 'NetHack General Public License',
    releaseDate: '2023-02-15',
    sizeGb: 0.1,
    languages: ['English'],
    platforms: ['Windows', 'macOS', 'Linux'],
    tags: ['Roguelike', 'Dungeon Crawler', 'Open Source', 'Turn-Based', 'Classic RPG'],
    description:
      'NetHack is the legendary single-player open-source roguelike dungeon exploration game in continuous development since 1987. Descend through more than 50 procedurally generated dungeon levels, identify mysterious potions and wands, tame companions, survive Gehennom, and ascend with the Amulet of Yendor.\n\nRenowned for its extraordinary emergent gameplay—where almost every creative interaction between items, monsters, and terrain has been anticipated by the developers.',
    minSpecs: {
      os: 'Windows 7+ / Linux / macOS / BSD',
      cpu: 'Any x86, x86-64, or ARM processor',
      ram: '128 MB RAM',
      gpu: 'Terminal ASCII or standard graphical tile display',
      storage: '50 MB available space',
    },
    recSpecs: {
      os: 'Windows 11 / Ubuntu 24.04 / macOS 14',
      cpu: 'Any modern processor',
      ram: '512 MB RAM',
      gpu: 'Any graphical display (supports high-DPI Qt/SDL tilesets)',
      storage: '100 MB available space',
    },
  },
  'torcs open racing': {
    youtubeTrailers: [],
    coverArt: 'https://upload.wikimedia.org/wikipedia/commons/3/36/Torcs-title.png',
    heroBanner: 'https://upload.wikimedia.org/wikipedia/commons/3/36/Torcs-title.png',
    developer: 'Bernhard Wymann & TORCS Team',
    publisher: 'TORCS Project (GPLv2)',
    releaseDate: '2019-06-15',
    sizeGb: 0.6,
    languages: ['English', 'French', 'German', 'Italian'],
    platforms: ['Windows', 'Linux', 'macOS'],
    tags: ['Open Source', 'Racing Simulation', 'AI Research', 'Motorsport'],
    description:
      'TORCS (The Open Racing Car Simulator) is a highly portable, open-source 3D motorsport simulator featuring over 50 distinct race cars, 20 circuits, and 50 AI opponents. Experience realistic tire slip, aerodynamics, suspension telemetry, and fuel/damage modeling—or write your own C++ autonomous driving bot for AI racing competitions.',
    minSpecs: {
      os: 'Windows 7+ / Linux 64-bit',
      cpu: '1.6 GHz processor',
      ram: '512 MB RAM',
      gpu: 'OpenGL 1.5 compatible GPU with 64 MB VRAM',
      storage: '600 MB available space',
    },
    recSpecs: {
      os: 'Windows 10/11 / Ubuntu 24.04 LTS',
      cpu: 'Intel Core i3 / AMD Ryzen 3 (2.4 GHz+)',
      ram: '4 GB RAM',
      gpu: 'OpenGL 3.0 GPU with 512 MB+ VRAM (steering wheel & gamepad supported)',
      storage: '1 GB available space',
    },
  },
};

interface FreeToGameSummary {
  id: number;
  title: string;
  thumbnail: string;
}

let ftgCatalogCache: FreeToGameSummary[] | null = null;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 8000,
  retries = 1,
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'MTP-Games-Media-Resolver/3.0 (+https://mtp.games)',
          Accept: 'application/json',
        },
      });
      if (res.status === 429 && attempt < retries) {
        clearTimeout(timer);
        await delay(1400 * (attempt + 1));
        continue;
      }
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      if (attempt < retries) {
        await delay(400);
        continue;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function checkUrlOk(url: string, timeoutMs = 4500): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function getFreeToGameCatalog(): Promise<FreeToGameSummary[]> {
  if (ftgCatalogCache) return ftgCatalogCache;
  const list = await fetchJsonWithTimeout<FreeToGameSummary[]>(
    'https://www.freetogame.com/api/games',
    7000,
  );
  ftgCatalogCache = Array.isArray(list) ? list : [];
  return ftgCatalogCache;
}

async function fetchFreeToGameDetail(id: number): Promise<ResolvedGameMedia | null> {
  const detail = await fetchJsonWithTimeout<{
    thumbnail?: string;
    short_description?: string;
    description?: string;
    developer?: string;
    publisher?: string;
    release_date?: string;
    genre?: string;
    platform?: string;
    game_url?: string;
    minimum_system_requirements?: {
      os?: string;
      processor?: string;
      memory?: string;
      graphics?: string;
      storage?: string;
    };
    screenshots?: Array<{ image?: string }>;
  }>(`https://www.freetogame.com/api/game?id=${id}`, 7000);
  if (!detail || !detail.thumbnail || !isSafeMediaUrl(detail.thumbnail)) return null;

  const shots = dedupeMediaUrls(
    (detail.screenshots || []).map((s) => s.image || ''),
  );

  const req = detail.minimum_system_requirements;
  const minSpecs: Partial<SystemSpecs> | undefined =
    req && (req.os || req.processor || req.graphics || req.memory)
      ? {
          os: req.os?.trim() || undefined,
          cpu: req.processor?.trim() || undefined,
          ram: req.memory?.trim() || undefined,
          gpu: req.graphics?.trim() || undefined,
          storage: req.storage?.trim() || undefined,
        }
      : undefined;

  const cleanedDesc = detail.description
    ? detail.description
        .replace(/\r\n?/g, '\n')
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter((p) => p.length > 15)
        .slice(0, 6)
        .join('\n\n')
    : undefined;

  return {
    coverArt: detail.thumbnail,
    heroBanner: shots[0] || detail.thumbnail,
    screenshots: shots.length ? shots : [detail.thumbnail],
    trailers: [],
    subtitle: detail.short_description?.trim().slice(0, 160) || undefined,
    description: cleanedDesc || detail.short_description?.trim() || undefined,
    developer: detail.developer?.trim() || undefined,
    publisher: detail.publisher?.trim() || undefined,
    releaseDate: detail.release_date?.trim() || undefined,
    minSpecs,
    sizeGb: parseStorageSizeGb(req?.storage) ?? undefined,
  };
}

function tokenOverlapScore(a: string, b: string): number {
  const cleanA = a.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const cleanB = b.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (!cleanA.length || !cleanB.length) return 0;
  if (cleanA.join(' ') === cleanB.join(' ')) return 1;
  const setB = new Set(cleanB);
  const matches = cleanA.filter((t) => setB.has(t)).length;
  return (2 * matches) / (cleanA.length + cleanB.length);
}

async function searchSteamAppId(title: string): Promise<number | null> {
  const key = title.trim().toLowerCase();
  if (KNOWN_STEAM_APP_IDS[key]) {
    return KNOWN_STEAM_APP_IDS[key];
  }

  const normalized = normalizeGameSearchTitle(title);
  if (KNOWN_STEAM_APP_IDS[normalized.toLowerCase()]) {
    return KNOWN_STEAM_APP_IDS[normalized.toLowerCase()];
  }

  const data = await fetchJsonWithTimeout<{
    items?: Array<{ id: number; name: string; type?: string }>;
  }>(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(normalized)}&l=english&cc=US`,
    7000,
  );

  if (!data?.items?.length) return null;

  let bestId: number | null = null;
  let bestScore = 0;
  for (const item of data.items.slice(0, 8)) {
    if (!item?.id || !item?.name) continue;
    // Skip soundtracks/demos when searching for base games
    if (/\b(soundtrack|ost|demo|playtest|dedicated server|artbook)\b/i.test(item.name)) {
      continue;
    }
    const score = Math.max(
      tokenOverlapScore(title, item.name),
      tokenOverlapScore(normalized, item.name),
    );
    if (score > bestScore) {
      bestScore = score;
      bestId = item.id;
    }
  }

  return bestScore >= 0.58 ? bestId : null;
}

interface SteamAppDetailsData {
  name?: string;
  header_image?: string;
  capsule_imagev5?: string;
  short_description?: string;
  about_the_game?: string;
  detailed_description?: string;
  supported_languages?: string;
  developers?: string[];
  publishers?: string[];
  platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
  categories?: Array<{ id?: number; description?: string }>;
  genres?: Array<{ id?: string; description?: string }>;
  release_date?: { coming_soon?: boolean; date?: string };
  pc_requirements?: { minimum?: string; recommended?: string } | unknown[];
  screenshots?: Array<{ path_full?: string; path_thumbnail?: string }>;
  movies?: Array<{
    name?: string;
    thumbnail?: string;
    hls_h264?: string;
    mp4?: { max?: string; '480'?: string };
    webm?: { max?: string; '480'?: string };
  }>;
}

async function fetchSteamAppMedia(appId: number): Promise<ResolvedGameMedia | null> {
  const payload = await fetchJsonWithTimeout<
    Record<
      string,
      {
        success?: boolean;
        data?: SteamAppDetailsData;
      }
    >
  >(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=english`, 9000, 2);

  const entry = payload?.[String(appId)];
  if (!entry?.success || !entry.data) return null;

  const d = entry.data;
  const coverArt = d.header_image && isSafeMediaUrl(d.header_image) ? d.header_image : '';
  if (!coverArt) return null;

  const screenshots = dedupeMediaUrls(
    (d.screenshots || [])
      .slice(0, 8)
      .map((s) => s.path_full || s.path_thumbnail || ''),
  );

  // Prefer high-res 1920x1080 official screenshot or library_hero for wide hero banners
  let heroBanner = screenshots[0] || coverArt;
  const libraryHero = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`;
  if (!screenshots.length && (await checkUrlOk(libraryHero))) {
    heroBanner = libraryHero;
  }

  const trailers: TrailerItem[] = [];
  for (const movie of (d.movies || []).slice(0, 3)) {
    const rawUrl =
      movie.mp4?.max ||
      movie.mp4?.['480'] ||
      movie.webm?.max ||
      movie.webm?.['480'] ||
      movie.hls_h264 ||
      '';
    if (!rawUrl) continue;
    const item = classifyTrailerUrl(
      rawUrl,
      movie.name || 'Official Trailer',
      movie.thumbnail,
    );
    if (item) trailers.push(item);
  }

  // Parse authentic official "About This Game", System Requirements, and Store Details
  const shortDesc = stripHtmlTags(d.short_description || '').slice(0, 260);
  const fullAbout =
    htmlToCleanParagraphs(d.about_the_game, 7, 2200) ||
    htmlToCleanParagraphs(d.detailed_description, 7, 2200);
  let description: string | undefined;
  if (fullAbout && fullAbout.length >= 140) {
    description =
      shortDesc && !fullAbout.toLowerCase().startsWith(shortDesc.slice(0, 45).toLowerCase())
        ? `${shortDesc}\n\n${fullAbout}`
        : fullAbout;
  } else {
    // Some AAA Steam pages (e.g. Cyberpunk 2077, Witcher 3, Overwatch 2) render about_the_game entirely as graphic banners.
    // Combine official Steam short_description with factual Wikipedia summary so players always get a complete overview.
    const wiki = d.name ? await fetchWikipediaSummary(d.name) : null;
    if (shortDesc && wiki?.description) {
      description = `${shortDesc}\n\n${wiki.description}`;
    } else {
      description = wiki?.description || shortDesc || undefined;
    }
  }

  const pcReq =
    d.pc_requirements && !Array.isArray(d.pc_requirements) ? d.pc_requirements : undefined;
  const minSpecs = parseSteamPcRequirements(pcReq?.minimum) ?? undefined;
  const recSpecs = parseSteamPcRequirements(pcReq?.recommended) ?? undefined;
  const sizeGb =
    parseStorageSizeGb(recSpecs?.storage) ??
    parseStorageSizeGb(minSpecs?.storage) ??
    undefined;

  const languages = parseSteamSupportedLanguages(d.supported_languages);

  const platforms: string[] = [];
  if (d.platforms?.windows) platforms.push('Windows');
  if (d.platforms?.mac) platforms.push('macOS');
  if (d.platforms?.linux) platforms.push('Linux');

  const tagSet = new Set<string>();
  const tags: string[] = [];
  for (const g of d.genres || []) {
    const label = g.description?.trim();
    if (label && !tagSet.has(label.toLowerCase())) {
      tagSet.add(label.toLowerCase());
      tags.push(label);
    }
  }
  for (const c of d.categories || []) {
    const label = c.description?.trim();
    if (!label || /family sharing|steam trading cards|captions available|stats/i.test(label)) {
      continue;
    }
    if (!tagSet.has(label.toLowerCase()) && tags.length < 10) {
      tagSet.add(label.toLowerCase());
      tags.push(label);
    }
  }

  const developer = (d.developers || []).map((s) => s.trim()).filter(Boolean).join(', ') || undefined;
  const publisher = (d.publishers || []).map((s) => s.trim()).filter(Boolean).join(', ') || undefined;
  const releaseDate =
    d.release_date?.date && d.release_date.date.trim().length >= 4
      ? d.release_date.date.trim()
      : undefined;

  return {
    coverArt,
    heroBanner,
    screenshots: screenshots.length ? screenshots : [coverArt],
    trailers,
    subtitle: shortDesc ? shortDesc.slice(0, 150) : undefined,
    description,
    minSpecs,
    recSpecs,
    developer,
    publisher,
    releaseDate,
    languages: languages.length ? languages : undefined,
    platforms: platforms.length ? platforms : undefined,
    tags: tags.length ? tags : undefined,
    sizeGb,
    officialStoreUrl: `https://store.steampowered.com/app/${appId}/`,
  };
}

async function fetchWikipediaSummary(
  title: string,
): Promise<{ image?: string; description?: string } | null> {
  const clean = normalizeGameSearchTitle(title);
  const candidates = [`${clean} (video game)`, clean];
  for (const candidate of candidates) {
    const data = await fetchJsonWithTimeout<{
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
      extract?: string;
      type?: string;
    }>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(candidate.replace(/\s+/g, '_'))}`,
      5000,
    );
    if (!data || data.type === 'disambiguation') continue;
    const img = data.originalimage?.source || data.thumbnail?.source || '';
    const validImg = img && isSafeMediaUrl(img) && !/\.svg(\?|$)/i.test(img) ? img : undefined;
    const extract = data.extract?.trim();
    if (validImg || (extract && extract.length > 100)) {
      return {
        image: validImg,
        description: extract && extract.length > 100 ? extract : undefined,
      };
    }
  }
  return null;
}

export async function resolveOfficialGameMedia(title: string): Promise<ResolvedGameMedia | null> {
  const key = title.trim().toLowerCase();

  // 1. Verified non-Steam flagship overrides (Minecraft, Fortnite, Valorant, Roblox, Genshin, etc.)
  const nonSteam = NON_STEAM_OVERRIDES[key];
  if (nonSteam) {
    let base: ResolvedGameMedia | null = null;
    if (nonSteam.freetogameId) {
      base = await fetchFreeToGameDetail(nonSteam.freetogameId);
    }

    const trailers: TrailerItem[] = [...(nonSteam.nativeTrailers || [])];
    for (const yt of nonSteam.youtubeTrailers) {
      const classified = classifyTrailerUrl(
        `https://www.youtube.com/watch?v=${yt.id}`,
        yt.title,
      );
      if (classified) trailers.push(classified);
    }

    const coverArt = base?.coverArt || nonSteam.coverArt || '';
    const screenshots = dedupeMediaUrls([
      ...(base?.screenshots || []),
      ...(nonSteam.screenshots || []),
    ]);
    const heroBanner = base?.heroBanner || nonSteam.heroBanner || screenshots[0] || coverArt;

    if (coverArt) {
      return {
        coverArt,
        heroBanner,
        screenshots: screenshots.length ? screenshots : [coverArt],
        trailers,
        subtitle: nonSteam.subtitle || base?.subtitle,
        description: nonSteam.description || base?.description,
        minSpecs: nonSteam.minSpecs || base?.minSpecs,
        recSpecs: nonSteam.recSpecs || base?.recSpecs,
        developer: nonSteam.developer || base?.developer,
        publisher: nonSteam.publisher || base?.publisher,
        releaseDate: nonSteam.releaseDate || base?.releaseDate,
        languages: nonSteam.languages || base?.languages,
        platforms: nonSteam.platforms || base?.platforms,
        tags: nonSteam.tags || base?.tags,
        sizeGb: nonSteam.sizeGb || base?.sizeGb,
      };
    }
  }

  // 2. Steam Store official API (covers 240+ commercial + open-source Steam titles with full official specs, descriptions, languages, screenshots & trailers)
  const appId = await searchSteamAppId(title);
  if (appId) {
    const steamMedia = await fetchSteamAppMedia(appId);
    if (steamMedia) return steamMedia;
  }

  // 3. FreeToGame official 418-game index fallback
  const ftgList = await getFreeToGameCatalog();
  const normalized = normalizeGameSearchTitle(title);
  let bestFtg: FreeToGameSummary | null = null;
  let bestFtgScore = 0;
  for (const item of ftgList) {
    const score = Math.max(
      tokenOverlapScore(title, item.title),
      tokenOverlapScore(normalized, item.title),
    );
    if (score > bestFtgScore) {
      bestFtgScore = score;
      bestFtg = item;
    }
  }
  if (bestFtg && bestFtgScore >= 0.68) {
    const ftgMedia = await fetchFreeToGameDetail(bestFtg.id);
    if (ftgMedia) return ftgMedia;
  }

  // 4. Wikipedia official cover art + factual summary fallback (for open-source / indie non-Steam titles)
  const wiki = await fetchWikipediaSummary(title);
  if (wiki?.image || wiki?.description) {
    return {
      coverArt: wiki.image || '',
      heroBanner: wiki.image || '',
      screenshots: wiki.image ? [wiki.image] : [],
      trailers: [],
      description: wiki.description,
    };
  }

  return null;
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergePlatformLists(existing: string[], incoming?: string[]): string[] {
  if (!incoming || !incoming.length) return existing;
  const combined = [...incoming];
  // Preserve console/mobile platforms already associated with multi-platform releases
  for (const p of existing) {
    if (!combined.some((c) => c.toLowerCase() === p.toLowerCase())) {
      if (/playstation|xbox|nintendo|switch|android|ios/i.test(p)) {
        combined.push(p);
      }
    }
  }
  return combined;
}

const inFlightEnrichments = new Map<number, Promise<typeof games.$inferSelect | null>>();

export async function enrichGameRowIfNeeded(
  row: typeof games.$inferSelect,
  force = false,
): Promise<typeof games.$inferSelect> {
  const existingTrailers = parseTrailerField(row.trailerUrl);
  const existingShots = parseJsonSafe<string[]>(row.screenshots, []);

  const hasOriginalCover = !isGenericPlaceholderAsset(row.coverArt);
  const hasOriginalShots =
    existingShots.length > 0 && !existingShots.every((s) => isGenericPlaceholderAsset(s));
  const needsDetails = needsOfficialDetailsEnrichment(row);

  const nativeOverride = NON_STEAM_OVERRIDES[row.title.trim().toLowerCase()]?.nativeTrailers;
  const needsNativeUpgrade =
    Boolean(nativeOverride?.length) &&
    !existingTrailers.some((t) => t.kind === 'hls' || t.kind === 'mp4');

  if (!force && hasOriginalCover && hasOriginalShots && existingTrailers.length > 0 && !needsDetails) {
    if (needsNativeUpgrade && nativeOverride?.length) {
      const upgraded = [...nativeOverride, ...existingTrailers];
      const [updated] = await db
        .update(games)
        .set({ trailerUrl: serializeTrailers(upgraded) })
        .where(eq(games.id, row.id))
        .returning();
      return updated || row;
    }
    return row;
  }

  const pending = inFlightEnrichments.get(row.id);
  if (pending) {
    const resolved = await pending;
    return resolved || row;
  }

  const work = (async () => {
    try {
      const resolved = await resolveOfficialGameMedia(row.title);
      if (!resolved) return null;

      const existingMin = parseJsonSafe<SystemSpecs>(row.minSpecs, {
        os: 'Windows 10 64-bit',
        cpu: 'Quad-Core Processor',
        ram: '8 GB RAM',
        gpu: 'DirectX 11 GPU',
        storage: `${row.sizeGb} GB available space`,
      });
      const existingRec = parseJsonSafe<SystemSpecs>(row.recSpecs, existingMin);

      // When Steam only provides Minimum specs (common for lightweight/indie games), mirror official Minimum into Recommended instead of leaving seeded fake i7-12700K/RTX 3070!
      const nextMinSpecs = resolved.minSpecs
        ? mergeSystemSpecs(resolved.minSpecs, existingMin)
        : existingMin;
      const nextRecSpecs = resolved.recSpecs
        ? mergeSystemSpecs(resolved.recSpecs, nextMinSpecs)
        : resolved.minSpecs && isSeedGenericSpecs(existingRec)
          ? {
              ...nextMinSpecs,
              notes: nextMinSpecs.notes
                ? `${nextMinSpecs.notes} · Publisher lists unified PC requirements`
                : 'Publisher lists unified PC requirements',
            }
          : existingRec;

      const mergedTrailers = resolved.trailers.length ? resolved.trailers : existingTrailers;
      const existingPlatforms = parseJsonSafe<string[]>(row.platforms, ['Windows']);
      const existingLanguages = parseJsonSafe<string[]>(row.languages, ['English']);
      const existingTags = parseJsonSafe<string[]>(row.tags, []);

      const nextDescription =
        resolved.description && resolved.description.length > Math.max(80, row.description.length * 0.65)
          ? resolved.description
          : row.description;

      const updates: Partial<typeof games.$inferInsert> = {
        coverArt: resolved.coverArt || row.coverArt,
        heroBanner: resolved.heroBanner || row.heroBanner,
        screenshots: JSON.stringify(
          resolved.screenshots.length ? resolved.screenshots : existingShots,
        ),
        trailerUrl: serializeTrailers(mergedTrailers),
        description: nextDescription,
        minSpecs: JSON.stringify(nextMinSpecs),
        recSpecs: JSON.stringify(nextRecSpecs),
        platforms: JSON.stringify(mergePlatformLists(existingPlatforms, resolved.platforms)),
      };

      if (resolved.developer) updates.developer = resolved.developer.slice(0, 120);
      if (resolved.publisher) updates.publisher = resolved.publisher.slice(0, 120);
      if (resolved.releaseDate) updates.releaseDate = resolved.releaseDate.slice(0, 48);
      if (resolved.languages && resolved.languages.length >= 1) {
        updates.languages = JSON.stringify(resolved.languages);
      } else if (existingLanguages.length) {
        updates.languages = JSON.stringify(existingLanguages);
      }
      if (resolved.tags && resolved.tags.length >= 2) {
        updates.tags = JSON.stringify(resolved.tags);
      } else if (existingTags.length) {
        updates.tags = JSON.stringify(existingTags);
      }
      if (typeof resolved.sizeGb === 'number' && resolved.sizeGb > 0) {
        updates.sizeGb = resolved.sizeGb;
      }
      if (resolved.subtitle && row.subtitle.includes('·')) {
        updates.subtitle = resolved.subtitle;
      }
      if (resolved.officialStoreUrl && !row.officialStoreUrl) {
        updates.officialStoreUrl = resolved.officialStoreUrl;
      }

      const [updated] = await db
        .update(games)
        .set(updates)
        .where(eq(games.id, row.id))
        .returning();

      return updated || null;
    } catch (err) {
      console.error(`Official game enrichment failed for "${row.title}":`, err);
      return null;
    } finally {
      inFlightEnrichments.delete(row.id);
    }
  })();

  inFlightEnrichments.set(row.id, work);
  const result = await work;
  return result || row;
}

export async function hydrateCatalogueMediaBatch(options?: {
  concurrency?: number;
  onlyUnenriched?: boolean;
  limit?: number;
  delayMs?: number;
}): Promise<{
  processed: number;
  enriched: number;
  withTrailers: number;
  withOfficialSpecs: number;
}> {
  const concurrency = options?.concurrency ?? 4;
  const onlyUnenriched = options?.onlyUnenriched ?? true;
  const staggerMs = options?.delayMs ?? 180;
  const allRows = await db.select().from(games);

  // Prioritize featured and highest-download games first
  allRows.sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return b.downloadCount - a.downloadCount;
  });

  const targets = allRows
    .filter((row) => {
      if (!onlyUnenriched) return true;
      return (
        isGenericPlaceholderAsset(row.coverArt) ||
        !row.trailerUrl ||
        needsOfficialDetailsEnrichment(row)
      );
    })
    .slice(0, options?.limit ?? allRows.length);

  let cursor = 0;
  let enriched = 0;
  let withTrailers = 0;
  let withOfficialSpecs = 0;

  async function worker() {
    while (cursor < targets.length) {
      const idx = cursor++;
      const row = targets[idx];
      const updated = await enrichGameRowIfNeeded(row, !onlyUnenriched);
      if (!isGenericPlaceholderAsset(updated.coverArt)) {
        enriched++;
      }
      if (parseTrailerField(updated.trailerUrl).length > 0) {
        withTrailers++;
      }
      if (!isSeedGenericSpecs(updated.minSpecs)) {
        withOfficialSpecs++;
      }
      if (staggerMs > 0) {
        await delay(staggerMs);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  // Also refresh news_articles cover art with real flagship imagery if still using placeholder images
  try {
    const flagshipRows = await db.select().from(games).where(eq(games.isFeatured, true));
    const realBanners = flagshipRows
      .map((g) => g.heroBanner)
      .filter((u) => u && !isGenericPlaceholderAsset(u));
    if (realBanners.length) {
      const newsRows = await db.select().from(newsArticles);
      for (let i = 0; i < newsRows.length; i++) {
        if (isGenericPlaceholderAsset(newsRows[i].coverArt)) {
          await db
            .update(newsArticles)
            .set({ coverArt: realBanners[i % realBanners.length] })
            .where(eq(newsArticles.id, newsRows[i].id));
        }
      }
    }
  } catch {
    // non-fatal
  }

  return { processed: targets.length, enriched, withTrailers, withOfficialSpecs };
}

let nativeHeroTrailerUpgradeDone = false;

/**
 * Ensures flagship non-Steam games that now have verified official native HLS/MP4 trailers
 * are upgraded in-place without overwriting admin fields like isFeatured or descriptions.
 */
export async function ensureNativeHeroTrailers(): Promise<number> {
  if (nativeHeroTrailerUpgradeDone) return 0;
  nativeHeroTrailerUpgradeDone = true;
  let updatedCount = 0;
  try {
    const allRows = await db.select().from(games);
    for (const row of allRows) {
      const nativeOverride = NON_STEAM_OVERRIDES[row.title.trim().toLowerCase()]?.nativeTrailers;
      if (!nativeOverride?.length) continue;
      const existing = parseTrailerField(row.trailerUrl);
      if (existing.some((t) => t.kind === 'hls' || t.kind === 'mp4')) continue;
      const upgraded = [...nativeOverride, ...existing];
      await db
        .update(games)
        .set({ trailerUrl: serializeTrailers(upgraded) })
        .where(eq(games.id, row.id));
      updatedCount++;
    }
  } catch (err) {
    nativeHeroTrailerUpgradeDone = false;
    console.error('Native hero trailer upgrade error:', err);
  }
  return updatedCount;
}

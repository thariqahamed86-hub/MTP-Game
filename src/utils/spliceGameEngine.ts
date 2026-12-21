export const SPLICE_3D_GAME_SLUG = 'splicedex-3d-chimera-arena';

export type ElementType = 'Pyro' | 'Cryo' | 'Volt' | 'Terra' | 'Void' | 'Aero';

export type Archetype = 'quadruped' | 'biped' | 'avian' | 'serpent' | 'mech';

export type PowerKind = 'strike' | 'burst' | 'shield' | 'heal' | 'stun' | 'drain';

export type BodyShape = 'sleek' | 'armored' | 'avian' | 'serpentine' | 'colossus';
export type CrestStyle = 'horns' | 'ears' | 'crown' | 'halo' | 'antennae' | 'visor';
export type WingStyle = 'none' | 'flame' | 'crystal' | 'feather' | 'cyber' | 'void';
export type TailStyle = 'blade' | 'plume' | 'orb' | 'twin' | 'club';

export interface SuperpowerSpec {
  id: string;
  name: string;
  element: ElementType;
  kind: PowerKind;
  power: number;
  energyCost: number;
  vfxColor: string;
  description: string;
}

export interface CreatureAnatomy {
  bodyShape: BodyShape;
  crestStyle: CrestStyle;
  wingStyle: WingStyle;
  tailStyle: TailStyle;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  eyeColor: string;
  scale: number;
}

export interface CreatureStats {
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
}

export interface SpliceCreature {
  uid: string;
  dexNumber: string;
  baseId: number;
  name: string;
  title: string;
  element: ElementType;
  secondaryElement?: ElementType;
  archetype: Archetype;
  rarity: 'Starter' | 'Rare' | 'Epic' | 'Mythic' | 'Spliced Hybrid';
  isSpliced: boolean;
  parentIds?: [number, number];
  parentNames?: [string, string];
  stats: CreatureStats;
  superpower: SuperpowerSpec;
  secondaryPower?: SuperpowerSpec;
  ultimatePower?: SuperpowerSpec;
  anatomy: CreatureAnatomy;
}

export const ELEMENT_COLORS: Record<ElementType, { badge: string; glow: string; hex: string }> = {
  Pyro: { badge: '#ea580c', glow: '#fb923c', hex: '#ff5a2f' },
  Cryo: { badge: '#0284c7', glow: '#7dd3fc', hex: '#38bdf8' },
  Volt: { badge: '#ca8a04', glow: '#fde047', hex: '#facc15' },
  Terra: { badge: '#16a34a', glow: '#86efac', hex: '#22c55e' },
  Void: { badge: '#9333ea', glow: '#d8b4fe', hex: '#a855f7' },
  Aero: { badge: '#0d9488', glow: '#5eead4', hex: '#2dd4bf' },
};

const TYPE_ADVANTAGE: Record<ElementType, ElementType[]> = {
  Pyro: ['Cryo', 'Terra'],
  Cryo: ['Aero', 'Terra'],
  Volt: ['Aero', 'Cryo'],
  Terra: ['Volt', 'Pyro'],
  Void: ['Void', 'Aero'],
  Aero: ['Terra', 'Pyro'],
};

interface RawSpeciesSeed {
  id: number;
  name: string;
  title: string;
  element: ElementType;
  archetype: Archetype;
  rarity: 'Starter' | 'Rare' | 'Epic' | 'Mythic';
  stats: CreatureStats;
  powerName: string;
  powerKind: PowerKind;
  powerValue: number;
  energyCost: number;
  vfxColor: string;
  powerDesc: string;
  anatomy: CreatureAnatomy;
}

const RAW_SPECIES: RawSpeciesSeed[] = [
  // PYRO (01-05)
  {
    id: 1,
    name: 'Ignis Rex',
    title: 'Solar Fang Hound',
    element: 'Pyro',
    archetype: 'quadruped',
    rarity: 'Starter',
    stats: { maxHp: 132, atk: 28, def: 16, spd: 24 },
    powerName: 'Solar Flare Fang',
    powerKind: 'burst',
    powerValue: 44,
    energyCost: 40,
    vfxColor: '#ff5a2f',
    powerDesc: 'Erupts a blazing solar shockwave that sears armor.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'horns',
      wingStyle: 'flame',
      tailStyle: 'plume',
      primaryColor: '#c2410c',
      secondaryColor: '#fb923c',
      accentColor: '#fde047',
      eyeColor: '#fef08a',
      scale: 1.0,
    },
  },
  {
    id: 2,
    name: 'Pyrolisk',
    title: 'Molten Drake',
    element: 'Pyro',
    archetype: 'serpent',
    rarity: 'Rare',
    stats: { maxHp: 124, atk: 31, def: 14, spd: 26 },
    powerName: 'Magma Lance',
    powerKind: 'strike',
    powerValue: 42,
    energyCost: 35,
    vfxColor: '#f97316',
    powerDesc: 'Launches a superheated magma spear piercing shields.',
    anatomy: {
      bodyShape: 'serpentine',
      crestStyle: 'crown',
      wingStyle: 'none',
      tailStyle: 'blade',
      primaryColor: '#9a3412',
      secondaryColor: '#f97316',
      accentColor: '#fcd34d',
      eyeColor: '#ffedd5',
      scale: 0.98,
    },
  },
  {
    id: 3,
    name: 'Cinderwing',
    title: 'Ash Phoenix',
    element: 'Pyro',
    archetype: 'avian',
    rarity: 'Epic',
    stats: { maxHp: 118, atk: 27, def: 15, spd: 32 },
    powerName: 'Phoenix Rebirth',
    powerKind: 'heal',
    powerValue: 38,
    energyCost: 40,
    vfxColor: '#fb7185',
    powerDesc: 'Strikes with ember feathers while restoring +24% HP.',
    anatomy: {
      bodyShape: 'avian',
      crestStyle: 'halo',
      wingStyle: 'flame',
      tailStyle: 'plume',
      primaryColor: '#e11d48',
      secondaryColor: '#fb923c',
      accentColor: '#fef08a',
      eyeColor: '#ffffff',
      scale: 0.96,
    },
  },
  {
    id: 4,
    name: 'Emberhorn',
    title: 'Caldera Ram',
    element: 'Pyro',
    archetype: 'quadruped',
    rarity: 'Rare',
    stats: { maxHp: 148, atk: 24, def: 24, spd: 16 },
    powerName: 'Volcanic Aegis',
    powerKind: 'shield',
    powerValue: 34,
    energyCost: 35,
    vfxColor: '#ea580c',
    powerDesc: 'Forges a hardened lava barrier and slams forward.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'horns',
      wingStyle: 'none',
      tailStyle: 'club',
      primaryColor: '#7c2d12',
      secondaryColor: '#ea580c',
      accentColor: '#facc15',
      eyeColor: '#fde047',
      scale: 1.06,
    },
  },
  {
    id: 5,
    name: 'Solflare',
    title: 'Sun Core Titan',
    element: 'Pyro',
    archetype: 'mech',
    rarity: 'Mythic',
    stats: { maxHp: 152, atk: 34, def: 22, spd: 21 },
    powerName: 'Supernova Overburn',
    powerKind: 'burst',
    powerValue: 52,
    energyCost: 50,
    vfxColor: '#fbbf24',
    powerDesc: 'Detonates a miniature star core inside the arena.',
    anatomy: {
      bodyShape: 'colossus',
      crestStyle: 'halo',
      wingStyle: 'cyber',
      tailStyle: 'orb',
      primaryColor: '#b91c1c',
      secondaryColor: '#f59e0b',
      accentColor: '#fef9c3',
      eyeColor: '#38bdf8',
      scale: 1.12,
    },
  },

  // CRYO (06-10)
  {
    id: 6,
    name: 'Frostlynx',
    title: 'Glacier Prowler',
    element: 'Cryo',
    archetype: 'quadruped',
    rarity: 'Starter',
    stats: { maxHp: 122, atk: 27, def: 16, spd: 31 },
    powerName: 'Glacier Twin Slash',
    powerKind: 'strike',
    powerValue: 41,
    energyCost: 35,
    vfxColor: '#38bdf8',
    powerDesc: 'Carves crystal ice arcs across the battlefield at high speed.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'ears',
      wingStyle: 'crystal',
      tailStyle: 'blade',
      primaryColor: '#0284c7',
      secondaryColor: '#7dd3fc',
      accentColor: '#e0f2fe',
      eyeColor: '#fef08a',
      scale: 0.98,
    },
  },
  {
    id: 7,
    name: 'Glacieron',
    title: 'Iceberg Bastion',
    element: 'Cryo',
    archetype: 'biped',
    rarity: 'Rare',
    stats: { maxHp: 154, atk: 23, def: 27, spd: 14 },
    powerName: 'Permafrost Dome',
    powerKind: 'shield',
    powerValue: 35,
    energyCost: 35,
    vfxColor: '#67e8f9',
    powerDesc: 'Raises a diamond frost barrier absorbing incoming blasts.',
    anatomy: {
      bodyShape: 'colossus',
      crestStyle: 'crown',
      wingStyle: 'crystal',
      tailStyle: 'club',
      primaryColor: '#0369a1',
      secondaryColor: '#bae6fd',
      accentColor: '#ffffff',
      eyeColor: '#22d3ee',
      scale: 1.1,
    },
  },
  {
    id: 8,
    name: 'Borealux',
    title: 'Aurora Stag',
    element: 'Cryo',
    archetype: 'quadruped',
    rarity: 'Epic',
    stats: { maxHp: 134, atk: 26, def: 19, spd: 26 },
    powerName: 'Aurora Stasis Ray',
    powerKind: 'stun',
    powerValue: 36,
    energyCost: 45,
    vfxColor: '#22d3ee',
    powerDesc: 'Fires shimmering polar light that freezes the foe for 1 turn.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'horns',
      wingStyle: 'halo' as never, // replaced cleanly below? Wait let's use valid WingStyle
      tailStyle: 'orb',
      primaryColor: '#0ea5e9',
      secondaryColor: '#5eead4',
      accentColor: '#f0f9ff',
      eyeColor: '#a5f3fc',
      scale: 1.04,
    },
  },
  {
    id: 9,
    name: 'Hailtail',
    title: 'Snowdrift Viper',
    element: 'Cryo',
    archetype: 'serpent',
    rarity: 'Rare',
    stats: { maxHp: 120, atk: 29, def: 15, spd: 29 },
    powerName: 'Sleet Barrage',
    powerKind: 'burst',
    powerValue: 43,
    energyCost: 40,
    vfxColor: '#7dd3fc',
    powerDesc: 'Whips a storm of razor icicles across the ring.',
    anatomy: {
      bodyShape: 'serpentine',
      crestStyle: 'ears',
      wingStyle: 'none',
      tailStyle: 'twin',
      primaryColor: '#0e7490',
      secondaryColor: '#67e8f9',
      accentColor: '#cffafe',
      eyeColor: '#facc15',
      scale: 0.96,
    },
  },
  {
    id: 10,
    name: 'Cryoshell',
    title: 'Subzero Sentinel',
    element: 'Cryo',
    archetype: 'mech',
    rarity: 'Mythic',
    stats: { maxHp: 146, atk: 32, def: 24, spd: 20 },
    powerName: 'Absolute Zero Lock',
    powerKind: 'stun',
    powerValue: 44,
    energyCost: 50,
    vfxColor: '#a5f3fc',
    powerDesc: 'Encases targets in cryogenic crystal while shattering armor.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'visor',
      wingStyle: 'crystal',
      tailStyle: 'orb',
      primaryColor: '#1d4ed8',
      secondaryColor: '#38bdf8',
      accentColor: '#f8fafc',
      eyeColor: '#67e8f9',
      scale: 1.08,
    },
  },

  // VOLT (11-15)
  {
    id: 11,
    name: 'Sparkpup',
    title: 'Arc Sprinter',
    element: 'Volt',
    archetype: 'quadruped',
    rarity: 'Starter',
    stats: { maxHp: 118, atk: 28, def: 14, spd: 34 },
    powerName: 'Volt Dash Blitz',
    powerKind: 'strike',
    powerValue: 41,
    energyCost: 35,
    vfxColor: '#facc15',
    powerDesc: 'Teleports in a golden lightning zigzag for instant impact.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'ears',
      wingStyle: 'none',
      tailStyle: 'blade',
      primaryColor: '#eab308',
      secondaryColor: '#fef08a',
      accentColor: '#38bdf8',
      eyeColor: '#0f172a',
      scale: 0.92,
    },
  },
  {
    id: 12,
    name: 'Thundrake',
    title: 'Storm Wyvern',
    element: 'Volt',
    archetype: 'avian',
    rarity: 'Epic',
    stats: { maxHp: 136, atk: 32, def: 18, spd: 27 },
    powerName: 'Thunderclap Roar',
    powerKind: 'stun',
    powerValue: 40,
    energyCost: 45,
    vfxColor: '#fde047',
    powerDesc: 'Calls down orbital lightning that shocks and stuns rivals.',
    anatomy: {
      bodyShape: 'avian',
      crestStyle: 'horns',
      wingStyle: 'cyber',
      tailStyle: 'blade',
      primaryColor: '#ca8a04',
      secondaryColor: '#facc15',
      accentColor: '#7dd3fc',
      eyeColor: '#ffffff',
      scale: 1.08,
    },
  },
  {
    id: 13,
    name: 'Magnetonox',
    title: 'Flux Automaton',
    element: 'Volt',
    archetype: 'mech',
    rarity: 'Rare',
    stats: { maxHp: 140, atk: 25, def: 23, spd: 22 },
    powerName: 'EMP Siphon Shield',
    powerKind: 'drain',
    powerValue: 36,
    energyCost: 40,
    vfxColor: '#38bdf8',
    powerDesc: 'Drains bio-electric charge to repair chassis plating.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'antennae',
      wingStyle: 'cyber',
      tailStyle: 'orb',
      primaryColor: '#475569',
      secondaryColor: '#facc15',
      accentColor: '#38bdf8',
      eyeColor: '#fde047',
      scale: 1.02,
    },
  },
  {
    id: 14,
    name: 'Raijinx',
    title: 'Plasma Fox',
    element: 'Volt',
    archetype: 'biped',
    rarity: 'Rare',
    stats: { maxHp: 122, atk: 30, def: 15, spd: 32 },
    powerName: 'Twin-Tail Arc',
    powerKind: 'burst',
    powerValue: 45,
    energyCost: 40,
    vfxColor: '#fde047',
    powerDesc: 'Crosses twin plasma tails to unleash a high-voltage beam.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'ears',
      wingStyle: 'none',
      tailStyle: 'twin',
      primaryColor: '#d97706',
      secondaryColor: '#fde047',
      accentColor: '#f43f5e',
      eyeColor: '#38bdf8',
      scale: 0.96,
    },
  },
  {
    id: 15,
    name: 'Dynamoar',
    title: 'Railgun Boar',
    element: 'Volt',
    archetype: 'quadruped',
    rarity: 'Mythic',
    stats: { maxHp: 150, atk: 35, def: 21, spd: 22 },
    powerName: 'Giga Coil Charge',
    powerKind: 'burst',
    powerValue: 53,
    energyCost: 50,
    vfxColor: '#fef08a',
    powerDesc: 'Accelerates at Mach speed wrapped in hyper-capacitor arcs.',
    anatomy: {
      bodyShape: 'colossus',
      crestStyle: 'horns',
      wingStyle: 'cyber',
      tailStyle: 'club',
      primaryColor: '#a16207',
      secondaryColor: '#eab308',
      accentColor: '#22d3ee',
      eyeColor: '#ffffff',
      scale: 1.1,
    },
  },

  // TERRA (16-20)
  {
    id: 16,
    name: 'Mossback',
    title: 'Grove Guardian',
    element: 'Terra',
    archetype: 'quadruped',
    rarity: 'Starter',
    stats: { maxHp: 146, atk: 24, def: 24, spd: 18 },
    powerName: 'Verdant Sanctuary',
    powerKind: 'heal',
    powerValue: 36,
    energyCost: 35,
    vfxColor: '#4ade80',
    powerDesc: 'Blooms crystal moss that strikes foes and heals +28% HP.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'crown',
      wingStyle: 'none',
      tailStyle: 'plume',
      primaryColor: '#15803d',
      secondaryColor: '#4ade80',
      accentColor: '#fde047',
      eyeColor: '#fef08a',
      scale: 1.02,
    },
  },
  {
    id: 17,
    name: 'Quakemaw',
    title: 'Canyon Crusher',
    element: 'Terra',
    archetype: 'biped',
    rarity: 'Rare',
    stats: { maxHp: 158, atk: 31, def: 25, spd: 14 },
    powerName: 'Tectonic Tremor',
    powerKind: 'burst',
    powerValue: 48,
    energyCost: 45,
    vfxColor: '#84cc16',
    powerDesc: 'Ruptures granite monoliths beneath the target.',
    anatomy: {
      bodyShape: 'colossus',
      crestStyle: 'horns',
      wingStyle: 'none',
      tailStyle: 'club',
      primaryColor: '#3f6212',
      secondaryColor: '#84cc16',
      accentColor: '#f59e0b',
      eyeColor: '#facc15',
      scale: 1.12,
    },
  },
  {
    id: 18,
    name: 'Jadehorn',
    title: 'Emerald Golem',
    element: 'Terra',
    archetype: 'mech',
    rarity: 'Epic',
    stats: { maxHp: 150, atk: 26, def: 29, spd: 17 },
    powerName: 'Emerald Bastion',
    powerKind: 'shield',
    powerValue: 38,
    energyCost: 35,
    vfxColor: '#22c55e',
    powerDesc: 'Locks floating jade plates into an impenetrable crystal fortress.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'visor',
      wingStyle: 'crystal',
      tailStyle: 'orb',
      primaryColor: '#047857',
      secondaryColor: '#10b981',
      accentColor: '#a7f3d0',
      eyeColor: '#fde047',
      scale: 1.08,
    },
  },
  {
    id: 19,
    name: 'Thornviper',
    title: 'Briar Serpent',
    element: 'Terra',
    archetype: 'serpent',
    rarity: 'Rare',
    stats: { maxHp: 128, atk: 29, def: 18, spd: 26 },
    powerName: 'Briar Root Drain',
    powerKind: 'drain',
    powerValue: 40,
    energyCost: 40,
    vfxColor: '#4ade80',
    powerDesc: 'Entangles opponents in glowing vines to siphon vitality.',
    anatomy: {
      bodyShape: 'serpentine',
      crestStyle: 'antennae',
      wingStyle: 'none',
      tailStyle: 'twin',
      primaryColor: '#166534',
      secondaryColor: '#22c55e',
      accentColor: '#f43f5e',
      eyeColor: '#fde047',
      scale: 1.0,
    },
  },
  {
    id: 20,
    name: 'Obsidianix',
    title: 'Monolith Sovereign',
    element: 'Terra',
    archetype: 'biped',
    rarity: 'Mythic',
    stats: { maxHp: 164, atk: 33, def: 28, spd: 15 },
    powerName: 'Meteorite Crush',
    powerKind: 'strike',
    powerValue: 54,
    energyCost: 50,
    vfxColor: '#10b981',
    powerDesc: 'Summons an orbital jade boulder straight onto the combat ring.',
    anatomy: {
      bodyShape: 'colossus',
      crestStyle: 'crown',
      wingStyle: 'crystal',
      tailStyle: 'club',
      primaryColor: '#065f46',
      secondaryColor: '#34d399',
      accentColor: '#fbbf24',
      eyeColor: '#fef08a',
      scale: 1.15,
    },
  },

  // VOID (21-25)
  {
    id: 21,
    name: 'Umbracat',
    title: 'Twilight Trickster',
    element: 'Void',
    archetype: 'quadruped',
    rarity: 'Starter',
    stats: { maxHp: 120, atk: 30, def: 15, spd: 32 },
    powerName: 'Shadow Ambush',
    powerKind: 'strike',
    powerValue: 43,
    energyCost: 35,
    vfxColor: '#c084fc',
    powerDesc: 'Melts into darkness and strikes from an unexpected angle.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'ears',
      wingStyle: 'void',
      tailStyle: 'twin',
      primaryColor: '#581c87',
      secondaryColor: '#a855f7',
      accentColor: '#f472b6',
      eyeColor: '#fde047',
      scale: 0.96,
    },
  },
  {
    id: 22,
    name: 'Astraloom',
    title: 'Nebula Weaver',
    element: 'Void',
    archetype: 'avian',
    rarity: 'Epic',
    stats: { maxHp: 132, atk: 28, def: 19, spd: 25 },
    powerName: 'Gravity Singularity',
    powerKind: 'stun',
    powerValue: 39,
    energyCost: 45,
    vfxColor: '#a855f7',
    powerDesc: 'Collapses a mini nebula to immobilize opponents.',
    anatomy: {
      bodyShape: 'avian',
      crestStyle: 'halo',
      wingStyle: 'void',
      tailStyle: 'orb',
      primaryColor: '#4c1d95',
      secondaryColor: '#8b5cf6',
      accentColor: '#38bdf8',
      eyeColor: '#f0abfc',
      scale: 1.04,
    },
  },
  {
    id: 23,
    name: 'Phantomoth',
    title: 'Eclipse Spectre',
    element: 'Void',
    archetype: 'avian',
    rarity: 'Rare',
    stats: { maxHp: 126, atk: 27, def: 17, spd: 28 },
    powerName: 'Soul Siphon',
    powerKind: 'drain',
    powerValue: 42,
    energyCost: 40,
    vfxColor: '#e879f9',
    powerDesc: 'Absorbs astral energy from enemies to heal deep wounds.',
    anatomy: {
      bodyShape: 'avian',
      crestStyle: 'antennae',
      wingStyle: 'void',
      tailStyle: 'plume',
      primaryColor: '#6b21a8',
      secondaryColor: '#d946ef',
      accentColor: '#f5d0fe',
      eyeColor: '#38bdf8',
      scale: 0.98,
    },
  },
  {
    id: 24,
    name: 'Nihilclaw',
    title: 'Rift Duelist',
    element: 'Void',
    archetype: 'biped',
    rarity: 'Epic',
    stats: { maxHp: 130, atk: 34, def: 17, spd: 29 },
    powerName: 'Dimension Cleave',
    powerKind: 'burst',
    powerValue: 49,
    energyCost: 45,
    vfxColor: '#d946ef',
    powerDesc: 'Slices space itself, bypassing half of target defense.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'visor',
      wingStyle: 'void',
      tailStyle: 'blade',
      primaryColor: '#3b0764',
      secondaryColor: '#c026d3',
      accentColor: '#67e8f9',
      eyeColor: '#f43f5e',
      scale: 1.04,
    },
  },
  {
    id: 25,
    name: 'Eclipseon',
    title: 'Cosmic Leviathan',
    element: 'Void',
    archetype: 'serpent',
    rarity: 'Mythic',
    stats: { maxHp: 148, atk: 35, def: 21, spd: 26 },
    powerName: 'Dark Starburst',
    powerKind: 'burst',
    powerValue: 55,
    energyCost: 50,
    vfxColor: '#a855f7',
    powerDesc: 'Fires an eclipsing constellation beam of pure void plasma.',
    anatomy: {
      bodyShape: 'serpentine',
      crestStyle: 'halo',
      wingStyle: 'void',
      tailStyle: 'orb',
      primaryColor: '#1e1b4b',
      secondaryColor: '#7c3aed',
      accentColor: '#f472b6',
      eyeColor: '#fde047',
      scale: 1.12,
    },
  },

  // AERO (26-30)
  {
    id: 26,
    name: 'Zephyrhawk',
    title: 'Skyline Falcon',
    element: 'Aero',
    archetype: 'avian',
    rarity: 'Starter',
    stats: { maxHp: 122, atk: 27, def: 16, spd: 34 },
    powerName: 'Gale Talon Dive',
    powerKind: 'strike',
    powerValue: 41,
    energyCost: 35,
    vfxColor: '#2dd4bf',
    powerDesc: 'Dives inside a supersonic wind shear cone.',
    anatomy: {
      bodyShape: 'avian',
      crestStyle: 'crown',
      wingStyle: 'feather',
      tailStyle: 'blade',
      primaryColor: '#0f766e',
      secondaryColor: '#2dd4bf',
      accentColor: '#fef08a',
      eyeColor: '#fde047',
      scale: 0.98,
    },
  },
  {
    id: 27,
    name: 'Nimbuskit',
    title: 'Cloud Fox',
    element: 'Aero',
    archetype: 'quadruped',
    rarity: 'Rare',
    stats: { maxHp: 136, atk: 23, def: 20, spd: 28 },
    powerName: 'Zephyr Sanctuary',
    powerKind: 'heal',
    powerValue: 35,
    energyCost: 35,
    vfxColor: '#5eead4',
    powerDesc: 'Surrounds the team in healing sky-mist and counter-gusts.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'ears',
      wingStyle: 'feather',
      tailStyle: 'plume',
      primaryColor: '#0d9488',
      secondaryColor: '#99f6e4',
      accentColor: '#ffffff',
      eyeColor: '#facc15',
      scale: 0.95,
    },
  },
  {
    id: 28,
    name: 'Tempestis',
    title: 'Cyclone Djinn',
    element: 'Aero',
    archetype: 'biped',
    rarity: 'Epic',
    stats: { maxHp: 132, atk: 29, def: 18, spd: 30 },
    powerName: 'Tempest Vortex',
    powerKind: 'stun',
    powerValue: 40,
    energyCost: 45,
    vfxColor: '#14b8a6',
    powerDesc: 'Traps enemies inside a swirling azure whirlwind.',
    anatomy: {
      bodyShape: 'sleek',
      crestStyle: 'crown',
      wingStyle: 'feather',
      tailStyle: 'twin',
      primaryColor: '#115e59',
      secondaryColor: '#14b8a6',
      accentColor: '#38bdf8',
      eyeColor: '#fef08a',
      scale: 1.04,
    },
  },
  {
    id: 29,
    name: 'Chronofin',
    title: 'Jetstream Automaton',
    element: 'Aero',
    archetype: 'mech',
    rarity: 'Epic',
    stats: { maxHp: 134, atk: 31, def: 20, spd: 33 },
    powerName: 'Mach Slipstream',
    powerKind: 'shield',
    powerValue: 42,
    energyCost: 40,
    vfxColor: '#22d3ee',
    powerDesc: 'Generates an aerodynamic deflector field while jet-ramming.',
    anatomy: {
      bodyShape: 'armored',
      crestStyle: 'visor',
      wingStyle: 'cyber',
      tailStyle: 'blade',
      primaryColor: '#0369a1',
      secondaryColor: '#2dd4bf',
      accentColor: '#facc15',
      eyeColor: '#67e8f9',
      scale: 1.03,
    },
  },
  {
    id: 30,
    name: 'Celestigon',
    title: 'Starlight Seraph',
    element: 'Aero',
    archetype: 'avian',
    rarity: 'Mythic',
    stats: { maxHp: 150, atk: 33, def: 22, spd: 31 },
    powerName: 'Starlight Ascent',
    powerKind: 'heal',
    powerValue: 48,
    energyCost: 50,
    vfxColor: '#99f6e4',
    powerDesc: 'Unleashes radiant celestial beams while restoring +25% HP.',
    anatomy: {
      bodyShape: 'avian',
      crestStyle: 'halo',
      wingStyle: 'feather',
      tailStyle: 'orb',
      primaryColor: '#0284c7',
      secondaryColor: '#5eead4',
      accentColor: '#fef08a',
      eyeColor: '#ffffff',
      scale: 1.12,
    },
  },
];

// Normalize Borealux wingStyle cleanly to 'crystal'
export const BASE_CREATURES: SpliceCreature[] = RAW_SPECIES.map((raw) => ({
  uid: `base-${raw.id}`,
  dexNumber: `#${String(raw.id).padStart(2, '0')}`,
  baseId: raw.id,
  name: raw.name,
  title: raw.title,
  element: raw.element,
  archetype: raw.archetype,
  rarity: raw.rarity,
  isSpliced: false,
  stats: { ...raw.stats },
  superpower: {
    id: `pwr-${raw.id}`,
    name: raw.powerName,
    element: raw.element,
    kind: raw.powerKind,
    power: raw.powerValue,
    energyCost: raw.energyCost,
    vfxColor: raw.vfxColor,
    description: raw.powerDesc,
  },
  anatomy: {
    ...raw.anatomy,
    wingStyle: raw.id === 8 ? 'crystal' : raw.anatomy.wingStyle,
  },
}));

export const DEFAULT_STARTER_IDS = [1, 6, 11, 16, 21, 26];

export function buildHybridName(primaryName: string, secondaryName: string): string {
  const cleanA = primaryName.replace(/[^a-zA-Z]/g, '');
  const cleanB = secondaryName.replace(/[^a-zA-Z]/g, '');
  const head = cleanA.slice(0, Math.max(3, Math.ceil(cleanA.length * 0.5)));
  const tail = cleanB.slice(Math.floor(cleanB.length * 0.45));
  const raw = `${head}${tail.toLowerCase()}`;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function blendHexColors(hexA: string, hexB: string): string {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  if (a.length !== 6 || b.length !== 6) return hexA;
  const r = Math.round((parseInt(a.slice(0, 2), 16) + parseInt(b.slice(0, 2), 16)) / 2);
  const g = Math.round((parseInt(a.slice(2, 4), 16) + parseInt(b.slice(2, 4), 16)) / 2);
  const bl = Math.round((parseInt(a.slice(4, 6), 16) + parseInt(b.slice(4, 6), 16)) / 2);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export function spliceCreatures(
  primary: SpliceCreature,
  secondary: SpliceCreature,
  customName?: string,
): SpliceCreature {
  const name = customName?.trim() || buildHybridName(primary.name, secondary.name);
  const bonusHp = Math.round((primary.stats.maxHp + secondary.stats.maxHp) * 0.56) + 12;
  const bonusAtk = Math.round((primary.stats.atk + secondary.stats.atk) * 0.58) + 4;
  const bonusDef = Math.round((primary.stats.def + secondary.stats.def) * 0.56) + 3;
  const bonusSpd = Math.round((primary.stats.spd + secondary.stats.spd) * 0.55) + 3;

  const wingStyle: WingStyle =
    secondary.anatomy.wingStyle !== 'none'
      ? secondary.anatomy.wingStyle
      : primary.anatomy.wingStyle;

  const blendedAccent = blendHexColors(
    primary.anatomy.accentColor,
    secondary.anatomy.accentColor,
  );

  const ultPowerValue = Math.round((primary.superpower.power + secondary.superpower.power) * 0.72) + 8;

  return {
    uid: `splice-${primary.baseId}-${secondary.baseId}-${Date.now()}`,
    dexNumber: `SP-${String(primary.baseId).padStart(2, '0')}x${String(secondary.baseId).padStart(2, '0')}`,
    baseId: primary.baseId,
    name,
    title: `${primary.element}-${secondary.element} Chimera`,
    element: primary.element,
    secondaryElement: secondary.element,
    archetype: primary.archetype,
    rarity: 'Spliced Hybrid',
    isSpliced: true,
    parentIds: [primary.baseId, secondary.baseId],
    parentNames: [primary.name, secondary.name],
    stats: {
      maxHp: bonusHp,
      atk: bonusAtk,
      def: bonusDef,
      spd: bonusSpd,
    },
    superpower: { ...primary.superpower },
    secondaryPower: { ...secondary.superpower },
    ultimatePower: {
      id: `ult-${primary.baseId}-${secondary.baseId}`,
      name: `${primary.name.slice(0, 4)}-${secondary.name.slice(0, 4)} Overdrive`,
      element: primary.element,
      kind: 'burst',
      power: ultPowerValue,
      energyCost: 85,
      vfxColor: blendedAccent,
      description: `Dual-DNA Chimera finisher fusing ${primary.superpower.name} & ${secondary.superpower.name}!`,
    },
    anatomy: {
      bodyShape: primary.anatomy.bodyShape,
      crestStyle: secondary.anatomy.crestStyle,
      wingStyle,
      tailStyle: secondary.anatomy.tailStyle,
      primaryColor: primary.anatomy.primaryColor,
      secondaryColor:
        secondary.anatomy.primaryColor === primary.anatomy.primaryColor
          ? secondary.anatomy.accentColor
          : secondary.anatomy.primaryColor,
      accentColor: blendedAccent,
      eyeColor: secondary.anatomy.eyeColor,
      scale: Number(((primary.anatomy.scale + secondary.anatomy.scale) * 0.52).toFixed(2)),
    },
  };
}

export interface CombatantRuntime {
  creature: SpliceCreature;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  shield: number;
  stunned: boolean;
}

export type MoveSlot = 'basic' | 'power1' | 'power2' | 'ultimate';

export interface MoveDefinition {
  slot: MoveSlot;
  label: string;
  spec: SuperpowerSpec;
  energyGainOnUse: number;
}

export function getCreatureMoves(creature: SpliceCreature): MoveDefinition[] {
  const moves: MoveDefinition[] = [
    {
      slot: 'basic',
      label: 'Kinetic Strike',
      spec: {
        id: 'basic-strike',
        name: 'Kinetic Strike',
        element: creature.element,
        kind: 'strike',
        power: 22,
        energyCost: 0,
        vfxColor: ELEMENT_COLORS[creature.element].hex,
        description: 'Fast basic attack that charges +30 DNA Energy.',
      },
      energyGainOnUse: 30,
    },
    {
      slot: 'power1',
      label: creature.superpower.name,
      spec: creature.superpower,
      energyGainOnUse: 0,
    },
  ];

  if (creature.secondaryPower) {
    moves.push({
      slot: 'power2',
      label: creature.secondaryPower.name,
      spec: creature.secondaryPower,
      energyGainOnUse: 0,
    });
  }

  if (creature.ultimatePower) {
    moves.push({
      slot: 'ultimate',
      label: creature.ultimatePower.name,
      spec: creature.ultimatePower,
      energyGainOnUse: 0,
    });
  }

  return moves;
}

export function createCombatantRuntime(creature: SpliceCreature): CombatantRuntime {
  return {
    creature,
    hp: creature.stats.maxHp,
    maxHp: creature.stats.maxHp,
    energy: 50,
    maxEnergy: 100,
    shield: 0,
    stunned: false,
  };
}

export function getElementEffectiveness(
  attackElement: ElementType,
  defenderPrimary: ElementType,
  defenderSecondary?: ElementType,
): number {
  let mult = 1.0;
  if (TYPE_ADVANTAGE[attackElement]?.includes(defenderPrimary)) mult *= 1.35;
  if (defenderSecondary && TYPE_ADVANTAGE[attackElement]?.includes(defenderSecondary)) mult *= 1.2;
  return Number(mult.toFixed(2));
}

export interface MoveResolution {
  damageDealt: number;
  shieldBlocked: number;
  healedHp: number;
  shieldGained: number;
  appliedStun: boolean;
  effectiveness: number;
  logText: string;
  vfxColor: string;
  kind: PowerKind;
}

export function resolveBattleMove(
  attacker: CombatantRuntime,
  defender: CombatantRuntime,
  slot: MoveSlot,
): MoveResolution {
  const moves = getCreatureMoves(attacker.creature);
  const chosen = moves.find((m) => m.slot === slot) || moves[0];
  const spec = chosen.spec;

  if (attacker.energy < spec.energyCost) {
    const fallback = moves[0];
    return resolveBattleMove(attacker, defender, fallback.slot);
  }

  attacker.energy = Math.min(
    attacker.maxEnergy,
    Math.max(0, attacker.energy - spec.energyCost + chosen.energyGainOnUse),
  );

  const effectiveness = getElementEffectiveness(
    spec.element,
    defender.creature.element,
    defender.creature.secondaryElement,
  );

  const atkRatio = attacker.creature.stats.atk / Math.max(10, defender.creature.stats.def + 12);
  const rawDamage = Math.round(spec.power * (0.65 + atkRatio * 0.45) * effectiveness);

  let shieldBlocked = 0;
  let actualDamage = rawDamage;
  if (defender.shield > 0) {
    shieldBlocked = Math.min(defender.shield, actualDamage);
    defender.shield -= shieldBlocked;
    actualDamage -= shieldBlocked;
  }
  actualDamage = Math.max(4, actualDamage);
  defender.hp = Math.max(0, defender.hp - actualDamage);

  let healedHp = 0;
  let shieldGained = 0;
  let appliedStun = false;

  if (spec.kind === 'heal') {
    healedHp = Math.round(attacker.maxHp * 0.24);
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + healedHp);
  } else if (spec.kind === 'drain') {
    healedHp = Math.max(8, Math.round(actualDamage * 0.55));
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + healedHp);
  } else if (spec.kind === 'shield') {
    shieldGained = Math.round(attacker.maxHp * 0.26);
    attacker.shield = Math.min(Math.round(attacker.maxHp * 0.6), attacker.shield + shieldGained);
  } else if (spec.kind === 'stun') {
    appliedStun = true;
    defender.stunned = true;
  }

  const effTag = effectiveness > 1.1 ? ' (SUPER EFFECTIVE!)' : '';
  const fxDetails: string[] = [`-${actualDamage} HP`];
  if (shieldBlocked > 0) fxDetails.push(`${shieldBlocked} absorbed`);
  if (healedHp > 0) fxDetails.push(`+${healedHp} HP healed`);
  if (shieldGained > 0) fxDetails.push(`+${shieldGained} Shield`);
  if (appliedStun) fxDetails.push('STUNNED!');

  return {
    damageDealt: actualDamage,
    shieldBlocked,
    healedHp,
    shieldGained,
    appliedStun,
    effectiveness,
    logText: `${attacker.creature.name} used ${spec.name}! ${fxDetails.join(' · ')}${effTag}`,
    vfxColor: spec.vfxColor,
    kind: spec.kind,
  };
}

export function calculateCaptureChance(
  wildHp: number,
  wildMaxHp: number,
  isMythic: boolean,
): number {
  const hpRatio = Math.max(0, Math.min(1, wildHp / Math.max(1, wildMaxHp)));
  const missingRatio = 1 - hpRatio;
  const base = 0.28 + missingRatio * 0.64;
  const penalty = isMythic ? 0.12 : 0;
  return Math.max(0.18, Math.min(0.96, Number((base - penalty).toFixed(2))));
}

export interface SpliceSaveState {
  unlockedIds: number[];
  hybrids: SpliceCreature[];
  activeUid: string;
  wins: number;
  captures: number;
}

const SAVE_STORAGE_KEY = 'mtp_splicedex_3d_save_v1';

export function createInitialSpliceSave(): SpliceSaveState {
  return {
    unlockedIds: [...DEFAULT_STARTER_IDS],
    hybrids: [],
    activeUid: `base-${DEFAULT_STARTER_IDS[0]}`,
    wins: 0,
    captures: DEFAULT_STARTER_IDS.length,
  };
}

export function loadSpliceSave(): SpliceSaveState {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createInitialSpliceSave();
    const parsed = JSON.parse(raw) as Partial<SpliceSaveState>;
    const unlockedSet = new Set<number>([
      ...DEFAULT_STARTER_IDS,
      ...(Array.isArray(parsed.unlockedIds)
        ? parsed.unlockedIds.filter((n) => typeof n === 'number' && n >= 1 && n <= 30)
        : []),
    ]);
    return {
      unlockedIds: Array.from(unlockedSet).sort((a, b) => a - b),
      hybrids: Array.isArray(parsed.hybrids) ? parsed.hybrids.slice(0, 24) : [],
      activeUid: typeof parsed.activeUid === 'string' ? parsed.activeUid : 'base-1',
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      captures: typeof parsed.captures === 'number' ? parsed.captures : unlockedSet.size,
    };
  } catch {
    return createInitialSpliceSave();
  }
}

export function persistSpliceSave(state: SpliceSaveState): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function pickWildEncounter(unlockedIds: number[], excludeId?: number): SpliceCreature {
  const locked = BASE_CREATURES.filter(
    (c) => !unlockedIds.includes(c.baseId) && c.baseId !== excludeId,
  );
  const pool = locked.length > 0 ? locked : BASE_CREATURES.filter((c) => c.baseId !== excludeId);
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || BASE_CREATURES[1];
}

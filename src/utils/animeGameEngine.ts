export const ANIME_GAME_SLUG = 'sakura-clash-heartbeat-academy';
export const SPLICE_3D_SLUG = 'splicedex-3d-chimera-arena';

export function isSplice3DGame(slug: string): boolean {
  return slug === SPLICE_3D_SLUG;
}

export function isPlayableBrowserGame(slug: string, browserGameUrl?: string | null): boolean {
  return (
    slug === ANIME_GAME_SLUG ||
    slug === SPLICE_3D_SLUG ||
    Boolean(typeof browserGameUrl === 'string' && browserGameUrl.trim())
  );
}

export function getPlayableBrowserButtonLabel(slug: string, browserGameUrl?: string | null): string {
  if (slug === SPLICE_3D_SLUG) return 'Play 3D Game Now';
  if (slug === ANIME_GAME_SLUG) return 'Play Anime Game Now';
  if (typeof browserGameUrl === 'string' && browserGameUrl.trim()) return 'Play in Browser';
  return 'Play Browser Game';
}

export type FighterId = 'hana' | 'ren' | 'sora';

export interface FighterProfile {
  id: FighterId;
  name: string;
  role: string;
  clubTitle: string;
  moveSpeed: number;
  jumpVelocity: number;
  powerMultiplier: number;
  primaryColor: string;
  accentColor: string;
  hairColor: string;
  finisherName: string;
  catchphrase: string;
}

export const FIGHTERS: Record<FighterId, FighterProfile> = {
  hana: {
    id: 'hana',
    name: 'Hana Sakuragi',
    role: 'Taekwondo Captain · Speed & Combos',
    clubTitle: 'Sakura Kick Club',
    moveSpeed: 345,
    jumpVelocity: -640,
    powerMultiplier: 1.0,
    primaryColor: '#1e293b',
    accentColor: '#e11d48',
    hairColor: '#4a2518',
    finisherName: 'Blossom Whirlwind Kick',
    catchphrase: 'Wait—that bento was supposed to be a secret!',
  },
  ren: {
    id: 'ren',
    name: 'Ren Kurosawa',
    role: 'Karate Prodigy · Heavy Counter',
    clubTitle: 'Black-Belt Honor Guard',
    moveSpeed: 305,
    jumpVelocity: -600,
    powerMultiplier: 1.16,
    primaryColor: '#172554',
    accentColor: '#2563eb',
    hairColor: '#0f172a',
    finisherName: 'Crimson Ember Breaker',
    catchphrase: 'I-It is not like I stayed late to spar with you or anything!',
  },
  sora: {
    id: 'sora',
    name: 'Sora Tachibana',
    role: 'Bento-Club Ace · Agile Trickster',
    clubTitle: 'Chaotic Snack Alliance',
    moveSpeed: 370,
    jumpVelocity: -670,
    powerMultiplier: 0.96,
    primaryColor: '#3b0764',
    accentColor: '#a855f7',
    hairColor: '#7c2d12',
    finisherName: 'Triple Bento Meteor',
    catchphrase: 'Rule #1 of the rooftop: never touch another fighter’s karaage!',
  },
};

export interface StoryChoice {
  id: string;
  label: string;
  tone: 'Romance' | 'Comedy' | 'Rivalry';
  affectionDelta: number;
  attackBonusPct: number;
  guardBonusPct: number;
  startMeterBonus: number;
  healHp: number;
  reactionLine: string;
  calloutBadge: string;
}

export interface StoryNode {
  id: 'intro' | 'intermission';
  speaker: string;
  stageTitle: string;
  sceneBackdrop: string;
  prompt: string;
  choices: StoryChoice[];
}

export function getStoryNode(
  chapterId: 'intro' | 'intermission',
  playerName: string,
  rivalName: string,
  lastRoundWinner?: 'player' | 'ai' | 'draw' | null,
): StoryNode {
  if (chapterId === 'intro') {
    return {
      id: 'intro',
      speaker: rivalName,
      stageTitle: 'Chapter 1 · The Rooftop Bento Incident',
      sceneBackdrop: '/src/assets/images/anime_comedy_club_1797489186610.jpg',
      prompt: `Sunset spills over Sakuragaoka High. ${rivalName} trips over a wooden practice sword, sending a homemade star-shaped bento flying toward ${playerName}! Everyone in the dojo freezes—including two blushing rivals.`,
      choices: [
        {
          id: 'catch-bento',
          label: 'Catch the bento mid-backflip & ask to share lunch after sparring',
          tone: 'Romance',
          affectionDelta: 26,
          attackBonusPct: 6,
          guardBonusPct: 5,
          startMeterBonus: 25,
          healHp: 0,
          reactionLine: `${rivalName} turns crimson red, stammering: "F-Fine! Only if you survive one round on the rooftop mat!"`,
          calloutBadge: 'DOKI-DOKI SPARK',
        },
        {
          id: 'karaage-tax',
          label: 'Grab a piece of golden karaage mid-air: "Bento tax claimed!"',
          tone: 'Comedy',
          affectionDelta: 15,
          attackBonusPct: 16,
          guardBonusPct: 0,
          startMeterBonus: 15,
          healHp: 0,
          reactionLine: `${rivalName}'s jaw drops with classic anime shock lines: "MY EMERGENCY FRIED CHICKEN?! Prepare for maximum punishment!"`,
          calloutBadge: 'KARAAGE HEIST',
        },
        {
          id: 'dojo-challenge',
          label: 'Bow formally: "Let our fists decide who keeps the clubroom!"',
          tone: 'Rivalry',
          affectionDelta: 10,
          attackBonusPct: 8,
          guardBonusPct: 18,
          startMeterBonus: 10,
          healHp: 0,
          reactionLine: `${rivalName} smirks and ties a headband tight: "Now you’re talking. Show me everything you’ve practiced!"`,
          calloutBadge: 'DOJO HONOR',
        },
      ],
    };
  }

  const opener =
    lastRoundWinner === 'player'
      ? `${rivalName} leans on the rooftop railing catching their breath, half-annoyed and half-smiling after Round 1.`
      : `${rivalName} strikes a dramatic victory pose—then accidentally drops a secret romance manga out of their uniform pocket!`;

  return {
    id: 'intermission',
    speaker: rivalName,
    stageTitle: 'Chapter 2 · Sunset Halftime Confessions',
    sceneBackdrop: '/src/assets/images/anime_arena_clash_1797489185956.jpg',
    prompt: opener,
    choices: [
      {
        id: 'compliment-form',
        label: 'Hand back the manga quietly: "Your footwork earlier was honestly breathtaking."',
        tone: 'Romance',
        affectionDelta: 28,
        attackBonusPct: 10,
        guardBonusPct: 8,
        startMeterBonus: 35,
        healHp: 15,
        reactionLine: `${rivalName} hides behind both hands: "Don’t say stuff like that before Round 2, idiot!" (+28 Heart & +35% Meter)`,
        calloutBadge: 'HEARTBEAT BOOST',
      },
      {
        id: 'tease-manga',
        label: 'Read the title aloud: "Volume 12 of \'My Rival Can’t Be This Cute\'?!"',
        tone: 'Comedy',
        affectionDelta: 16,
        attackBonusPct: 18,
        guardBonusPct: 0,
        startMeterBonus: 30,
        healHp: 8,
        reactionLine: `${rivalName} goes full chibi panic mode: "DON’T LOOK AT THE COVER! THAT’S RESEARCH FOR MY KICKING ARC!"`,
        calloutBadge: 'COMEDY CRIT',
      },
      {
        id: 'drink-matcha',
        label: 'Toss a cold sports drink & grin: "No holding back this round!"',
        tone: 'Rivalry',
        affectionDelta: 12,
        attackBonusPct: 8,
        guardBonusPct: 16,
        startMeterBonus: 20,
        healHp: 22,
        reactionLine: `${rivalName} catches it cleanly: "Deal. Whoever wins buys taiyaki at the station!"`,
        calloutBadge: 'SECOND WIND',
      },
    ],
  };
}

export type AttackKind = 'jab' | 'kick' | 'special';
export type FighterAnimState =
  | 'idle'
  | 'move'
  | 'jump'
  | 'guard'
  | 'windup'
  | 'active'
  | 'recovery'
  | 'hitstun'
  | 'ko';

export interface FighterCombatState {
  profile: FighterProfile;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  ghostHp: number;
  heartMeter: number;
  anim: FighterAnimState;
  attackKind: AttackKind | null;
  stateTimer: number;
  hitApplied: boolean;
  hitstunTimer: number;
  flashTimer: number;
  squashX: number;
  squashY: number;
  comboCount: number;
  strideDistance: number;
  atkBonusPct: number;
  guardBonusPct: number;
}

export interface CombatEffectEvent {
  type: 'hit' | 'guard' | 'special' | 'jump' | 'ko';
  x: number;
  y: number;
  intensity: number;
  callout?: string;
}

export interface ArenaState {
  arenaWidth: number;
  groundY: number;
  roundNumber: number;
  roundTimer: number;
  playerRounds: number;
  aiRounds: number;
  affection: number;
  maxCombo: number;
  totalDamageDealt: number;
  hitstopTimer: number;
  shakeTrauma: number;
  aiThinkTimer: number;
  roundOver: boolean;
  roundWinner: 'player' | 'ai' | 'draw' | null;
  roundEndDelay: number;
  bannerText: string;
  bannerTimer: number;
  player: FighterCombatState;
  ai: FighterCombatState;
  events: CombatEffectEvent[];
}

export interface PlayerInputState {
  left: boolean;
  right: boolean;
  guard: boolean;
  jumpPressed: boolean;
  jabPressed: boolean;
  kickPressed: boolean;
  specialPressed: boolean;
}

export interface ArenaBuffs {
  attackBonusPct: number;
  guardBonusPct: number;
  startMeter: number;
  affection: number;
}

export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 540;
export const GROUND_Y = 442;
const GRAVITY = 1760;

const ATTACK_SPECS: Record<
  AttackKind,
  {
    windup: number;
    active: number;
    recovery: number;
    range: number;
    damage: number;
    knockback: number;
    meterGain: number;
    hitstun: number;
    callout: string;
  }
> = {
  jab: {
    windup: 0.08,
    active: 0.11,
    recovery: 0.14,
    range: 105,
    damage: 9,
    knockback: 210,
    meterGain: 16,
    hitstun: 0.22,
    callout: 'SMACK!',
  },
  kick: {
    windup: 0.14,
    active: 0.13,
    recovery: 0.22,
    range: 132,
    damage: 16,
    knockback: 340,
    meterGain: 24,
    hitstun: 0.34,
    callout: 'SAKURA KICK!',
  },
  special: {
    windup: 0.2,
    active: 0.22,
    recovery: 0.3,
    range: 190,
    damage: 30,
    knockback: 520,
    meterGain: 0,
    hitstun: 0.52,
    callout: 'HEARTBREAKER!!',
  },
};

function createFighterState(
  id: FighterId,
  x: number,
  facing: 1 | -1,
  atkBonusPct = 0,
  guardBonusPct = 0,
  startMeter = 20,
): FighterCombatState {
  return {
    profile: FIGHTERS[id],
    x,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing,
    hp: 100,
    maxHp: 100,
    ghostHp: 100,
    heartMeter: Math.min(100, Math.max(0, startMeter)),
    anim: 'idle',
    attackKind: null,
    stateTimer: 0,
    hitApplied: false,
    hitstunTimer: 0,
    flashTimer: 0,
    squashX: 1,
    squashY: 1,
    comboCount: 0,
    strideDistance: 0,
    atkBonusPct,
    guardBonusPct,
  };
}

export function createInitialArenaState(
  playerId: FighterId,
  aiId: FighterId,
  buffs: ArenaBuffs,
): ArenaState {
  return {
    arenaWidth: ARENA_WIDTH,
    groundY: GROUND_Y,
    roundNumber: 1,
    roundTimer: 60,
    playerRounds: 0,
    aiRounds: 0,
    affection: buffs.affection,
    maxCombo: 0,
    totalDamageDealt: 0,
    hitstopTimer: 0,
    shakeTrauma: 0,
    aiThinkTimer: 0.45,
    roundOver: false,
    roundWinner: null,
    roundEndDelay: 0,
    bannerText: 'ROUND 1 · FIGHT!',
    bannerTimer: 1.5,
    player: createFighterState(playerId, 260, 1, buffs.attackBonusPct, buffs.guardBonusPct, buffs.startMeter),
    ai: createFighterState(aiId, 700, -1, 0, 0, 15),
    events: [],
  };
}

export function resetForNextRound(
  prev: ArenaState,
  roundNumber: number,
  extraBuffs?: { attackBonusPct: number; guardBonusPct: number; meterBonus: number; healHp: number; affection: number },
): ArenaState {
  const nextAtk = prev.player.atkBonusPct + (extraBuffs?.attackBonusPct ?? 0);
  const nextGuard = prev.player.guardBonusPct + (extraBuffs?.guardBonusPct ?? 0);
  const nextMeter = Math.min(100, Math.max(25, prev.player.heartMeter * 0.6 + (extraBuffs?.meterBonus ?? 0)));
  const player = createFighterState(prev.player.profile.id, 260, 1, nextAtk, nextGuard, nextMeter);
  if (extraBuffs?.healHp) {
    player.maxHp = 100 + extraBuffs.healHp;
    player.hp = player.maxHp;
    player.ghostHp = player.maxHp;
  }
  const ai = createFighterState(prev.ai.profile.id, 700, -1, roundNumber > 1 ? 6 : 0, 0, 20);
  return {
    ...prev,
    roundNumber,
    roundTimer: 60,
    affection: extraBuffs?.affection ?? prev.affection,
    hitstopTimer: 0,
    shakeTrauma: 0,
    aiThinkTimer: 0.5,
    roundOver: false,
    roundWinner: null,
    roundEndDelay: 0,
    bannerText: roundNumber === 3 ? 'FINAL ROUND · FIGHT!' : `ROUND ${roundNumber} · FIGHT!`,
    bannerTimer: 1.5,
    player,
    ai,
    events: [],
  };
}

export function canStartAttack(fighter: FighterCombatState): boolean {
  return (
    fighter.anim === 'idle' ||
    fighter.anim === 'move' ||
    fighter.anim === 'jump'
  );
}

export function startFighterAttack(fighter: FighterCombatState, kind: AttackKind): boolean {
  if (!canStartAttack(fighter)) return false;
  if (kind === 'special' && fighter.heartMeter < 100) return false;
  if (kind === 'special') {
    fighter.heartMeter = 0;
  }
  const spec = ATTACK_SPECS[kind];
  fighter.anim = 'windup';
  fighter.attackKind = kind;
  fighter.stateTimer = spec.windup;
  fighter.hitApplied = false;
  fighter.squashX = kind === 'special' ? 1.18 : 1.08;
  fighter.squashY = kind === 'special' ? 0.85 : 0.94;
  return true;
}

function stepFighterPhysics(f: FighterCombatState, dt: number, opponentX: number) {
  f.flashTimer = Math.max(0, f.flashTimer - dt);
  f.squashX += (1 - f.squashX) * Math.min(1, dt * 14);
  f.squashY += (1 - f.squashY) * Math.min(1, dt * 14);
  if (f.ghostHp > f.hp) {
    f.ghostHp = Math.max(f.hp, f.ghostHp - dt * 26);
  } else {
    f.ghostHp = f.hp;
  }

  // Face opponent when idle, moving, or guarding
  if (f.anim === 'idle' || f.anim === 'move' || f.anim === 'guard') {
    f.facing = opponentX >= f.x ? 1 : -1;
  }

  // Gravity & horizontal motion
  const wasAir = f.y < GROUND_Y;
  f.x += f.vx * dt;
  f.vy += GRAVITY * dt;
  f.y += f.vy * dt;

  if (f.y >= GROUND_Y) {
    f.y = GROUND_Y;
    if (wasAir) {
      f.squashX = 1.22;
      f.squashY = 0.78;
      if (f.anim === 'jump') {
        f.anim = Math.abs(f.vx) > 20 ? 'move' : 'idle';
      }
    }
    f.vy = 0;
  }

  // Bounds clamp with safe stage margins
  f.x = Math.max(68, Math.min(ARENA_WIDTH - 68, f.x));

  // Friction on ground during hitstun/attack/ko/guard
  if (f.y >= GROUND_Y && (f.anim === 'hitstun' || f.anim === 'ko' || f.anim === 'guard' || f.anim === 'windup' || f.anim === 'active' || f.anim === 'recovery')) {
    f.vx *= Math.max(0, 1 - dt * 9);
  }

  if (f.anim === 'move' && f.y >= GROUND_Y) {
    f.strideDistance += Math.abs(f.vx) * dt;
  }
}

function advanceAttackAndHit(
  attacker: FighterCombatState,
  defender: FighterCombatState,
  dt: number,
  state: ArenaState,
  isPlayerAttacking: boolean,
) {
  if (attacker.anim === 'hitstun') {
    attacker.hitstunTimer -= dt;
    if (attacker.hitstunTimer <= 0) {
      attacker.anim = attacker.y < GROUND_Y ? 'jump' : 'idle';
      defender.comboCount = 0;
    }
    return;
  }

  if (!attacker.attackKind) return;
  const spec = ATTACK_SPECS[attacker.attackKind];
  attacker.stateTimer -= dt;

  if (attacker.anim === 'windup' && attacker.stateTimer <= 0) {
    attacker.anim = 'active';
    attacker.stateTimer = spec.active;
    if (attacker.attackKind === 'special') {
      attacker.vx = attacker.facing * 420;
    } else if (attacker.attackKind === 'kick') {
      attacker.vx = attacker.facing * 150;
    }
  } else if (attacker.anim === 'active') {
    if (!attacker.hitApplied) {
      const dx = (defender.x - attacker.x) * attacker.facing;
      const dy = Math.abs(defender.y - attacker.y);
      if (dx >= -20 && dx <= spec.range && dy <= 105 && defender.anim !== 'ko') {
        attacker.hitApplied = true;
        const isGuarding = defender.anim === 'guard' && attacker.attackKind !== 'special';
        const rawDmg = spec.damage * attacker.profile.powerMultiplier * (1 + attacker.atkBonusPct / 100);
        const guardFactor = isGuarding ? Math.max(0.18, 0.35 - defender.guardBonusPct / 200) : Math.max(0.7, 1 - defender.guardBonusPct / 160);
        const finalDmg = Math.max(2, Math.round(rawDmg * guardFactor));

        defender.hp = Math.max(0, defender.hp - finalDmg);
        defender.flashTimer = isGuarding ? 0.04 : 0.08;
        defender.vx = attacker.facing * spec.knockback * (isGuarding ? 0.45 : 1);
        attacker.heartMeter = Math.min(100, attacker.heartMeter + spec.meterGain);
        defender.heartMeter = Math.min(100, defender.heartMeter + 10);

        if (isPlayerAttacking) {
          state.totalDamageDealt += finalDmg;
          state.affection = Math.min(100, state.affection + (attacker.attackKind === 'special' ? 5 : 1));
        }

        if (defender.hp <= 0) {
          defender.anim = 'ko';
          defender.attackKind = null;
          defender.vy = -340;
          defender.vx = attacker.facing * 420;
          state.hitstopTimer = 0.08;
          state.shakeTrauma = 0.9;
          state.events.push({
            type: 'ko',
            x: (attacker.x + defender.x) / 2,
            y: defender.y - 75,
            intensity: 1,
            callout: 'K.O.!!',
          });
        } else if (isGuarding) {
          defender.squashX = 0.9;
          defender.squashY = 1.06;
          state.hitstopTimer = 0.025;
          state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.25);
          state.events.push({
            type: 'guard',
            x: (attacker.x + defender.x) / 2,
            y: defender.y - 80,
            intensity: 0.4,
            callout: 'BLOCKED!',
          });
        } else {
          defender.anim = 'hitstun';
          defender.attackKind = null;
          defender.hitstunTimer = spec.hitstun;
          defender.squashX = 0.82;
          defender.squashY = 1.18;
          attacker.comboCount += 1;
          if (isPlayerAttacking) {
            state.maxCombo = Math.max(state.maxCombo, attacker.comboCount);
          }
          state.hitstopTimer = attacker.attackKind === 'special' ? 0.07 : attacker.attackKind === 'kick' ? 0.045 : 0.03;
          state.shakeTrauma = Math.min(1, state.shakeTrauma + (attacker.attackKind === 'special' ? 0.78 : attacker.attackKind === 'kick' ? 0.45 : 0.24));
          state.events.push({
            type: attacker.attackKind === 'special' ? 'special' : 'hit',
            x: (attacker.x + defender.x) / 2,
            y: defender.y - 84,
            intensity: attacker.attackKind === 'special' ? 1 : attacker.attackKind === 'kick' ? 0.7 : 0.45,
            callout: attacker.comboCount >= 3 ? `${attacker.comboCount}x DOKI COMBO!` : spec.callout,
          });
        }
      }
    }

    if (attacker.stateTimer <= 0) {
      attacker.anim = 'recovery';
      attacker.stateTimer = spec.recovery;
    }
  } else if (attacker.anim === 'recovery' && attacker.stateTimer <= 0) {
    attacker.anim = attacker.y < GROUND_Y ? 'jump' : 'idle';
    attacker.attackKind = null;
  }
}

function updateAiIntent(state: ArenaState, dt: number) {
  const ai = state.ai;
  const player = state.player;
  if (ai.anim === 'hitstun' || ai.anim === 'ko' || ai.anim === 'windup' || ai.anim === 'active' || ai.anim === 'recovery') {
    return;
  }

  const dist = Math.abs(player.x - ai.x);
  const difficultyRamp = 1 + (state.roundNumber - 1) * 0.18;
  state.aiThinkTimer -= dt * difficultyRamp;

  // Defensive check if player is winding up close
  if (player.anim === 'windup' && dist < 145 && state.aiThinkTimer <= 0.15) {
    ai.anim = 'guard';
    ai.vx = 0;
    state.aiThinkTimer = 0.26;
    return;
  }

  if (state.aiThinkTimer > 0) {
    if (ai.anim === 'move') {
      ai.vx = (player.x > ai.x ? 1 : -1) * ai.profile.moveSpeed * 0.78;
    }
    return;
  }

  state.aiThinkTimer = Math.max(0.18, 0.42 - state.roundNumber * 0.06);

  if (ai.heartMeter >= 100 && dist < 180) {
    ai.vx = 0;
    startFighterAttack(ai, 'special');
    return;
  }

  if (dist > 130) {
    ai.anim = 'move';
    ai.vx = (player.x > ai.x ? 1 : -1) * ai.profile.moveSpeed * 0.85;
  } else if (dist < 92) {
    ai.vx = 0;
    startFighterAttack(ai, state.roundTimer % 2 < 1 ? 'jab' : 'kick');
  } else {
    ai.vx = 0;
    if (Math.round(state.roundTimer * 10) % 5 === 0 && ai.y >= GROUND_Y) {
      ai.vy = ai.profile.jumpVelocity * 0.9;
      ai.anim = 'jump';
    } else {
      startFighterAttack(ai, 'kick');
    }
  }
}

export function stepArenaFrame(
  state: ArenaState,
  rawDt: number,
  input: PlayerInputState,
): ArenaState {
  const dt = Math.min(0.05, Math.max(0, rawDt));
  state.events = [];
  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.2);
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  }

  // Hitstop freezes physics briefly for crispy anime impact feel
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return state;
  }

  if (state.roundOver) {
    state.roundEndDelay = Math.max(0, state.roundEndDelay - dt);
    stepFighterPhysics(state.player, dt, state.ai.x);
    stepFighterPhysics(state.ai, dt, state.player.x);
    return state;
  }

  // Round clock countdown
  state.roundTimer = Math.max(0, state.roundTimer - dt);

  // Player controls
  const p = state.player;
  if (p.anim !== 'hitstun' && p.anim !== 'ko' && p.anim !== 'windup' && p.anim !== 'active' && p.anim !== 'recovery') {
    if (input.specialPressed && p.heartMeter >= 100) {
      p.vx = 0;
      startFighterAttack(p, 'special');
    } else if (input.kickPressed) {
      p.vx = 0;
      startFighterAttack(p, 'kick');
    } else if (input.jabPressed) {
      p.vx = 0;
      startFighterAttack(p, 'jab');
    } else if (input.guard && p.y >= GROUND_Y) {
      p.anim = 'guard';
      p.vx = 0;
    } else {
      if (input.jumpPressed && p.y >= GROUND_Y) {
        p.vy = p.profile.jumpVelocity;
        p.anim = 'jump';
        p.squashX = 0.85;
        p.squashY = 1.18;
        state.events.push({ type: 'jump', x: p.x, y: GROUND_Y, intensity: 0.4 });
      }
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.vx = dir * p.profile.moveSpeed;
      if (p.y >= GROUND_Y) {
        p.anim = dir !== 0 ? 'move' : 'idle';
      }
    }
  }

  updateAiIntent(state, dt);

  stepFighterPhysics(state.player, dt, state.ai.x);
  stepFighterPhysics(state.ai, dt, state.player.x);

  // Soft body separation so characters don't overlap identically
  const minDist = 58;
  const distBetween = state.ai.x - state.player.x;
  if (Math.abs(distBetween) < minDist && Math.abs(state.ai.y - state.player.y) < 70) {
    const push = (minDist - Math.abs(distBetween)) * 0.5;
    const sign = distBetween >= 0 ? 1 : -1;
    state.player.x = Math.max(68, state.player.x - sign * push);
    state.ai.x = Math.min(ARENA_WIDTH - 68, state.ai.x + sign * push);
  }

  advanceAttackAndHit(state.player, state.ai, dt, state, true);
  advanceAttackAndHit(state.ai, state.player, dt, state, false);

  // Passive heart meter charge over time so finishers stay accessible (skip while actively performing a special)
  if (state.player.attackKind !== 'special') {
    state.player.heartMeter = Math.min(100, state.player.heartMeter + dt * 4.5);
  }
  if (state.ai.attackKind !== 'special') {
    state.ai.heartMeter = Math.min(100, state.ai.heartMeter + dt * 3.5);
  }

  // Check round end
  if (state.player.hp <= 0 || state.ai.hp <= 0 || state.roundTimer <= 0) {
    state.roundOver = true;
    state.roundEndDelay = 1.35;
    if (state.ai.hp <= 0 || (state.roundTimer <= 0 && state.player.hp > state.ai.hp)) {
      state.roundWinner = 'player';
      state.playerRounds += 1;
      state.bannerText = `${state.player.profile.name.toUpperCase()} WINS ROUND ${state.roundNumber}!`;
    } else if (state.player.hp <= 0 || (state.roundTimer <= 0 && state.ai.hp > state.player.hp)) {
      state.roundWinner = 'ai';
      state.aiRounds += 1;
      state.bannerText = `${state.ai.profile.name.toUpperCase()} WINS ROUND ${state.roundNumber}!`;
    } else {
      state.roundWinner = 'draw';
      state.playerRounds += 1;
      state.aiRounds += 1;
      state.bannerText = 'DOUBLE KNOCKOUT DRAW!';
    }
    state.bannerTimer = 2.0;
  }

  return state;
}

export interface MatchEnding {
  id: 'true-romance' | 'comedy-champion' | 'tsundere-rematch' | 'dojo-chores';
  victory: boolean;
  title: string;
  subtitle: string;
  epilogue: string;
  backdrop: string;
}

export function evaluateMatchEnding(
  playerRounds: number,
  aiRounds: number,
  affection: number,
  playerName: string,
  rivalName: string,
): MatchEnding {
  const victory = playerRounds >= aiRounds;
  if (victory && affection >= 55) {
    return {
      id: 'true-romance',
      victory: true,
      title: 'True Romance Ending · Rooftop Confession',
      subtitle: 'Championship Won + Heart Meter Maxed',
      epilogue: `Amidst drifting sunset sakura petals, ${rivalName} stops pretending to complain about the shared bento and finally laughs: "Fine... let’s walk home together after dojo cleanup, okay?"`,
      backdrop: '/src/assets/images/anime_sakura_cover_1797489187038.jpg',
    };
  }
  if (victory) {
    return {
      id: 'comedy-champion',
      victory: true,
      title: 'Comedy Chaos Ending · Ruler of the Bento Cup',
      subtitle: 'Undefeated Rooftop Martial Artist',
      epilogue: `${playerName} claims the golden trophy and the entire tray of crispy karaage while the whole martial arts club cheers—prompting ${rivalName} to swear an immediate dramatic rematch tomorrow!`,
      backdrop: '/src/assets/images/anime_comedy_club_1797489186610.jpg',
    };
  }
  if (affection >= 50) {
    return {
      id: 'tsundere-rematch',
      victory: false,
      title: 'Tsundere Rematch · Buy Me Taiyaki First!',
      subtitle: 'Close Match · High Affection Spark',
      epilogue: `${rivalName} wins on points, helps ${playerName} up with a soft grin, and mutters: "Don’t sulk! We’re grabbing sweet taiyaki by the train station—my treat if you promise a rematch."`,
      backdrop: '/src/assets/images/anime_sakura_cover_1797489187038.jpg',
    };
  }
  return {
    id: 'dojo-chores',
    victory: false,
    title: 'Dojo Comedy Ending · Tatami Mop Duty',
    subtitle: 'Valiant Effort · Comic Defeat',
    epilogue: `${rivalName} takes the belt while ${playerName} gets sentenced to mopping all forty tatami mats—only for both rivals to end up laughing over a wooden-sword duel with mop handles!`,
    backdrop: '/src/assets/images/anime_comedy_club_1797489186610.jpg',
  };
}

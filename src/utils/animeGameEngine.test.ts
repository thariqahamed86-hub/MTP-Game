import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIME_GAME_SLUG,
  createInitialArenaState,
  evaluateMatchEnding,
  getPlayableBrowserButtonLabel,
  getStoryNode,
  isPlayableBrowserGame,
  resetForNextRound,
  startFighterAttack,
  stepArenaFrame,
  type PlayerInputState,
} from './animeGameEngine';

const IDLE_INPUT: PlayerInputState = {
  left: false,
  right: false,
  guard: false,
  jumpPressed: false,
  jabPressed: false,
  kickPressed: false,
  specialPressed: false,
};

test('isPlayableBrowserGame identifies flagship slugs and uploaded browserGameUrl bundles', () => {
  assert.equal(isPlayableBrowserGame(ANIME_GAME_SLUG), true);
  assert.equal(isPlayableBrowserGame('counter-strike-2'), false);
  assert.equal(isPlayableBrowserGame('custom-web-game', '/browser-games/custom-123/index.html'), true);
  assert.equal(
    getPlayableBrowserButtonLabel('custom-web-game', '/browser-games/custom-123/index.html'),
    'Play in Browser',
  );
});

test('comedy and romance story nodes expose branching affection and buff choices', () => {
  const intro = getStoryNode('intro', 'Hana Sakuragi', 'Ren Kurosawa');
  assert.equal(intro.choices.length, 3);
  const romance = intro.choices.find((c) => c.tone === 'Romance');
  const comedy = intro.choices.find((c) => c.tone === 'Comedy');
  assert.ok(romance && romance.affectionDelta >= 20);
  assert.ok(comedy && comedy.attackBonusPct >= 15);
});

test('arena combat steps movement, jumping, attacks, damage, and hitstop cleanly', () => {
  let state = createInitialArenaState('hana', 'ren', {
    attackBonusPct: 16,
    guardBonusPct: 10,
    startMeter: 100,
    affection: 30,
  });

  // Move player within striking distance of AI
  state.player.x = 610;
  state.ai.x = 695;
  state.ai.anim = 'idle';

  // Trigger Heart Finisher special attack
  state = stepArenaFrame(state, 0.016, { ...IDLE_INPUT, specialPressed: true });
  assert.equal(state.player.anim, 'windup');
  assert.equal(state.player.attackKind, 'special');
  assert.equal(state.player.heartMeter, 0);

  // Advance past windup (0.2s) into active hitbox frames (must advance step by step without dt clamping skipping frames)
  for (let i = 0; i < 16; i += 1) {
    state = stepArenaFrame(state, 0.02, IDLE_INPUT);
  }

  assert.ok(state.ai.hp < 100, `Expected AI HP to drop below 100, got ${state.ai.hp}`);
  assert.ok(state.totalDamageDealt > 0);
  assert.ok(state.affection > 30);
});

test('guarded jab reduces damage while still awarding meter', () => {
  let state = createInitialArenaState('hana', 'ren', {
    attackBonusPct: 0,
    guardBonusPct: 0,
    startMeter: 20,
    affection: 15,
  });
  state.player.x = 620;
  state.ai.x = 690;
  state.ai.anim = 'guard';

  const started = startFighterAttack(state.player, 'jab');
  assert.equal(started, true);

  for (let i = 0; i < 10; i += 1) {
    state = stepArenaFrame(state, 0.02, IDLE_INPUT);
  }

  // Guarded jab should leave AI above 90 HP (reduced from ~9 full dmg to ~3)
  assert.ok(state.ai.hp > 90 && state.ai.hp < 100);
});

test('round transition carries buffs and heals properly while preserving round counts', () => {
  const state = createInitialArenaState('sora', 'hana', {
    attackBonusPct: 10,
    guardBonusPct: 10,
    startMeter: 40,
    affection: 26,
  });
  state.playerRounds = 1;
  const r2 = resetForNextRound(state, 2, {
    attackBonusPct: 10,
    guardBonusPct: 8,
    meterBonus: 35,
    healHp: 15,
    affection: 54,
  });
  assert.equal(r2.roundNumber, 2);
  assert.equal(r2.playerRounds, 1);
  assert.equal(r2.player.maxHp, 115);
  assert.equal(r2.player.hp, 115);
  assert.equal(r2.affection, 54);
});

test('ending evaluator selects romance, comedy, or rematch endings by score and affection', () => {
  assert.equal(
    evaluateMatchEnding(2, 1, 60, 'Hana', 'Ren').id,
    'true-romance',
  );
  assert.equal(
    evaluateMatchEnding(2, 0, 30, 'Hana', 'Ren').id,
    'comedy-champion',
  );
  assert.equal(
    evaluateMatchEnding(1, 2, 55, 'Hana', 'Ren').id,
    'tsundere-rematch',
  );
  assert.equal(
    evaluateMatchEnding(0, 2, 20, 'Hana', 'Ren').id,
    'dojo-chores',
  );
});

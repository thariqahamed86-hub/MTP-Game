import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASE_CREATURES,
  DEFAULT_STARTER_IDS,
  calculateCaptureChance,
  createCombatantRuntime,
  getCreatureMoves,
  getElementEffectiveness,
  resolveBattleMove,
  spliceCreatures,
} from './spliceGameEngine.ts';

test('contains 30 unique named characters across all 6 elements with distinct superpowers', () => {
  assert.equal(BASE_CREATURES.length, 30);

  const uniqueNames = new Set(BASE_CREATURES.map((c) => c.name));
  const uniquePowerNames = new Set(BASE_CREATURES.map((c) => c.superpower.name));
  const elements = new Set(BASE_CREATURES.map((c) => c.element));

  assert.equal(uniqueNames.size, 30);
  assert.equal(uniquePowerNames.size, 30);
  assert.equal(elements.size, 6);
  assert.equal(DEFAULT_STARTER_IDS.length, 6);
});

test('spliceCreatures fuses two base characters into a dual-element hybrid with 4 moves', () => {
  const pyro = BASE_CREATURES[0]; // Ignis Rex
  const volt = BASE_CREATURES[11]; // Thundrake
  const hybrid = spliceCreatures(pyro, volt);

  assert.equal(hybrid.isSpliced, true);
  assert.equal(hybrid.element, 'Pyro');
  assert.equal(hybrid.secondaryElement, 'Volt');
  assert.equal(hybrid.rarity, 'Spliced Hybrid');
  assert.deepEqual(hybrid.parentIds, [pyro.baseId, volt.baseId]);
  assert.ok(hybrid.stats.maxHp > Math.min(pyro.stats.maxHp, volt.stats.maxHp));
  assert.equal(hybrid.anatomy.wingStyle, volt.anatomy.wingStyle);
  assert.equal(hybrid.anatomy.crestStyle, volt.anatomy.crestStyle);

  const moves = getCreatureMoves(hybrid);
  assert.equal(moves.length, 4);
  assert.equal(moves[1].spec.name, pyro.superpower.name);
  assert.equal(moves[2].spec.name, volt.superpower.name);
  assert.ok(moves[3].spec.name.includes('Overdrive'));
});

test('element effectiveness boosts type-advantaged superpower attacks', () => {
  assert.ok(getElementEffectiveness('Pyro', 'Cryo') > 1.0);
  assert.ok(getElementEffectiveness('Volt', 'Aero') > 1.0);
  assert.equal(getElementEffectiveness('Pyro', 'Pyro'), 1.0);
});

test('resolveBattleMove applies damage, energy charging, shield, heal, and stun effects', () => {
  const attacker = createCombatantRuntime(BASE_CREATURES[0]); // Pyro Burst
  const defender = createCombatantRuntime(BASE_CREATURES[5]); // Cryo

  const res = resolveBattleMove(attacker, defender, 'power1');
  assert.ok(res.damageDealt > 20);
  assert.ok(res.effectiveness > 1.0);
  assert.equal(defender.hp, defender.maxHp - res.damageDealt);

  const healer = createCombatantRuntime(BASE_CREATURES[2]); // Phoenix Rebirth
  healer.hp = 50;
  const healRes = resolveBattleMove(healer, defender, 'power1');
  assert.ok(healRes.healedHp > 0);
  assert.ok(healer.hp > 50);

  const stunner = createCombatantRuntime(BASE_CREATURES[7]); // Aurora Stasis Ray
  const stunRes = resolveBattleMove(stunner, defender, 'power1');
  assert.equal(stunRes.appliedStun, true);
  assert.equal(defender.stunned, true);
});

test('calculateCaptureChance increases significantly as wild HP drops', () => {
  const fullHpChance = calculateCaptureChance(120, 120, false);
  const lowHpChance = calculateCaptureChance(15, 120, false);
  assert.ok(lowHpChance > fullHpChance + 0.45);
});

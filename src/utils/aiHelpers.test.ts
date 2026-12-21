import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiError,
  isTransientGeminiError,
  sanitizeSpliceArchitectPlan,
  selectRelevantCatalogueForPrompt,
  stripJsonCodeFences,
} from './aiHelpers';
import type { GameItem } from '../types/mtp';

function makeGame(overrides: Partial<GameItem> & { id: number; slug: string; title: string }): GameItem {
  return {
    id: overrides.id,
    slug: overrides.slug,
    title: overrides.title,
    subtitle: overrides.subtitle ?? 'Action showcase',
    description: overrides.description ?? 'Description',
    genre: overrides.genre ?? 'Action',
    tags: overrides.tags ?? ['action'],
    developer: overrides.developer ?? 'Studio',
    publisher: overrides.publisher ?? 'Publisher',
    releaseDate: '2026-01-01',
    platforms: ['PC'],
    rating: overrides.rating ?? 4.5,
    reviewCount: 100,
    priceCents: overrides.priceCents ?? 1200,
    discountPercent: overrides.discountPercent ?? 0,
    isFree: overrides.isFree ?? false,
    isOpenSource: overrides.isOpenSource ?? false,
    isFeatured: overrides.isFeatured ?? false,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 10,
    languages: ['English'],
    minSpecs: overrides.minSpecs ?? {
      os: 'Windows 10',
      cpu: 'Core i3',
      ram: '8 GB',
      gpu: 'GTX 1050',
      storage: '10 GB',
    },
    recSpecs: {
      os: 'Windows 11',
      cpu: 'Core i5',
      ram: '16 GB',
      gpu: 'RTX 3060',
      storage: '10 GB',
    },
    coverArt: '/cover.jpg',
    heroBanner: '/hero.jpg',
    screenshots: [],
    trailerUrl: '',
    officialStoreUrl: 'https://example.com',
    distributionLicense: 'Commercial',
    packageChecksum: 'abc',
    version: '1.0.0',
    downloadCount: 0,
  };
}

test('selectRelevantCatalogueForPrompt prioritizes matching price, FOSS, and specs', () => {
  const games: GameItem[] = [
    makeGame({
      id: 1,
      slug: 'heavy-aaa',
      title: 'Heavy Siege',
      priceCents: 4999,
      minSpecs: { os: 'Win', cpu: 'i7', ram: '16 GB', gpu: 'RTX', storage: '80 GB' },
    }),
    makeGame({
      id: 2,
      slug: 'open-arena',
      title: 'OpenArena',
      priceCents: 0,
      isFree: true,
      isOpenSource: true,
      minSpecs: { os: 'Linux', cpu: 'Dual Core', ram: '2 GB', gpu: 'OpenGL', storage: '2 GB' },
    }),
    makeGame({
      id: 3,
      slug: 'splicedex-3d-chimera-arena',
      title: 'SpliceDex 3D',
      priceCents: 0,
      isFree: true,
      genre: '3D Creature RPG',
    }),
  ];

  const picked = selectRelevantCatalogueForPrompt('free open source games for 4GB RAM', games, 2);
  assert.equal(picked.length, 2);
  assert.equal(picked[0].slug, 'open-arena');
});

test('sanitizeSpliceArchitectPlan clamps invalid parent IDs to unlocked roster', () => {
  const unlocked = [
    { baseId: 1, name: 'Ignis Rex', element: 'Pyro', superpowerName: 'Solar Flare', superpowerDesc: 'Burns foes' },
    { baseId: 6, name: 'Glaciwolf', element: 'Cryo', superpowerName: 'Frostbite Surge', superpowerDesc: 'Chills foes' },
  ];

  const sanitized = sanitizeSpliceArchitectPlan(
    {
      parentAId: 99,
      parentBId: 1,
      hybridName: 'Frost@Rex!! Overdrive Extremely Long Name Beyond Limit',
      lore: '  Forged in thermal ice.  ',
    },
    unlocked,
  );

  assert.equal(sanitized.parentAId, 1);
  assert.equal(sanitized.parentBId, 6);
  assert.ok(sanitized.hybridName.length <= 22);
  assert.equal(sanitized.lore, 'Forged in thermal ice.');
});

test('classifyGeminiError returns actionable status codes for missing/invalid/busy/timeout errors', () => {
  const missing = classifyGeminiError(new Error('GEMINI_API_KEY is not configured.'));
  assert.equal(missing.status, 503);
  assert.equal(missing.code, 'GEMINI_KEY_MISSING');

  const quota = classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED'));
  assert.equal(quota.status, 429);
  assert.equal(quota.code, 'RESOURCE_EXHAUSTED');

  const busy = classifyGeminiError(
    new Error('503 gemini-4-hydrogen is currently experiencing high demand.'),
  );
  assert.equal(busy.status, 503);
  assert.equal(busy.code, 'MODEL_BUSY');

  const timeout = classifyGeminiError(new Error('Gemini (gemini-helium) timed out after 18s.'));
  assert.equal(timeout.status, 504);
  assert.equal(timeout.code, 'GEMINI_TIMEOUT');
});

test('isTransientGeminiError and stripJsonCodeFences handle failover and fenced JSON', () => {
  assert.equal(isTransientGeminiError(new Error('503 high demand')), true);
  assert.equal(isTransientGeminiError(new Error('timed out after 18s')), true);
  assert.equal(isTransientGeminiError(new Error('API_KEY_INVALID')), false);
  assert.equal(
    stripJsonCodeFences('```json\n{"reply":"Hello","suggestedSlugs":[]}\n```'),
    '{"reply":"Hello","suggestedSlugs":[]}',
  );
});

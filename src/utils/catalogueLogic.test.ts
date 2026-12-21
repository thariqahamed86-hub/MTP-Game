import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFinalPriceCents,
  formatGamePrice,
  formatOriginalGamePrice,
  convertCurrencyInputToUsdCents,
  localizeCurrencyText,
  formatDuration,
  computeXpLevel,
  filterAndSortGames,
  computeRecommendedGames,
  verifyLicenseForInstall,
  validateSafeUrl,
  validateGameInput,
} from './catalogueLogic';
import type { GameItem } from '../types/mtp';

const sampleGames: GameItem[] = [
  {
    id: 1,
    slug: 'elden-ring',
    title: 'Elden Ring',
    subtitle: 'Rise, Tarnished',
    description: 'An expansive dark fantasy action RPG set in the Lands Between.',
    genre: 'RPG',
    tags: ['Soulslike', 'Open World', 'Fantasy'],
    developer: 'FromSoftware',
    publisher: 'Bandai Namco',
    releaseDate: '2022-02-25',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    rating: 4.9,
    reviewCount: 4200,
    priceCents: 5999,
    discountPercent: 30,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 60,
    languages: ['English', 'Japanese'],
    minSpecs: { os: 'Win 10', cpu: 'i5-8400', ram: '12 GB', gpu: 'GTX 1060', storage: '60 GB' },
    recSpecs: { os: 'Win 11', cpu: 'i7-8700K', ram: '16 GB', gpu: 'GTX 1070', storage: '60 GB SSD' },
    coverArt: '',
    heroBanner: '',
    screenshots: [],
    trailerUrl: '',
    officialStoreUrl: 'https://store.steampowered.com/app/1245620/ELDEN_RING/',
    distributionLicense: 'Commercial Proprietary — Official Store Redirect',
    packageChecksum: '',
    version: '1.16',
    downloadCount: 950000,
  },
  {
    id: 2,
    slug: 'veloren',
    title: 'Veloren',
    subtitle: 'Open-Source Voxel RPG',
    description: 'A multiplayer voxel action RPG written in Rust under GPLv3.',
    genre: 'RPG',
    tags: ['Voxel', 'Open World', 'Fantasy', 'Co-op'],
    developer: 'Veloren Contributors',
    publisher: 'Veloren Community',
    releaseDate: '2024-06-15',
    platforms: ['Windows', 'Linux', 'macOS'],
    rating: 4.7,
    reviewCount: 840,
    priceCents: 0,
    discountPercent: 0,
    isFree: true,
    isOpenSource: true,
    isFeatured: true,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 1.4,
    languages: ['English', 'German', 'French'],
    minSpecs: { os: 'Win 10', cpu: 'Dual Core', ram: '4 GB', gpu: 'OpenGL 3.3', storage: '2 GB' },
    recSpecs: { os: 'Win 11', cpu: 'Quad Core', ram: '8 GB', gpu: 'GTX 1050', storage: '4 GB SSD' },
    coverArt: '',
    heroBanner: '',
    screenshots: [],
    trailerUrl: '',
    officialStoreUrl: 'https://veloren.net/',
    distributionLicense: 'GNU GPLv3 — Authorized Direct Distribution',
    packageChecksum: 'sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    version: '0.16.0',
    downloadCount: 410000,
  },
  {
    id: 3,
    slug: 'forza-horizon-5',
    title: 'Forza Horizon 5',
    subtitle: 'Horizon Mexico',
    description: 'Vibrant open-world motorsport adventure across Mexico.',
    genre: 'Racing',
    tags: ['Motorsport', 'Open World', 'Multiplayer'],
    developer: 'Playground Games',
    publisher: 'Xbox Game Studios',
    releaseDate: '2021-11-09',
    platforms: ['Windows', 'Xbox'],
    rating: 4.8,
    reviewCount: 3100,
    priceCents: 5999,
    discountPercent: 50,
    isFree: false,
    isOpenSource: false,
    isFeatured: false,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 110,
    languages: ['English', 'Spanish'],
    minSpecs: { os: 'Win 10', cpu: 'i5-4460', ram: '8 GB', gpu: 'GTX 970', storage: '110 GB' },
    recSpecs: { os: 'Win 11', cpu: 'i5-8400', ram: '16 GB', gpu: 'GTX 1070', storage: '110 GB SSD' },
    coverArt: '',
    heroBanner: '',
    screenshots: [],
    trailerUrl: '',
    officialStoreUrl: 'https://store.steampowered.com/app/1551360/Forza_Horizon_5/',
    distributionLicense: 'Commercial Proprietary — Official Store Redirect',
    packageChecksum: '',
    version: '3.65',
    downloadCount: 780000,
  },
];

test('pricing and discount calculation defaults to Indian Rupees (INR) and supports global currencies', () => {
  assert.equal(computeFinalPriceCents(5999, 50), 3000);
  assert.equal(computeFinalPriceCents(0, 20), 0);
  assert.equal(formatGamePrice(5999, 50, false), '₹2,520');
  assert.equal(formatOriginalGamePrice(5999, 50, false), '₹5,039');
  assert.equal(formatGamePrice(5999, 50, false, 'USD'), '$30.00');
  assert.equal(formatGamePrice(2999, 0, false, 'JPY'), '¥4,558');
  assert.equal(formatGamePrice(0, 0, true), 'Free');
  assert.equal(convertCurrencyInputToUsdCents(2520, 'INR'), 3000);
  assert.equal(
    localizeCurrencyText('MTP Winter Championship: $50,000 Prize Pool', 'INR'),
    'MTP Winter Championship: ₹42,00,000 Prize Pool',
  );
  assert.equal(localizeCurrencyText('$25,000', 'INR'), '₹21,00,000');
});

test('duration and XP level math produce deterministic values', () => {
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(3661), '01:01:01');
  const lvl = computeXpLevel(625);
  assert.equal(lvl.level, 3);
  assert.equal(lvl.currentLevelXp, 125);
  assert.equal(lvl.progressPct, 50);
});

test('catalogue filtering, search, and sorting work accurately', () => {
  const openSource = filterAndSortGames(sampleGames, { priceFilter: 'open-source' });
  assert.equal(openSource.length, 1);
  assert.equal(openSource[0].slug, 'veloren');

  const rpgSorted = filterAndSortGames(sampleGames, { genre: 'RPG', sortBy: 'rating' });
  assert.equal(rpgSorted.length, 2);
  assert.equal(rpgSorted[0].slug, 'elden-ring');

  const searchRes = filterAndSortGames(sampleGames, { search: 'mexico' });
  assert.equal(searchRes.length, 0); // search checks title/dev/pub/genre/tags
  const searchDev = filterAndSortGames(sampleGames, { search: 'playground' });
  assert.equal(searchDev.length, 1);

  const xboxGames = filterAndSortGames(sampleGames, { platform: 'Xbox' });
  assert.equal(xboxGames.length, 2);
  const psGames = filterAndSortGames(sampleGames, { platform: 'PlayStation' });
  assert.equal(psGames.length, 1);
  assert.equal(psGames[0].slug, 'elden-ring');
  const pcGames = filterAndSortGames(sampleGames, { platform: 'PC' });
  assert.equal(pcGames.length, 3);

  const specials = filterAndSortGames(sampleGames, { priceFilter: 'specials' });
  assert.equal(specials.length, 2);

  const budgetGame: GameItem = {
    ...sampleGames[0],
    id: 99,
    slug: 'budget-indie',
    title: 'Budget Indie',
    priceCents: 499,
    discountPercent: 50,
    isFree: false,
  };
  const under500 = filterAndSortGames([...sampleGames, budgetGame], { priceFilter: 'under-500' });
  assert.equal(under500.length, 1);
  assert.equal(under500[0].slug, 'budget-indie');
  const under250 = filterAndSortGames([...sampleGames, budgetGame], { priceFilter: 'under-250' });
  assert.equal(under250.length, 1);
});

test('recommendation engine ranks shared genre & tags higher', () => {
  const recs = computeRecommendedGames(sampleGames[0], sampleGames, 2);
  assert.equal(recs[0].slug, 'veloren');
  assert.equal(recs[1].slug, 'forza-horizon-5');
});

test('licensing check distinguishes authorized open-source vs proprietary store redirect', () => {
  const proprietary = verifyLicenseForInstall(sampleGames[0]);
  assert.equal(proprietary.canDirectInstall, false);
  assert.equal(proprietary.channel, 'official-external-store');

  const openSrc = verifyLicenseForInstall(sampleGames[1]);
  assert.equal(openSrc.canDirectInstall, true);
  assert.equal(openSrc.channel, 'mtp-launcher-authorized');
});

test('URL and game form validation reject unsafe schemes and incomplete inputs', () => {
  assert.equal(validateSafeUrl('https://veloren.net/'), true);
  assert.equal(validateSafeUrl('javascript:alert(1)'), false);
  assert.equal(validateSafeUrl('data:text/html,hi'), false);

  const invalid = validateGameInput({ title: 'A', officialStoreUrl: 'javascript:void(0)' });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 3);

  const valid = validateGameInput({
    title: 'Mindustry',
    genre: 'Strategy',
    developer: 'Anuken',
    publisher: 'Anuken',
    description: 'A hybrid tower-defense sandbox factory automation game.',
    officialStoreUrl: 'https://mindustrygame.github.io/',
    priceCents: 0,
  });
  assert.equal(valid.valid, true);

  const validZipOnly = validateGameInput({
    title: 'Starlight Orbit',
    genre: 'Arcade',
    developer: 'MTP Indie',
    publisher: 'MTP Indie',
    description: 'Playable HTML5 WebGL browser game uploaded as a zip bundle.',
    officialStoreUrl: '',
    browserGameUrl: '/browser-games/starlight-orbit/index.html',
    priceCents: 0,
  });
  assert.equal(validZipOnly.valid, true);

  const unsafeStoreEvenWithZip = validateGameInput({
    title: 'Starlight Orbit',
    genre: 'Arcade',
    developer: 'MTP Indie',
    publisher: 'MTP Indie',
    description: 'Playable HTML5 WebGL browser game uploaded as a zip bundle.',
    officialStoreUrl: 'javascript:alert(1)',
    browserGameUrl: '/browser-games/starlight-orbit/index.html',
    priceCents: 0,
  });
  assert.equal(unsafeStoreEvenWithZip.valid, false);

  const validDesktopPkg = validateGameInput({
    title: 'Mecha Arena Win64',
    genre: 'Action',
    developer: 'MTP Studio',
    publisher: 'MTP Studio',
    description: 'Standalone Windows 64-bit .exe build packaged inside game.zip.',
    officialStoreUrl: '',
    downloadPackageUrl: '/api/packages/mecha-arena-win64.zip',
    priceCents: 0,
  });
  assert.equal(validDesktopPkg.valid, true);
});

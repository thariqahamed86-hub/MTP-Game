import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminGamePayload,
  createEmptyAdminGameForm,
  detectUploadedMediaType,
  gameToAdminFormState,
  normalizeServerGamePayload,
  normalizeSystemSpecsInput,
  parseCommaSeparatedList,
  DEFAULT_MIN_SPECS,
} from './adminGameForm';
import type { GameItem } from '../types/mtp';

test('detectUploadedMediaType validates image and video magic bytes and rejects SVG/HTML spoofs', () => {
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  assert.equal(detectUploadedMediaType(pngBytes, 'cover.png')?.ext, 'png');
  assert.equal(detectUploadedMediaType(pngBytes, 'cover.png')?.kind, 'image');

  const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.equal(detectUploadedMediaType(jpegBytes, 'shot.jpg')?.ext, 'jpg');

  const webpBytes = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
  assert.equal(detectUploadedMediaType(webpBytes, 'banner.webp')?.ext, 'webp');

  const mp4Bytes = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  assert.equal(detectUploadedMediaType(mp4Bytes, 'trailer.mp4')?.ext, 'mp4');
  assert.equal(detectUploadedMediaType(mp4Bytes, 'trailer.mp4')?.kind, 'video');

  const webmBytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]);
  assert.equal(detectUploadedMediaType(webmBytes, 'trailer.webm')?.ext, 'webm');

  // Reject SVG even if magic bytes look odd or extension is .svg
  const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  assert.equal(detectUploadedMediaType(svgBytes, 'xss.svg'), null);
  assert.equal(detectUploadedMediaType(pngBytes, 'xss.svg'), null);
  assert.equal(detectUploadedMediaType(Buffer.from('plain text file'), 'fake.png'), null);
});

test('parseCommaSeparatedList trims and deduplicates tags and languages', () => {
  assert.deepEqual(
    parseCommaSeparatedList('RPG, Open World, rpg, Action , , Co-op'),
    ['RPG', 'Open World', 'Action', 'Co-op'],
  );
  assert.deepEqual(parseCommaSeparatedList('   ', ['English']), ['English']);
});

test('normalizeSystemSpecsInput preserves custom fields and falls back cleanly', () => {
  const specs = normalizeSystemSpecsInput(
    { os: 'Ubuntu 24.04', gpu: 'RTX 4090', directx: 'Vulkan 1.3' },
    DEFAULT_MIN_SPECS,
  );
  assert.equal(specs.os, 'Ubuntu 24.04');
  assert.equal(specs.gpu, 'RTX 4090');
  assert.equal(specs.directx, 'Vulkan 1.3');
  assert.equal(specs.ram, DEFAULT_MIN_SPECS.ram);
});

test('buildAdminGamePayload & normalizeServerGamePayload preserve all media, specs, flags, and pricing', () => {
  const form = createEmptyAdminGameForm();
  form.title = 'Aether Vanguard';
  form.subtitle = '4K Tactical Sci-Fi RPG';
  form.genre = 'RPG';
  form.developer = 'Horizon Labs';
  form.publisher = 'MTP Publishing';
  form.description = 'A next-generation tactical sci-fi experience built with full 4K assets.';
  form.officialStoreUrl = 'https://aether.example.com';
  form.isFree = false;
  form.isOpenSource = false;
  form.isFeatured = true;
  form.isExclusive = true;
  form.priceInput = '4200'; // ₹4200 -> $50 -> 5000 cents
  form.discountPercent = '20';
  form.sizeGb = '64.5';
  form.platforms = ['Windows', 'Linux', 'PlayStation'];
  form.tagsInput = 'Sci-Fi, Tactical, 4K';
  form.languagesInput = 'English, Japanese';
  form.coverArt = '/uploads/173432-cover.webp';
  form.heroBanner = '/uploads/173432-hero.jpg';
  form.screenshots = ['/uploads/173432-ss1.png', 'javascript:alert(1)', '/uploads/173432-ss2.webp'];
  form.trailers = [
    { title: '4K Gameplay Reveal', url: '/uploads/173432-trailer.mp4', poster: '/uploads/173432-hero.jpg', kind: 'mp4' },
    { title: 'YouTube Teaser', url: 'https://youtu.be/e_E9W2vsRbQ', kind: 'youtube' },
  ];
  form.minSpecs.cpu = 'Ryzen 5 5600X';
  form.recSpecs.gpu = 'RTX 4080 Super';

  const payload = buildAdminGamePayload(form, 'INR');
  assert.equal(payload.priceCents, 5000);
  assert.equal(payload.discountPercent, 20);
  assert.deepEqual(payload.screenshots, ['/uploads/173432-ss1.png', '/uploads/173432-ss2.webp']);

  const normalized = normalizeServerGamePayload(payload);
  assert.equal(normalized.coverArt, '/uploads/173432-cover.webp');
  assert.equal(normalized.heroBanner, '/uploads/173432-hero.jpg');
  assert.equal(normalized.isExclusive, true);
  assert.equal(normalized.isFeatured, true);
  assert.deepEqual(JSON.parse(normalized.screenshots), ['/uploads/173432-ss1.png', '/uploads/173432-ss2.webp']);
  assert.deepEqual(JSON.parse(normalized.platforms), ['Windows', 'Linux', 'PlayStation']);
  assert.equal(JSON.parse(normalized.minSpecs).cpu, 'Ryzen 5 5600X');
  assert.equal(JSON.parse(normalized.recSpecs).gpu, 'RTX 4080 Super');
  const trailers = JSON.parse(normalized.trailerUrl);
  assert.equal(trailers.length, 2);
  assert.equal(trailers[0].kind, 'mp4');
  assert.equal(trailers[0].url, '/uploads/173432-trailer.mp4');
  assert.equal(trailers[1].kind, 'youtube');
});

test('gameToAdminFormState hydrates edit form accurately from existing GameItem', () => {
  const sample: GameItem = {
    id: 42,
    slug: 'sample-game',
    title: 'Sample Game',
    subtitle: 'Action · Studio',
    description: 'Long enough game description for testing editing flow.',
    genre: 'Action',
    tags: ['Co-op', 'FPS'],
    developer: 'Studio Dev',
    publisher: 'Studio Pub',
    releaseDate: '2026-05-01',
    platforms: ['Windows', 'macOS'],
    rating: 4.8,
    reviewCount: 250,
    priceCents: 2000,
    discountPercent: 15,
    isFree: false,
    isOpenSource: false,
    isFeatured: true,
    isExclusive: false,
    isUpcoming: false,
    sizeGb: 45,
    languages: ['English', 'Hindi'],
    minSpecs: { os: 'Win 10', cpu: 'i5', ram: '8 GB', gpu: 'GTX 1060', storage: '45 GB' },
    recSpecs: { os: 'Win 11', cpu: 'i7', ram: '16 GB', gpu: 'RTX 3070', storage: '45 GB SSD' },
    coverArt: 'https://shared.akamai.steamstatic.com/header.jpg',
    heroBanner: 'https://shared.akamai.steamstatic.com/library_hero.jpg',
    screenshots: ['https://shared.akamai.steamstatic.com/ss1.jpg'],
    trailerUrl: '[{"title":"Launch","url":"https://youtu.be/e_E9W2vsRbQ","kind":"youtube"}]',
    trailers: [{ title: 'Launch', url: 'https://youtu.be/e_E9W2vsRbQ', kind: 'youtube' }],
    officialStoreUrl: 'https://store.steampowered.com/app/123',
    distributionLicense: 'Commercial',
    packageChecksum: '',
    version: '2.1.0',
    downloadCount: 1000,
  };

  const form = gameToAdminFormState(sample, 'INR');
  assert.equal(form.id, 42);
  assert.equal(form.priceInput, '1680');
  assert.equal(form.tagsInput, 'Co-op, FPS');
  assert.equal(form.languagesInput, 'English, Hindi');
  assert.equal(form.trailers.length, 1);
  assert.equal(form.minSpecs.cpu, 'i5');
  assert.equal(form.recSpecs.gpu, 'RTX 3070');
});

test('normalizeServerGamePayload omits external Steam fallback when a browser ZIP bundle is provided without store URL', () => {
  const form = createEmptyAdminGameForm();
  form.title = 'Orbit Mini ZIP';
  form.developer = 'MTP Studio';
  form.publisher = 'MTP Studio';
  form.description = 'Browser-hosted arcade game built and uploaded via ZIP bundle.';
  form.browserGameUrl = '/browser-games/orbit-mini/index.html';

  const payload = buildAdminGamePayload(form, 'INR');
  assert.equal(payload.officialStoreUrl, '');
  const normalized = normalizeServerGamePayload(payload);
  assert.equal(normalized.browserGameUrl, '/browser-games/orbit-mini/index.html');
  assert.equal(normalized.officialStoreUrl, '');

  const exeForm = createEmptyAdminGameForm();
  exeForm.title = 'Cyber Strike Win64';
  exeForm.developer = 'MTP Studio';
  exeForm.publisher = 'MTP Studio';
  exeForm.description = 'Windows desktop game packaged with executable launcher and assets.';
  exeForm.downloadPackageUrl = '/api/packages/cyber-strike-123.exe';
  exeForm.packageChecksum = 'sha256:' + 'a'.repeat(64);
  const exeNormalized = normalizeServerGamePayload(buildAdminGamePayload(exeForm, 'INR'));
  assert.equal(exeNormalized.downloadPackageUrl, '/api/packages/cyber-strike-123.exe');
  assert.equal(exeNormalized.packageChecksum, 'sha256:' + 'a'.repeat(64));
  assert.equal(exeNormalized.officialStoreUrl, '');
});

test('multi-store links round-trip across Steam, PlayStation, Xbox, Nintendo, Epic, Website, and Custom', () => {
  const form = createEmptyAdminGameForm();
  form.title = 'Starlight Odyssey';
  form.developer = 'Nova Forge';
  form.publisher = 'Nova Publishing';
  form.description = 'Multi-platform action RPG launching across PC and major consoles.';
  form.storeLinks = [
    { platform: 'steam', label: 'Steam Store', url: 'https://store.steampowered.com/app/99999/' },
    { platform: 'playstation', label: 'PlayStation Store', url: 'https://store.playstation.com/en-in/concept/12345' },
    { platform: 'xbox', label: 'Xbox Store', url: 'https://www.xbox.com/en-in/games/store/starlight/9ABCDE' },
    { platform: 'nintendo', label: 'Nintendo eShop', url: 'https://www.nintendo.com/us/store/products/starlight/' },
    { platform: 'epic', label: 'Epic Games Store', url: 'https://store.epicgames.com/p/starlight-odyssey' },
    { platform: 'website', label: 'Official Website', url: 'https://starlight-odyssey.example.com' },
    { platform: 'custom', label: 'GOG.com', url: 'https://www.gog.com/en/game/starlight_odyssey' },
    { platform: 'custom', label: 'Evil', url: 'javascript:alert(1)' },
  ];

  const payload = buildAdminGamePayload(form, 'INR');
  assert.equal(payload.officialStoreUrl, 'https://store.steampowered.com/app/99999/');
  assert.equal(payload.storeLinks.length, 7);

  const normalized = normalizeServerGamePayload(payload);
  const parsed = JSON.parse(normalized.storeLinks);
  assert.equal(parsed.length, 7);
  assert.equal(normalized.officialStoreUrl, 'https://store.steampowered.com/app/99999/');
  assert.ok(parsed.some((c: { platform: string }) => c.platform === 'playstation'));
  assert.ok(parsed.some((c: { platform: string }) => c.platform === 'xbox'));
  assert.ok(parsed.some((c: { platform: string }) => c.platform === 'nintendo'));

  const hydrated = gameToAdminFormState(
    {
      id: 77,
      slug: 'starlight-odyssey',
      title: form.title,
      subtitle: 'Action RPG',
      description: form.description,
      genre: 'RPG',
      tags: ['RPG'],
      developer: form.developer,
      publisher: form.publisher,
      releaseDate: '2026-10-01',
      platforms: ['Windows', 'PlayStation', 'Xbox', 'Nintendo Switch'],
      rating: 4.9,
      reviewCount: 10,
      priceCents: 3999,
      discountPercent: 0,
      isFree: false,
      isOpenSource: false,
      isFeatured: false,
      isExclusive: false,
      isUpcoming: false,
      sizeGb: 40,
      languages: ['English'],
      minSpecs: DEFAULT_MIN_SPECS,
      recSpecs: DEFAULT_MIN_SPECS,
      coverArt: '/cover.jpg',
      heroBanner: '/hero.jpg',
      screenshots: [],
      trailerUrl: '',
      officialStoreUrl: normalized.officialStoreUrl,
      storeLinks: parsed,
      distributionLicense: 'Commercial',
      packageChecksum: '',
      version: '1.0.0',
      downloadCount: 0,
    },
    'INR',
  );
  assert.equal(hydrated.storeLinks.length, 7);
  assert.equal(hydrated.storeLinks.find((c) => c.platform === 'nintendo')?.url, 'https://www.nintendo.com/us/store/products/starlight/');
});

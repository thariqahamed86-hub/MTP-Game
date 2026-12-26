import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfficialStoreSearchPresets,
  detectStoreEcosystemFromUrl,
  normalizeStoreConnections,
  pickPrimaryStoreUrl,
  resolveDisplayStoreConnections,
  resolveMtpDirectPrice,
} from './storeConnections';

test('detectStoreEcosystemFromUrl recognizes Steam, Epic, PlayStation, Xbox, Nintendo, and Websites', () => {
  assert.equal(detectStoreEcosystemFromUrl('https://store.steampowered.com/app/271590/'), 'steam');
  assert.equal(detectStoreEcosystemFromUrl('https://store.epicgames.com/p/fortnite'), 'epic');
  assert.equal(detectStoreEcosystemFromUrl('https://store.playstation.com/concept/10001130'), 'playstation');
  assert.equal(detectStoreEcosystemFromUrl('https://www.xbox.com/en-US/games/store/forza-horizon-5'), 'xbox');
  assert.equal(detectStoreEcosystemFromUrl('https://www.nintendo.com/us/store/products/hollow-knight-switch/'), 'nintendo');
  assert.equal(detectStoreEcosystemFromUrl('https://www.cyberpunk.net/'), 'website');
  assert.equal(detectStoreEcosystemFromUrl('https://www.gog.com/en/game/cyberpunk_2077'), 'custom');
});

test('normalizeStoreConnections deduplicates, assigns labels, and strips unsafe URLs', () => {
  const cleaned = normalizeStoreConnections([
    { platform: 'steam', label: '', url: 'https://store.steampowered.com/app/1091500/' },
    { platform: 'epic', label: 'Epic Store', url: 'https://store.epicgames.com/p/cyberpunk-2077' },
    { platform: 'playstation', label: '', url: 'javascript:alert(1)' },
    { platform: 'custom', label: 'GOG DRM-Free', url: 'https://www.gog.com/en/game/cyberpunk_2077' },
    { platform: 'steam', label: 'Duplicate Steam', url: 'https://store.steampowered.com/app/999/' },
  ]);

  assert.equal(cleaned.length, 3);
  assert.equal(cleaned[0].label, 'Steam Store');
  assert.equal(cleaned[1].label, 'Epic Store');
  assert.equal(cleaned[2].platform, 'custom');
  assert.equal(cleaned[2].label, 'GOG DRM-Free');
});

test('pickPrimaryStoreUrl resolves primary URL from connected storefronts when explicit field is blank', () => {
  const primary = pickPrimaryStoreUrl(
    [
      { platform: 'xbox', label: 'Xbox Store', url: 'https://www.xbox.com/games/store/halo-infinite' },
      { platform: 'epic', label: 'Epic Games Store', url: 'https://store.epicgames.com/p/halo' },
    ],
    'https://',
  );
  assert.equal(primary, 'https://store.epicgames.com/p/halo');
});

test('resolveDisplayStoreConnections merges explicit storeLinks with officialStoreUrl cleanly', () => {
  const links = resolveDisplayStoreConnections({
    title: 'Grand Theft Auto V',
    officialStoreUrl: 'https://www.rockstargames.com/gta-v',
    platforms: ['Windows', 'PlayStation', 'Xbox'],
    storeLinks: [
      { platform: 'steam', label: 'Steam Store', url: 'https://store.steampowered.com/app/271590/' },
      { platform: 'epic', label: 'Epic Games Store', url: 'https://store.epicgames.com/p/grand-theft-auto-v' },
    ],
  });

  assert.equal(links.length, 3);
  assert.equal(links[0].platform, 'website');
  assert.equal(links[1].platform, 'steam');
  assert.equal(links[2].platform, 'epic');

  const presets = buildOfficialStoreSearchPresets('Elden Ring', 'FromSoftware');
  assert.ok(presets.steam.includes('Elden%20Ring'));
  assert.ok(presets.nintendo.includes('Elden%20Ring'));
});

test('normalizeStoreConnections preserves per-store price overrides even when fixed slot URL is blank', () => {
  const cleaned = normalizeStoreConnections([
    { platform: 'steam', label: '', url: '', customPriceCents: 1999, customDiscountPercent: 50 },
    { platform: 'playstation', label: 'PlayStation Store', url: 'https://store.playstation.com/concept/10001130', customPriceCents: 0, customDiscountPercent: 80 },
    { platform: 'xbox', label: 'Xbox Store', url: '', customPriceCents: 3999, customDiscountPercent: 120 },
    { platform: 'nintendo', label: 'Nintendo eShop', url: '', customPriceCents: -100 },
    { platform: 'custom', label: 'GOG', url: '', customPriceCents: 999 },
    { platform: 'epic', label: 'Epic Games Store', url: 'javascript:alert(1)', customPriceCents: 1499 },
  ]);

  assert.equal(cleaned.length, 4);
  assert.deepEqual(cleaned[0], {
    platform: 'steam',
    label: 'Steam Store',
    url: '',
    customPriceCents: 1999,
    customDiscountPercent: 50,
  });
  assert.equal(cleaned[1].customPriceCents, 0);
  assert.equal(cleaned[1].customDiscountPercent, 80);
  assert.equal(cleaned[2].customPriceCents, 3999);
  assert.equal(cleaned[2].customDiscountPercent, 95);
  assert.equal(cleaned[3].platform, 'epic');
  assert.equal(cleaned[3].url, '');
  assert.equal(cleaned[3].customPriceCents, 1499);
});

test('resolveDisplayStoreConnections upgrades blank fixed slot URL with officialStoreUrl while keeping price override', () => {
  const links = resolveDisplayStoreConnections({
    title: 'Grand Theft Auto V',
    officialStoreUrl: 'https://www.rockstargames.com/gta-v',
    platforms: ['Windows'],
    storeLinks: [
      { platform: 'website', label: 'Official Website', url: '', customPriceCents: 2499, customDiscountPercent: 25 },
    ],
  });

  assert.equal(links.length, 1);
  assert.equal(links[0].platform, 'website');
  assert.equal(links[0].url, 'https://www.rockstargames.com/gta-v');
  assert.equal(links[0].customPriceCents, 2499);
  assert.equal(links[0].customDiscountPercent, 25);
});

test('normalizeStoreConnections preserves mtp_browser and mtp_exe overrides and hides them from external store lists', () => {
  const cleaned = normalizeStoreConnections([
    { platform: 'mtp_browser', label: '', url: '', customPriceCents: 1000, customDiscountPercent: 20 },
    { platform: 'mtp_exe', label: '', url: '', customPriceCents: 2500, customDiscountPercent: 40 },
    { platform: 'steam', label: 'Steam Store', url: 'https://store.steampowered.com/app/271590/' },
  ]);

  assert.equal(cleaned.length, 3);
  assert.equal(cleaned[0].platform, 'mtp_browser');
  assert.equal(cleaned[0].label, 'MTP Browser Game (.zip)');
  assert.equal(cleaned[0].customPriceCents, 1000);
  assert.equal(cleaned[1].platform, 'mtp_exe');
  assert.equal(cleaned[1].label, 'MTP Windows Build (.exe / .zip)');
  assert.equal(cleaned[1].customPriceCents, 2500);

  const externalOnly = resolveDisplayStoreConnections({
    title: 'Sample Game',
    officialStoreUrl: '',
    platforms: ['Windows'],
    storeLinks: cleaned,
  });
  assert.deepEqual(
    externalOnly.map((c) => c.platform),
    ['steam'],
  );

  const browserPrice = resolveMtpDirectPrice(
    { storeLinks: cleaned, priceCents: 5000, discountPercent: 0, isFree: false },
    'mtp_browser',
    'USD',
  );
  assert.equal(browserPrice.hasOverride, true);
  assert.equal(browserPrice.discountPercent, 20);
  assert.equal(browserPrice.initialFormatted, '$10.00');
  assert.equal(browserPrice.finalFormatted, '$8.00');

  const exePrice = resolveMtpDirectPrice(
    { storeLinks: cleaned, priceCents: 5000, discountPercent: 0, isFree: false },
    'mtp_exe',
    'USD',
  );
  assert.equal(exePrice.hasOverride, true);
  assert.equal(exePrice.discountPercent, 40);
  assert.equal(exePrice.finalFormatted, '$15.00');

  const fallbackPrice = resolveMtpDirectPrice(
    { storeLinks: [], priceCents: 3000, discountPercent: 10, isFree: false },
    'mtp_exe',
    'USD',
  );
  assert.equal(fallbackPrice.hasOverride, false);
  assert.equal(fallbackPrice.finalFormatted, '$27.00');

  const freeOverride = resolveMtpDirectPrice(
    {
      storeLinks: [{ platform: 'mtp_browser', label: 'MTP Browser Game (.zip)', url: '', customPriceCents: 0 }],
      priceCents: 3000,
      discountPercent: 0,
      isFree: false,
    },
    'mtp_browser',
    'USD',
  );
  assert.equal(freeOverride.hasOverride, true);
  assert.equal(freeOverride.isFree, true);
  assert.equal(freeOverride.finalFormatted, 'Free');
});



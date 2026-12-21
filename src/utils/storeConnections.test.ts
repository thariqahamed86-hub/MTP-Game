import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfficialStoreSearchPresets,
  detectStoreEcosystemFromUrl,
  normalizeStoreConnections,
  pickPrimaryStoreUrl,
  resolveDisplayStoreConnections,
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

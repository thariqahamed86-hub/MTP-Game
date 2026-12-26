import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfficialStoreRows,
  extractSteamAppIdFromUrl,
  formatLiveSteamPrice,
  pickBestNintendoMatch,
  pickBestPlayStationMatch,
  pickBestSteamSearchMatch,
  pickBestXboxPrice,
  pickXboxCandidateIds,
  sanitizeCurrencyParam,
  sanitizeStoreSearchQuery,
} from './officialStorePricing.ts';

test('sanitizeStoreSearchQuery strips colons and normalizes curly apostrophes', () => {
  assert.equal(sanitizeStoreSearchQuery('Elden Ring: Shadow of the Erdtree'), 'Elden Ring Shadow of the Erdtree');
  assert.equal(sanitizeStoreSearchQuery('No Man’s Sky'), "No Man's Sky");
});

test('extractSteamAppIdFromUrl extracts app IDs from official Steam URLs only', () => {
  assert.equal(extractSteamAppIdFromUrl('https://store.steampowered.com/app/3240220/Grand_Theft_Auto_V_Enhanced/'), '3240220');
  assert.equal(extractSteamAppIdFromUrl('https://store.steampowered.com/app/271590/'), '271590');
  assert.equal(extractSteamAppIdFromUrl('https://store.playstation.com/app/12345'), null);
  assert.equal(extractSteamAppIdFromUrl('javascript:alert(1)'), null);
  assert.equal(extractSteamAppIdFromUrl(''), null);
});

test('pickBestSteamSearchMatch matches base game over unrelated items and soundtracks', () => {
  const match = pickBestSteamSearchMatch(
    [
      { id: 99999, name: 'Grand Theft Auto V Soundtrack', type: 'app' },
      { id: 3240220, name: 'Grand Theft Auto V Enhanced', type: 'app' },
      { id: 1546990, name: 'Grand Theft Auto: Vice City – The Definitive Edition', type: 'app' },
    ],
    'Grand Theft Auto V',
  );
  assert.deepEqual(match, { appId: '3240220', name: 'Grand Theft Auto V Enhanced' });
  assert.equal(pickBestSteamSearchMatch([{ id: 111, name: 'Totally Different Game', type: 'app' }], 'Elden Ring'), null);
});

test('formatLiveSteamPrice formats discounted paid and free-to-play Steam entries', () => {
  const paid = formatLiveSteamPrice('3240220', 'Grand Theft Auto V Enhanced', false, {
    currency: 'INR',
    initial: 249900,
    final: 124900,
    discount_percent: 50,
    initial_formatted: '₹ 2,499',
    final_formatted: '₹ 1,249',
  });
  assert.equal(paid?.discountPercent, 50);
  assert.equal(paid?.initialFormatted, '₹ 2,499');
  assert.equal(paid?.finalFormatted, '₹ 1,249');
  assert.equal(paid?.url, 'https://store.steampowered.com/app/3240220/');

  const free = formatLiveSteamPrice('730', 'Counter-Strike 2', true, null, 'INR');
  assert.equal(free?.isFree, true);
  assert.equal(free?.finalFormatted, 'Free to Play');
});

test('pickBestPlayStationMatch prefers PS5/PS4 over legacy PS3, rejects GTA VI, and extracts reward discounts', () => {
  const result = pickBestPlayStationMatch(
    [
      {
        id: 'EP1004-PPSA01547_00-GTAVIULTIMATE001',
        name: 'Grand Theft Auto VI Ultimate Edition',
        game_contentType: 'Full Game',
        default_sku: { price: 7499, display_price: 'Rs 7,499' },
      },
      {
        id: 'EP1004-NPEB01283_00-GTAVDIGITALDOWNL',
        name: 'Grand Theft Auto V',
        game_contentType: 'Full Game',
        default_sku: { price: 1999, display_price: 'Rs 1,999' },
      },
      {
        id: 'EP1004-PPSA01721_00-GTAVCROSSGENBUND',
        name: 'Grand Theft Auto V (PS4™ & PS5™)',
        game_contentType: 'Bundle',
        default_sku: {
          price: 3329,
          display_price: 'Rs 3,329',
          rewards: [{ discount: 50, price: 1664, display_price: 'Rs 1,664' }],
        },
      },
      {
        id: 'EP1004-PPSA01721_00-SHARKCARD0000001',
        name: 'Grand Theft Auto V Megalodon Shark Card',
        game_contentType: 'Add-On',
        default_sku: { price: 5000, display_price: 'Rs 5,000' },
      },
    ],
    'Grand Theft Auto V',
    'en-in',
    'INR',
    'en-IN',
  );
  assert.ok(result);
  assert.equal(result.id, 'EP1004-PPSA01721_00-GTAVCROSSGENBUND');
  assert.equal(result.url, 'https://store.playstation.com/en-in/product/EP1004-PPSA01721_00-GTAVCROSSGENBUND');
  assert.equal(result.discountPercent, 50);
  assert.equal(result.initialFormatted, 'Rs 3,329');
  assert.equal(result.finalFormatted, 'Rs 1,664');
  assert.equal(result.sourceLabel, 'Live PlayStation price');

  const hollowKnight = pickBestPlayStationMatch(
    [
      {
        id: 'EP1805-PPSA12544_00-HKSILKSONGPS5000',
        name: 'Hollow Knight: Silksong',
        game_contentType: 'Full Game',
        default_sku: { price: 1664, display_price: 'Rs 1,664' },
      },
      {
        id: 'EP1805-PPSA34971_00-0755643093148556',
        name: 'Hollow Knight Voidheart Edition',
        game_contentType: 'PSN Game',
        default_sku: { price: 1206, display_price: 'Rs 1,206' },
      },
    ],
    'Hollow Knight',
    'en-in',
    'INR',
    'en-IN',
  );
  assert.ok(hollowKnight);
  assert.equal(hollowKnight.id, 'EP1805-PPSA34971_00-0755643093148556');
  assert.equal(hollowKnight.finalFormatted, 'Rs 1,206');
});

test('pickXboxCandidateIds and pickBestXboxPrice prefer console edition and compute MSRP discount', () => {
  const ids = pickXboxCandidateIds(
    [
      { ProductId: '9NXMBTB02ZSF', Title: 'Grand Theft Auto V Enhanced (PC)', Type: 'Game' },
      { ProductId: '9P8RQH67TTT1', Title: 'Grand Theft Auto V (Xbox One & Xbox Series X|S)', Type: 'Game' },
      { ProductId: '9N1234567890', Title: 'Grand Theft Auto V Shark Card Bundle', Type: 'Game' },
    ],
    'Grand Theft Auto V',
  );
  assert.equal(ids[0], '9P8RQH67TTT1');

  const price = pickBestXboxPrice(
    [
      {
        ProductId: '9NXMBTB02ZSF',
        LocalizedProperties: [{ ProductTitle: 'Grand Theft Auto V Enhanced (PC)' }],
        DisplaySkuAvailabilities: [
          {
            Availabilities: [
              {
                Actions: ['Purchase'],
                OrderManagementData: { Price: { CurrencyCode: 'INR', MSRP: 2499, ListPrice: 1249 } },
              },
            ],
          },
        ],
      },
      {
        ProductId: '9P8RQH67TTT1',
        LocalizedProperties: [{ ProductTitle: 'Grand Theft Auto V (Xbox One & Xbox Series X|S)' }],
        DisplaySkuAvailabilities: [
          {
            Availabilities: [
              {
                Actions: ['Purchase'],
                OrderManagementData: { Price: { CurrencyCode: 'INR', MSRP: 3329, ListPrice: 1664.5 } },
              },
            ],
          },
        ],
      },
    ],
    'Grand Theft Auto V',
    'IN',
    'INR',
    'en-IN',
  );
  assert.ok(price);
  assert.equal(price.id, '9P8RQH67TTT1');
  assert.equal(price.discountPercent, 50);
  assert.equal(price.initialFormatted, '₹3,329');
  assert.equal(price.finalFormatted, '₹1,665');
  assert.equal(price.url, 'https://www.xbox.com/en-in/games/store/product/9P8RQH67TTT1');
  assert.equal(price.sourceLabel, 'Live Xbox Store price');
});

test('pickBestNintendoMatch handles regular and discounted US eShop entries', () => {
  const regular = pickBestNintendoMatch(
    [
      {
        objectID: '7001000001',
        title: "No Man's Sky",
        url: '/us/store/products/no-mans-sky-switch/',
        price: { regPrice: 59.99, finalPrice: 59.99, salePrice: null, discounted: false, percentOff: null },
      },
    ],
    "No Man's Sky",
  );
  assert.ok(regular);
  assert.equal(regular.url, 'https://www.nintendo.com/us/store/products/no-mans-sky-switch/');
  assert.equal(regular.finalFormatted, '$59.99');
  assert.equal(regular.discountPercent, 0);
  assert.equal(regular.sourceLabel, 'Live Nintendo eShop (US)');

  const sale = pickBestNintendoMatch(
    [
      {
        objectID: '7001000002',
        title: 'Hollow Knight',
        url: '/us/store/products/hollow-knight-switch/',
        price: { regPrice: 14.99, finalPrice: 7.49, salePrice: 7.49, discounted: true, percentOff: 50 },
      },
    ],
    'Hollow Knight',
  );
  assert.ok(sale);
  assert.equal(sale.discountPercent, 50);
  assert.equal(sale.initialFormatted, '$14.99');
  assert.equal(sale.finalFormatted, '$7.49');
});

test('buildOfficialStoreRows includes Steam, PlayStation, Xbox, Nintendo, and Official Website live prices', () => {
  const liveSteam = formatLiveSteamPrice('3240220', 'Grand Theft Auto V Enhanced', false, {
    currency: 'INR',
    initial: 249900,
    final: 124900,
    discount_percent: 50,
    initial_formatted: '₹ 2,499',
    final_formatted: '₹ 1,249',
  });
  const livePs = pickBestPlayStationMatch(
    [
      {
        id: 'EP1004-PPSA01721_00-GTAVCROSSGENBUND',
        name: 'Grand Theft Auto V (PS4™ & PS5™)',
        game_contentType: 'Full Game',
        default_sku: { price: 3329, display_price: 'Rs 3,329' },
      },
    ],
    'Grand Theft Auto V',
    'en-in',
    'INR',
    'en-IN',
  );
  const liveXbox = pickBestXboxPrice(
    [
      {
        ProductId: '9P8RQH67TTT1',
        LocalizedProperties: [{ ProductTitle: 'Grand Theft Auto V (Xbox One & Xbox Series X|S)' }],
        DisplaySkuAvailabilities: [
          {
            Availabilities: [
              {
                Actions: ['Purchase'],
                OrderManagementData: { Price: { CurrencyCode: 'INR', MSRP: 3329, ListPrice: 1664.5 } },
              },
            ],
          },
        ],
      },
    ],
    'Grand Theft Auto V',
    'IN',
    'INR',
    'en-IN',
  );

  const rowsWithLive = buildOfficialStoreRows(
    {
      title: 'Grand Theft Auto V',
      developer: 'Rockstar North',
      officialStoreUrl: 'https://www.rockstargames.com/gta-v',
      platforms: ['Windows', 'PlayStation', 'Xbox', 'Nintendo Switch'],
      storeLinks: [],
      isFree: false,
    },
    liveSteam,
    { playstation: livePs, xbox: liveXbox, nintendo: null },
  );
  assert.deepEqual(
    rowsWithLive.map((r) => r.platform),
    ['steam', 'playstation', 'xbox', 'nintendo', 'website'],
  );
  assert.equal(rowsWithLive[0].price.kind, 'live');
  assert.equal(rowsWithLive[0].price.finalFormatted, '₹ 1,249');
  assert.equal(rowsWithLive[1].price.kind, 'live');
  assert.equal(rowsWithLive[1].price.finalFormatted, 'Rs 3,329');
  assert.equal(rowsWithLive[1].isDirectUrl, true);
  assert.equal(rowsWithLive[2].price.kind, 'live');
  assert.equal(rowsWithLive[2].price.finalFormatted, '₹1,665');
  assert.equal(rowsWithLive[2].isDirectUrl, true);
  assert.equal(rowsWithLive[3].price.kind, 'check');
  assert.equal(rowsWithLive[3].isDirectUrl, false);
  assert.equal(rowsWithLive[4].price.kind, 'live');
  assert.equal(rowsWithLive[4].price.finalFormatted, '₹ 1,249');
  assert.equal(rowsWithLive[4].price.sourceLabel, 'Official site · ref. Steam');
});

test('sanitizeCurrencyParam allows only supported currencies', () => {
  assert.equal(sanitizeCurrencyParam('usd'), 'USD');
  assert.equal(sanitizeCurrencyParam('JPY'), 'JPY');
  assert.equal(sanitizeCurrencyParam('invalid'), 'INR');
});

test('buildOfficialStoreRows applies per-store Admin price overrides while keeping live store URLs', () => {
  const liveSteam = formatLiveSteamPrice('3240220', 'Grand Theft Auto V Enhanced', false, {
    currency: 'USD',
    initial: 2999,
    final: 1499,
    discount_percent: 50,
    initial_formatted: '$29.99',
    final_formatted: '$14.99',
  });
  const livePs = pickBestPlayStationMatch(
    [
      {
        id: 'EP1004-PPSA01721_00-GTAVCROSSGENBUND',
        name: 'Grand Theft Auto V (PS4™ & PS5™)',
        game_contentType: 'Full Game',
        default_sku: { price: 39.99, display_price: '$39.99' },
      },
    ],
    'Grand Theft Auto V',
    'en-us',
    'USD',
    'en-US',
  );

  const rows = buildOfficialStoreRows(
    {
      title: 'Grand Theft Auto V',
      developer: 'Rockstar North',
      officialStoreUrl: 'https://www.rockstargames.com/gta-v',
      platforms: ['Windows', 'PlayStation', 'Xbox'],
      storeLinks: [
        { platform: 'steam', label: 'Steam Store', url: '', customPriceCents: 2000, customDiscountPercent: 25 },
        { platform: 'playstation', label: 'PlayStation Store', url: '', customPriceCents: 0, customDiscountPercent: 50 },
      ],
      isFree: false,
    },
    liveSteam,
    { playstation: livePs, xbox: null, nintendo: null },
    'USD',
  );

  const steamRow = rows.find((r) => r.platform === 'steam');
  const psRow = rows.find((r) => r.platform === 'playstation');
  const websiteRow = rows.find((r) => r.platform === 'website');

  assert.ok(steamRow);
  assert.equal(steamRow.url, 'https://store.steampowered.com/app/3240220/');
  assert.equal(steamRow.price.kind, 'live');
  assert.equal(steamRow.price.sourceLabel, 'Admin price');
  assert.equal(steamRow.price.discountPercent, 25);
  assert.equal(steamRow.price.initialFormatted, '$20.00');
  assert.equal(steamRow.price.finalFormatted, '$15.00');

  assert.ok(psRow);
  assert.equal(psRow.url, 'https://store.playstation.com/en-us/product/EP1004-PPSA01721_00-GTAVCROSSGENBUND');
  assert.equal(psRow.price.kind, 'free');
  assert.equal(psRow.price.sourceLabel, 'Admin price');
  assert.equal(psRow.price.discountPercent, 0);
  assert.equal(psRow.price.finalFormatted, 'Free');

  assert.ok(websiteRow);
  assert.equal(websiteRow.price.sourceLabel, 'Official site · ref. Steam');
  assert.equal(websiteRow.price.finalFormatted, '$14.99');
});


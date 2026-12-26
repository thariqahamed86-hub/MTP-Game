import type { CurrencyCode } from './catalogueLogic';
import {
  DEFAULT_CURRENCY,
  formatGamePrice,
  formatOriginalGamePrice,
  validateSafeUrl,
} from './catalogueLogic';
import {
  buildOfficialStoreSearchPresets,
  resolveDisplayStoreConnections,
} from './storeConnections';
import type { GameItem, StoreConnection, StoreEcosystemKey } from '../types/mtp';

export const CURRENCY_TO_STEAM_CC: Record<CurrencyCode, { cc: string; region: string }> = {
  INR: { cc: 'in', region: 'India' },
  USD: { cc: 'us', region: 'United States' },
  EUR: { cc: 'de', region: 'Europe' },
  GBP: { cc: 'gb', region: 'United Kingdom' },
  JPY: { cc: 'jp', region: 'Japan' },
};

export interface StoreRegionConfig {
  cc: string;
  region: string;
  psCountry: string;
  psLang: string;
  psLocale: string;
  xboxMarket: string;
  xboxLang: string;
  intlLocale: string;
}

export const CURRENCY_TO_STORE_REGION: Record<CurrencyCode, StoreRegionConfig> = {
  INR: {
    cc: 'in',
    region: 'India',
    psCountry: 'IN',
    psLang: 'en',
    psLocale: 'en-in',
    xboxMarket: 'IN',
    xboxLang: 'en-IN',
    intlLocale: 'en-IN',
  },
  USD: {
    cc: 'us',
    region: 'United States',
    psCountry: 'US',
    psLang: 'en',
    psLocale: 'en-us',
    xboxMarket: 'US',
    xboxLang: 'en-US',
    intlLocale: 'en-US',
  },
  EUR: {
    cc: 'de',
    region: 'Europe',
    psCountry: 'DE',
    psLang: 'en',
    psLocale: 'en-de',
    xboxMarket: 'DE',
    xboxLang: 'en-US',
    intlLocale: 'de-DE',
  },
  GBP: {
    cc: 'gb',
    region: 'United Kingdom',
    psCountry: 'GB',
    psLang: 'en',
    psLocale: 'en-gb',
    xboxMarket: 'GB',
    xboxLang: 'en-GB',
    intlLocale: 'en-GB',
  },
  JPY: {
    cc: 'jp',
    region: 'Japan',
    psCountry: 'JP',
    psLang: 'ja',
    psLocale: 'ja-jp',
    xboxMarket: 'JP',
    xboxLang: 'ja-JP',
    intlLocale: 'ja-JP',
  },
};

export interface LiveStorePriceInfo {
  store: 'steam' | 'playstation' | 'xbox' | 'nintendo';
  id: string;
  name: string;
  url: string;
  isFree: boolean;
  currency: string;
  initialAmount: number;
  finalAmount: number;
  discountPercent: number;
  initialFormatted: string | null;
  finalFormatted: string;
  sourceLabel: string;
}

export interface LiveSteamPriceInfo {
  appId: string;
  name: string;
  url: string;
  isFree: boolean;
  currency: string;
  initialCents: number;
  finalCents: number;
  discountPercent: number;
  initialFormatted: string | null;
  finalFormatted: string;
  source: 'steam-live';
}

export interface OfficialStoreRow {
  platform: StoreEcosystemKey;
  label: string;
  url: string;
  isDirectUrl: boolean;
  price: {
    kind: 'live' | 'free' | 'check';
    initialFormatted: string | null;
    finalFormatted: string;
    discountPercent: number;
    sourceLabel: string;
  };
}

export interface OfficialPricesResponse {
  gameId: number;
  currency: CurrencyCode;
  regionCode: string;
  regionName: string;
  fetchedAt: string;
  steam: LiveSteamPriceInfo | null;
  playstation?: LiveStorePriceInfo | null;
  xbox?: LiveStorePriceInfo | null;
  nintendo?: LiveStorePriceInfo | null;
  stores: OfficialStoreRow[];
}

export function formatCurrencyAmount(
  amount: number,
  currencyCode: string,
  locale = 'en-IN',
): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const zeroDecimal = currencyCode === 'INR' || currencyCode === 'JPY';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: zeroDecimal ? 0 : 2,
      maximumFractionDigits: zeroDecimal ? 0 : 2,
    }).format(safe);
  } catch {
    return `${currencyCode} ${zeroDecimal ? Math.round(safe) : safe.toFixed(2)}`;
  }
}

export function sanitizeStoreSearchQuery(raw: string): string {
  return String(raw || '')
    .replace(/[’‘]/g, "'")
    .replace(/[®™:–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSteamAppIdFromUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!validateSafeUrl(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('steampowered.com') && !host.includes('steamcommunity.com')) {
      return null;
    }
    const match = parsed.pathname.match(/^\/app\/(\d{1,12})(?:\/|$)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function normalizeGameTitleForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[®™:’'–—-]+/g, ' ')
    .replace(
      /\b(edition|enhanced|remastered|definitive|ultimate|goty|game of the year|ps4|ps5|playstation|xbox one|xbox series x s|xbox series|xbox|nintendo switch|switch|pc)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTitleMatch(candRawName: string, targetTitle: string): number {
  const cleanTargetRaw = targetTitle.trim().toLowerCase();
  const cleanTargetNorm = normalizeGameTitleForMatch(targetTitle);
  const candRaw = candRawName.trim().toLowerCase();
  const candNorm = normalizeGameTitleForMatch(candRawName);
  if (!cleanTargetNorm || !candNorm) return -999;

  const startsWithWholeWords = (full: string, prefix: string) =>
    full === prefix || full.startsWith(`${prefix} `);

  const targetWords = cleanTargetNorm.split(' ').filter(Boolean);
  const candWords = new Set(candNorm.split(' ').filter(Boolean));
  const extraWordCount = Math.max(0, candWords.size - targetWords.length);
  let score = 0;

  if (candRaw === cleanTargetRaw) {
    score = 1000;
  } else if (candNorm === cleanTargetNorm) {
    score = 920;
  } else if (startsWithWholeWords(candNorm, cleanTargetNorm)) {
    // Reward closer length matches; penalize extra words (e.g. "Hollow Knight: Silksong" vs "Hollow Knight")
    score = 740 - Math.min(260, extraWordCount * 95 + (candNorm.length - cleanTargetNorm.length));
  } else if (startsWithWholeWords(cleanTargetNorm, candNorm) && candNorm.length >= 4) {
    score = 500 - Math.min(220, cleanTargetNorm.length - candNorm.length);
  } else {
    const overlap = targetWords.filter((w) => candWords.has(w)).length;
    if (overlap === 0 || overlap < Math.ceil(targetWords.length * 0.7)) return -999;
    score = 300 + overlap * 40 - Math.abs(candWords.size - targetWords.length) * 30;
  }

  // Strongly penalize sequel/spin-off words or wrong Roman numerals when not in target title
  const targetTokens = new Set(targetWords);
  if (
    !targetTokens.has('vi') && candWords.has('vi')
  ) {
    return -999;
  }

  if (
    !/\b(soundtrack|ost|artbook|demo|playtest|server|shark card|bundle|upgrade|season pass|deluxe|premium|ultimate)\b/.test(
      cleanTargetRaw,
    ) &&
    /\b(soundtrack|ost|artbook|demo|playtest|dedicated server|shark card|upgrade|season pass|deluxe|premium bundle|nightreign|ultimate)\b/.test(
      candRaw,
    )
  ) {
    score -= 360;
  }

  // Penalize standalone Online-only versions when searching for the main game
  if (!/\bonline\b/.test(cleanTargetRaw) && /\bonline\b/.test(candRaw) && !candNorm.includes(cleanTargetNorm)) {
    score -= 300;
  }

  // Slight bonus for benign base-game subtitles like Voidheart Edition / Cross-Gen Bundle when target is base game
  if (
    extraWordCount > 0 &&
    /\b(voidheart|cross-gen|standard)\b/.test(candRaw)
  ) {
    score += 120;
  }

  return score;
}

export interface SteamSearchCandidate {
  id?: number | string;
  name?: string;
  type?: string;
}

export function pickBestSteamSearchMatch(
  items: SteamSearchCandidate[],
  targetTitle: string,
): { appId: string; name: string } | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  let best: { appId: string; name: string; score: number } | null = null;

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if (item.type && item.type !== 'app') continue;
    const rawId = String(item.id ?? '').trim();
    const name = String(item.name ?? '').trim();
    if (!/^\d{1,12}$/.test(rawId) || !name) continue;
    const score = scoreTitleMatch(name, targetTitle);
    if (score >= 300 && (!best || score > best.score)) {
      best = { appId: rawId, name, score };
    }
  }

  return best ? { appId: best.appId, name: best.name } : null;
}

export interface SteamPriceOverviewInput {
  currency?: string;
  initial?: number;
  final?: number;
  discount_percent?: number;
  initial_formatted?: string;
  final_formatted?: string;
}

export function formatLiveSteamPrice(
  appId: string,
  name: string,
  isFree: boolean,
  priceOverview: SteamPriceOverviewInput | undefined | null,
  fallbackCurrency = 'INR',
): LiveSteamPriceInfo | null {
  if (!/^\d{1,12}$/.test(appId)) return null;
  const url = `https://store.steampowered.com/app/${appId}/`;
  if (isFree) {
    return {
      appId,
      name,
      url,
      isFree: true,
      currency: priceOverview?.currency || fallbackCurrency,
      initialCents: 0,
      finalCents: 0,
      discountPercent: 0,
      initialFormatted: null,
      finalFormatted: 'Free to Play',
      source: 'steam-live',
    };
  }
  if (!priceOverview || typeof priceOverview.final !== 'number' || priceOverview.final < 0) {
    return null;
  }
  const discountPercent = Math.max(0, Math.min(100, Math.round(priceOverview.discount_percent ?? 0)));
  const initialCents =
    typeof priceOverview.initial === 'number' && priceOverview.initial >= 0
      ? priceOverview.initial
      : priceOverview.final;
  const finalCents = priceOverview.final;
  const cleanFinal = String(priceOverview.final_formatted || '').trim();
  if (!cleanFinal) return null;
  const cleanInitial =
    discountPercent > 0 &&
    typeof priceOverview.initial_formatted === 'string' &&
    priceOverview.initial_formatted.trim()
      ? priceOverview.initial_formatted.trim()
      : null;

  return {
    appId,
    name,
    url,
    isFree: finalCents === 0,
    currency: String(priceOverview.currency || fallbackCurrency),
    initialCents,
    finalCents,
    discountPercent,
    initialFormatted: cleanInitial,
    finalFormatted: finalCents === 0 ? 'Free' : cleanFinal,
    source: 'steam-live',
  };
}

// ==================== PLAYSTATION LIVE MATCHING ====================
export interface PlayStationChihiroItem {
  id?: string;
  name?: string;
  game_contentType?: string;
  default_sku?: {
    display_price?: string;
    price?: number;
    rewards?: Array<{
      discount?: number;
      display_price?: string;
      price?: number;
    }>;
  };
}

export function pickBestPlayStationMatch(
  items: PlayStationChihiroItem[],
  targetTitle: string,
  psLocale: string,
  currencyCode: string,
  intlLocale: string,
): LiveStorePriceInfo | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const seen = new Set<string>();
  let best: { item: PlayStationChihiroItem; score: number } | null = null;

  for (const item of items) {
    if (!item?.id || !item?.name || seen.has(item.id)) continue;
    seen.add(item.id);
    if (!/^[A-Z0-9_-]{8,64}$/i.test(item.id)) continue;

    const sku = item.default_sku;
    if (!sku || typeof sku.price !== 'number' || sku.price < 0) continue;

    let score = scoreTitleMatch(item.name, targetTitle);
    if (score < 300) continue;

    // Strongly prefer PS5 (PPSA) and PS4 (CUSA) over legacy PS3/PS2/PSP/Vita IDs
    const upperId = item.id.toUpperCase();
    if (upperId.includes('-PPSA')) score += 260;
    else if (upperId.includes('-CUSA')) score += 220;
    else if (upperId.includes('-NPEB') || upperId.includes('-NPUB') || upperId.includes('-NPED') || upperId.includes('-ULES') || upperId.includes('-PCSB')) {
      score -= 320;
    }

    const contentType = String(item.game_contentType || '').toLowerCase();
    if (contentType === 'full game' || contentType === 'game' || contentType === 'psn game') score += 40;
    if (contentType === 'level' || contentType === 'add-on' || contentType === 'dlc') score -= 250;

    if (!best || score > best.score) {
      best = { item, score };
    }
  }

  if (!best) return null;
  const item = best.item;
  const sku = item.default_sku!;
  const basePrice = Number(sku.price || 0);
  const reward = (sku.rewards || []).find(
    (r) => typeof r?.price === 'number' && r.price >= 0 && r.price < basePrice && (r.discount || 0) > 0,
  );
  const finalPrice = reward ? Number(reward.price) : basePrice;
  const discountPercent = reward ? Math.max(0, Math.min(100, Math.round(reward.discount || 0))) : 0;
  const isFree = finalPrice === 0;
  const cleanDisplay = (raw: string | undefined, fallbackAmt: number) => {
    const cleaned = String(raw || '').replace(/\u00a0/g, ' ').trim();
    if (cleaned && cleaned.toLowerCase() !== 'free') return cleaned;
    return formatCurrencyAmount(fallbackAmt, currencyCode, intlLocale);
  };

  return {
    store: 'playstation',
    id: item.id!,
    name: item.name!,
    url: `https://store.playstation.com/${psLocale}/product/${item.id!}`,
    isFree,
    currency: currencyCode,
    initialAmount: basePrice,
    finalAmount: finalPrice,
    discountPercent,
    initialFormatted: discountPercent > 0 ? cleanDisplay(sku.display_price, basePrice) : null,
    finalFormatted: isFree ? 'Free' : cleanDisplay(reward?.display_price || sku.display_price, finalPrice),
    sourceLabel: 'Live PlayStation price',
  };
}

// ==================== XBOX LIVE MATCHING ====================
export interface XboxAutosuggestProduct {
  ProductId?: string;
  Title?: string;
  Type?: string;
}

export function pickXboxCandidateIds(
  products: XboxAutosuggestProduct[],
  targetTitle: string,
  limit = 6,
): string[] {
  if (!Array.isArray(products)) return [];
  const scored: Array<{ id: string; score: number }> = [];
  const seen = new Set<string>();
  const targetWantsPc = /\b(pc|windows)\b/i.test(targetTitle);

  for (const p of products) {
    const id = String(p?.ProductId || '').trim();
    const title = String(p?.Title || '').trim();
    if (!id || !title || seen.has(id) || !/^[A-Z0-9]{10,16}$/i.test(id)) continue;
    if (p.Type && p.Type !== 'Game') continue;
    let score = scoreTitleMatch(title, targetTitle);
    if (score < 300) continue;

    if (!targetWantsPc && /\(pc\)/i.test(title)) score -= 180;
    if (/xbox series|xbox one/i.test(title)) score += 90;
    seen.add(id);
    scored.push({ id, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.id);
}

export interface XboxCatalogProduct {
  ProductId?: string;
  LocalizedProperties?: Array<{ ProductTitle?: string }>;
  DisplaySkuAvailabilities?: Array<{
    Availabilities?: Array<{
      Actions?: string[];
      OrderManagementData?: {
        Price?: {
          CurrencyCode?: string;
          MSRP?: number;
          ListPrice?: number;
        };
      };
    }>;
  }>;
}

export function pickBestXboxPrice(
  products: XboxCatalogProduct[],
  targetTitle: string,
  xboxMarket: string,
  fallbackCurrency: string,
  intlLocale: string,
): LiveStorePriceInfo | null {
  if (!Array.isArray(products) || products.length === 0) return null;
  let best: {
    id: string;
    title: string;
    currency: string;
    msrp: number;
    list: number;
    score: number;
  } | null = null;

  for (const prod of products) {
    const id = String(prod?.ProductId || '').trim();
    const title = String(prod?.LocalizedProperties?.[0]?.ProductTitle || '').trim();
    if (!id || !title) continue;

    let priceInfo: { currency: string; msrp: number; list: number } | null = null;
    for (const sku of prod.DisplaySkuAvailabilities || []) {
      for (const av of sku.Availabilities || []) {
        const actions = av.Actions || [];
        const pr = av.OrderManagementData?.Price;
        if (pr && actions.includes('Purchase') && typeof pr.ListPrice === 'number' && pr.ListPrice >= 0) {
          priceInfo = {
            currency: String(pr.CurrencyCode || fallbackCurrency),
            msrp: Number(typeof pr.MSRP === 'number' ? pr.MSRP : pr.ListPrice),
            list: Number(pr.ListPrice),
          };
          break;
        }
      }
      if (priceInfo) break;
    }
    if (!priceInfo) continue;

    let score = scoreTitleMatch(title, targetTitle);
    if (score < 300) continue;
    if (!/\(pc\)/i.test(targetTitle) && /\(pc\)/i.test(title)) score -= 180;
    if (/xbox series|xbox one/i.test(title)) score += 90;

    if (!best || score > best.score) {
      best = { id, title, ...priceInfo, score };
    }
  }

  if (!best) return null;
  const discountPercent =
    best.msrp > 0 && best.list < best.msrp
      ? Math.max(0, Math.min(100, Math.round(((best.msrp - best.list) / best.msrp) * 100)))
      : 0;
  const isFree = best.list === 0;
  return {
    store: 'xbox',
    id: best.id,
    name: best.title,
    url: `https://www.xbox.com/${xboxMarket.toLowerCase() === 'in' ? 'en-in' : 'en-us'}/games/store/product/${best.id}`,
    isFree,
    currency: best.currency,
    initialAmount: best.msrp,
    finalAmount: best.list,
    discountPercent,
    initialFormatted:
      discountPercent > 0 ? formatCurrencyAmount(best.msrp, best.currency, intlLocale) : null,
    finalFormatted: isFree ? 'Free' : formatCurrencyAmount(best.list, best.currency, intlLocale),
    sourceLabel: 'Live Xbox Store price',
  };
}

// ==================== NINTENDO LIVE MATCHING ====================
export interface NintendoAlgoliaHit {
  objectID?: string;
  title?: string;
  url?: string;
  price?: {
    finalPrice?: number | null;
    regPrice?: number | null;
    salePrice?: number | null;
    discounted?: boolean;
    percentOff?: number | null;
  };
}

export function pickBestNintendoMatch(
  hits: NintendoAlgoliaHit[],
  targetTitle: string,
): LiveStorePriceInfo | null {
  if (!Array.isArray(hits) || hits.length === 0) return null;
  let best: { hit: NintendoAlgoliaHit; score: number } | null = null;

  for (const hit of hits) {
    if (!hit?.title || !hit?.price) continue;
    const reg = typeof hit.price.regPrice === 'number' ? hit.price.regPrice : null;
    const fin =
      typeof hit.price.finalPrice === 'number'
        ? hit.price.finalPrice
        : typeof hit.price.salePrice === 'number'
          ? hit.price.salePrice
          : reg;
    if (fin === null || fin < 0) continue;

    const score = scoreTitleMatch(hit.title, targetTitle);
    if (score < 300) continue;
    if (!best || score > best.score) {
      best = { hit, score };
    }
  }

  if (!best) return null;
  const hit = best.hit;
  const reg = typeof hit.price?.regPrice === 'number' ? hit.price.regPrice : 0;
  const fin =
    typeof hit.price?.finalPrice === 'number'
      ? hit.price.finalPrice
      : typeof hit.price?.salePrice === 'number'
        ? hit.price.salePrice
        : reg;
  const discountPercent =
    hit.price?.discounted && reg > 0 && fin < reg
      ? Math.max(0, Math.min(100, Math.round(hit.price.percentOff ?? ((reg - fin) / reg) * 100)))
      : 0;
  const rawUrl = String(hit.url || '').trim();
  const fullUrl = rawUrl.startsWith('/') ? `https://www.nintendo.com${rawUrl}` : rawUrl;
  const safeUrl = validateSafeUrl(fullUrl)
    ? fullUrl
    : `https://www.nintendo.com/us/search/#q=${encodeURIComponent(targetTitle)}`;

  return {
    store: 'nintendo',
    id: String(hit.objectID || hit.title),
    name: hit.title!,
    url: safeUrl,
    isFree: fin === 0,
    currency: 'USD',
    initialAmount: reg,
    finalAmount: fin,
    discountPercent,
    initialFormatted: discountPercent > 0 ? formatCurrencyAmount(reg, 'USD', 'en-US') : null,
    finalFormatted: fin === 0 ? 'Free' : formatCurrencyAmount(fin, 'USD', 'en-US'),
    sourceLabel: 'Live Nintendo eShop (US)',
  };
}

function getPlatformSupportFlags(platforms: string[]) {
  const lower = platforms.map((p) => p.toLowerCase());
  return {
    pc: lower.some((p) => p.includes('windows') || p.includes('linux') || p.includes('mac') || p.includes('pc') || p.includes('steam')),
    playstation: lower.some((p) => p.includes('playstation') || p.includes('ps4') || p.includes('ps5')),
    xbox: lower.some((p) => p.includes('xbox')),
    nintendo: lower.some((p) => p.includes('nintendo') || p.includes('switch')),
  };
}

const STORE_SORT_ORDER: Record<StoreEcosystemKey, number> = {
  mtp_browser: 0,
  mtp_exe: 0.5,
  steam: 1,
  playstation: 2,
  xbox: 3,
  nintendo: 4,
  epic: 5,
  website: 6,
  custom: 7,
};

export interface LiveMultiStorePrices {
  steam?: LiveSteamPriceInfo | null;
  playstation?: LiveStorePriceInfo | null;
  xbox?: LiveStorePriceInfo | null;
  nintendo?: LiveStorePriceInfo | null;
}

export function buildOfficialStoreRows(
  game: Pick<GameItem, 'title' | 'developer' | 'officialStoreUrl' | 'platforms' | 'storeLinks' | 'isFree'>,
  liveSteam: LiveSteamPriceInfo | null,
  extraLive: Omit<LiveMultiStorePrices, 'steam'> = {},
  currency: CurrencyCode = DEFAULT_CURRENCY,
): OfficialStoreRow[] {
  const existing = resolveDisplayStoreConnections(game);
  const presets = buildOfficialStoreSearchPresets(game.title, game.developer);
  const support = getPlatformSupportFlags(game.platforms || []);

  const rows: Array<StoreConnection & { isDirectUrl: boolean }> = existing.map((conn) => ({
    ...conn,
    isDirectUrl: validateSafeUrl(conn.url),
  }));

  const upsertRow = (
    platform: StoreEcosystemKey,
    label: string,
    url: string,
    isDirectUrl: boolean,
  ) => {
    const idx = rows.findIndex((r) => r.platform === platform);
    if (idx >= 0) {
      const prev = rows[idx];
      const shouldReplaceUrl = !prev.isDirectUrl && validateSafeUrl(url);
      if (isDirectUrl || shouldReplaceUrl) {
        rows[idx] = {
          ...prev,
          platform,
          label,
          url: shouldReplaceUrl || isDirectUrl ? url : prev.url,
          isDirectUrl: isDirectUrl || prev.isDirectUrl,
        };
      }
    } else {
      rows.push({ platform, label, url, isDirectUrl });
    }
  };

  if (liveSteam && validateSafeUrl(liveSteam.url)) {
    upsertRow('steam', 'Steam Store', liveSteam.url, true);
  } else if (support.pc && !rows.some((r) => r.platform === 'steam')) {
    upsertRow('steam', 'Steam Store', presets.steam, false);
  }

  if (extraLive.playstation && validateSafeUrl(extraLive.playstation.url)) {
    upsertRow('playstation', 'PlayStation Store', extraLive.playstation.url, true);
  } else if (support.playstation && !rows.some((r) => r.platform === 'playstation')) {
    upsertRow('playstation', 'PlayStation Store', presets.playstation, false);
  }

  if (extraLive.xbox && validateSafeUrl(extraLive.xbox.url)) {
    upsertRow('xbox', 'Xbox Store', extraLive.xbox.url, true);
  } else if (support.xbox && !rows.some((r) => r.platform === 'xbox')) {
    upsertRow('xbox', 'Xbox Store', presets.xbox, false);
  }

  if (extraLive.nintendo && validateSafeUrl(extraLive.nintendo.url)) {
    upsertRow('nintendo', 'Nintendo eShop', extraLive.nintendo.url, true);
  } else if (support.nintendo && !rows.some((r) => r.platform === 'nintendo')) {
    upsertRow('nintendo', 'Nintendo eShop', presets.nintendo, false);
  }

  // Ensure any price-only fixed slot still gets a usable store search link
  const usableRows = rows
    .filter((row) => row.platform !== 'mtp_browser' && row.platform !== 'mtp_exe')
    .map((row) => {
      if (validateSafeUrl(row.url)) return row;
      const presetKey =
        row.platform !== 'custom' && row.platform !== 'mtp_browser' && row.platform !== 'mtp_exe'
          ? row.platform
          : 'website';
      return {
        ...row,
        url: presets[presetKey] || presets.website,
        isDirectUrl: false,
      };
    });

  usableRows.sort((a, b) => (STORE_SORT_ORDER[a.platform] ?? 9) - (STORE_SORT_ORDER[b.platform] ?? 9));

  return usableRows.map((row) => {
    if (typeof row.customPriceCents === 'number' && Number.isFinite(row.customPriceCents) && row.customPriceCents >= 0) {
      const isFreeOverride = row.customPriceCents === 0;
      const discountPct = isFreeOverride
        ? 0
        : Math.max(0, Math.min(95, Math.floor(row.customDiscountPercent || 0)));
      return {
        platform: row.platform,
        label: row.label,
        url: row.url,
        isDirectUrl: row.isDirectUrl,
        price: {
          kind: isFreeOverride ? 'free' : 'live',
          initialFormatted: formatOriginalGamePrice(
            row.customPriceCents,
            discountPct,
            isFreeOverride,
            currency,
          ),
          finalFormatted: formatGamePrice(
            row.customPriceCents,
            discountPct,
            isFreeOverride,
            currency,
          ),
          discountPercent: discountPct,
          sourceLabel: 'Admin price',
        },
      };
    }

    if (row.platform === 'steam' && liveSteam) {
      return {
        platform: row.platform,
        label: row.label,
        url: row.url,
        isDirectUrl: row.isDirectUrl,
        price: {
          kind: liveSteam.isFree ? 'free' : 'live',
          initialFormatted: liveSteam.initialFormatted,
          finalFormatted: liveSteam.finalFormatted,
          discountPercent: liveSteam.discountPercent,
          sourceLabel: 'Live Steam price',
        },
      };
    }

    const storeLive =
      row.platform === 'playstation'
        ? extraLive.playstation
        : row.platform === 'xbox'
          ? extraLive.xbox
          : row.platform === 'nintendo'
            ? extraLive.nintendo
            : null;

    if (storeLive) {
      return {
        platform: row.platform,
        label: row.label,
        url: row.url,
        isDirectUrl: row.isDirectUrl,
        price: {
          kind: storeLive.isFree ? 'free' : 'live',
          initialFormatted: storeLive.initialFormatted,
          finalFormatted: storeLive.finalFormatted,
          discountPercent: storeLive.discountPercent,
          sourceLabel: storeLive.sourceLabel,
        },
      };
    }

    // For official publisher website, show the game's best live official price if we have one (usually Steam PC)
    if (row.platform === 'website' && liveSteam) {
      return {
        platform: row.platform,
        label: row.label,
        url: row.url,
        isDirectUrl: row.isDirectUrl,
        price: {
          kind: liveSteam.isFree ? 'free' : 'live',
          initialFormatted: liveSteam.initialFormatted,
          finalFormatted: liveSteam.finalFormatted,
          discountPercent: liveSteam.discountPercent,
          sourceLabel: 'Official site · ref. Steam',
        },
      };
    }

    if (game.isFree) {
      return {
        platform: row.platform,
        label: row.label,
        url: row.url,
        isDirectUrl: row.isDirectUrl,
        price: {
          kind: 'free',
          initialFormatted: null,
          finalFormatted: 'Free',
          discountPercent: 0,
          sourceLabel: row.isDirectUrl ? 'Official store page' : 'Official store search',
        },
      };
    }

    return {
      platform: row.platform,
      label: row.label,
      url: row.url,
      isDirectUrl: row.isDirectUrl,
      price: {
        kind: 'check',
        initialFormatted: null,
        finalFormatted: 'View price',
        discountPercent: 0,
        sourceLabel: row.isDirectUrl ? 'Official store page' : 'Official store search',
      },
    };
  });
}

export function sanitizeCurrencyParam(raw: unknown): CurrencyCode {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (upper === 'INR' || upper === 'USD' || upper === 'EUR' || upper === 'GBP' || upper === 'JPY') {
    return upper;
  }
  return 'INR';
}

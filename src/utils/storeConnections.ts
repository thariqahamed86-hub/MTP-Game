import {
  DEFAULT_CURRENCY,
  formatGamePrice,
  formatOriginalGamePrice,
  validateSafeUrl,
  type CurrencyCode,
} from './catalogueLogic';
import type {
  ExternalStoreSlotKey,
  GameItem,
  MtpDirectSlotKey,
  StoreConnection,
  StoreEcosystemKey,
} from '../types/mtp';

export interface StoreEcosystemMeta {
  key: StoreEcosystemKey;
  label: string;
  shortLabel: string;
  placeholder: string;
}

export const OFFICIAL_STORE_SLOTS: StoreEcosystemMeta[] = [
  {
    key: 'website',
    label: 'Official Website',
    shortLabel: 'Website',
    placeholder: 'https://www.official-game-site.com/',
  },
  {
    key: 'steam',
    label: 'Steam Store',
    shortLabel: 'Steam',
    placeholder: 'https://store.steampowered.com/app/...',
  },
  {
    key: 'epic',
    label: 'Epic Games Store',
    shortLabel: 'Epic Games',
    placeholder: 'https://store.epicgames.com/p/...',
  },
  {
    key: 'playstation',
    label: 'PlayStation Store',
    shortLabel: 'PlayStation',
    placeholder: 'https://store.playstation.com/concept/...',
  },
  {
    key: 'xbox',
    label: 'Xbox Store',
    shortLabel: 'Xbox',
    placeholder: 'https://www.xbox.com/games/store/...',
  },
  {
    key: 'nintendo',
    label: 'Nintendo eShop',
    shortLabel: 'Nintendo',
    placeholder: 'https://www.nintendo.com/store/products/...',
  },
];

const ECOSYSTEM_DEFAULT_LABELS: Record<StoreEcosystemKey, string> = {
  website: 'Official Website',
  steam: 'Steam Store',
  epic: 'Epic Games Store',
  playstation: 'PlayStation Store',
  xbox: 'Xbox Store',
  nintendo: 'Nintendo eShop',
  mtp_browser: 'MTP Browser Game (.zip)',
  mtp_exe: 'MTP Windows Build (.exe / .zip)',
  custom: 'Official Store',
};

export function isMtpDirectSlot(platform: StoreEcosystemKey): platform is MtpDirectSlotKey {
  return platform === 'mtp_browser' || platform === 'mtp_exe';
}

export function detectStoreEcosystemFromUrl(url: string): StoreEcosystemKey {
  if (!validateSafeUrl(url)) return 'custom';
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    if (host.includes('steampowered.com') || host.includes('steamcommunity.com')) {
      return 'steam';
    }
    if (host.includes('epicgames.com')) {
      return 'epic';
    }
    if (host.includes('playstation.com')) {
      return 'playstation';
    }
    if (host.includes('xbox.com') || host.includes('microsoft.com')) {
      return 'xbox';
    }
    if (host.includes('nintendo.')) {
      return 'nintendo';
    }
    if (
      host.includes('gog.com') ||
      host.includes('itch.io') ||
      host.includes('github.com') ||
      host.includes('play.google.com') ||
      host.includes('apps.apple.com')
    ) {
      return 'custom';
    }
    return 'website';
  } catch {
    return 'custom';
  }
}

export function inferStoreLabelFromUrl(url: string, platform: StoreEcosystemKey): string {
  if (platform !== 'custom') {
    return ECOSYSTEM_DEFAULT_LABELS[platform];
  }
  try {
    const host = new URL(url.trim()).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('gog.com')) return 'GOG.com';
    if (host.includes('itch.io')) return 'itch.io';
    if (host.includes('github.com')) return 'GitHub';
    if (host.includes('play.google.com')) return 'Google Play';
    if (host.includes('apps.apple.com')) return 'App Store';
    if (host.includes('ea.com')) return 'EA App';
    if (host.includes('ubisoft.com')) return 'Ubisoft Connect';
    if (host.includes('battle.net')) return 'Battle.net';
    return host || 'Official Link';
  } catch {
    return 'Official Link';
  }
}

export function normalizeStoreConnections(raw: unknown): StoreConnection[] {
  if (!Array.isArray(raw)) return [];
  const validKeys = new Set<StoreEcosystemKey>([
    'website',
    'steam',
    'epic',
    'playstation',
    'xbox',
    'nintendo',
    'mtp_browser',
    'mtp_exe',
    'custom',
  ]);
  const out: StoreConnection[] = [];
  const seenUrls = new Set<string>();
  const seenFixedSlots = new Set<StoreEcosystemKey>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<StoreConnection>;
    const rawUrl = typeof candidate.url === 'string' ? candidate.url.trim() : '';
    const hasValidUrl = rawUrl.length > 0 && validateSafeUrl(rawUrl);

    const rawCustomPrice = candidate.customPriceCents;
    const customPriceCents =
      typeof rawCustomPrice === 'number' && Number.isFinite(rawCustomPrice) && rawCustomPrice >= 0
        ? Math.round(rawCustomPrice)
        : undefined;
    const hasPriceOverride = customPriceCents !== undefined;

    const rawCustomDiscount = candidate.customDiscountPercent;
    const customDiscountPercent =
      hasPriceOverride &&
      typeof rawCustomDiscount === 'number' &&
      Number.isFinite(rawCustomDiscount)
        ? Math.max(0, Math.min(95, Math.floor(rawCustomDiscount)))
        : undefined;

    const detected = hasValidUrl ? detectStoreEcosystemFromUrl(rawUrl) : 'custom';
    const platform: StoreEcosystemKey =
      candidate.platform && validKeys.has(candidate.platform) ? candidate.platform : detected;

    // Require a valid URL unless this is a fixed official slot carrying an admin price override
    if (!hasValidUrl && !(hasPriceOverride && platform !== 'custom')) continue;

    if (hasValidUrl) {
      const urlKey = rawUrl.toLowerCase();
      if (seenUrls.has(urlKey)) continue;
      seenUrls.add(urlKey);
    }
    if (platform !== 'custom') {
      if (seenFixedSlots.has(platform)) continue;
      seenFixedSlots.add(platform);
    }

    const rawLabel = typeof candidate.label === 'string' ? candidate.label.trim() : '';
    const label = (
      rawLabel ||
      (hasValidUrl ? inferStoreLabelFromUrl(rawUrl, platform) : ECOSYSTEM_DEFAULT_LABELS[platform])
    ).slice(0, 64);

    const normalizedEntry: StoreConnection = {
      platform,
      label,
      url: hasValidUrl ? rawUrl : '',
    };
    if (hasPriceOverride) {
      normalizedEntry.customPriceCents = customPriceCents;
      if (customDiscountPercent !== undefined && customDiscountPercent > 0) {
        normalizedEntry.customDiscountPercent = customDiscountPercent;
      }
    }

    out.push(normalizedEntry);
    if (out.length >= 16) break;
  }

  return out;
}

export function pickPrimaryStoreUrl(
  connections: StoreConnection[],
  explicitPrimaryUrl?: string,
): string {
  const cleanExplicit = (explicitPrimaryUrl || '').trim();
  if (validateSafeUrl(cleanExplicit)) {
    return cleanExplicit;
  }
  const priority: StoreEcosystemKey[] = [
    'steam',
    'epic',
    'playstation',
    'xbox',
    'nintendo',
    'website',
    'custom',
  ];
  for (const key of priority) {
    const match = connections.find((c) => c.platform === key && validateSafeUrl(c.url));
    if (match) return match.url;
  }
  return 'https://store.steampowered.com';
}

export function buildOfficialStoreSearchPresets(
  title: string,
  developer?: string,
): Record<ExternalStoreSlotKey, string> {
  const cleanTitle = (title || 'MTP Game').trim();
  const q = encodeURIComponent(cleanTitle);
  const webQuery = encodeURIComponent(`${cleanTitle} ${developer || ''} official site`.trim());
  return {
    website: `https://www.google.com/search?q=${webQuery}`,
    steam: `https://store.steampowered.com/search/?term=${q}`,
    epic: `https://store.epicgames.com/browse?q=${q}`,
    playstation: `https://store.playstation.com/search/${q}`,
    xbox: `https://www.xbox.com/Search/Results?q=${q}`,
    nintendo: `https://www.nintendo.com/us/search/#q=${q}`,
  };
}

/**
 * Combines explicitly persisted storeLinks with the game's primary officialStoreUrl
 * so both new multi-store entries and existing seeded catalogue entries render rich,
 * deduplicated connected storefront links.
 */
export function resolveDisplayStoreConnections(
  game: Pick<GameItem, 'title' | 'officialStoreUrl' | 'platforms' | 'storeLinks'>,
): StoreConnection[] {
  const normalized = normalizeStoreConnections(game.storeLinks ?? []).filter(
    (item) => !isMtpDirectSlot(item.platform),
  );
  const result = [...normalized];
  const hasUrl = (url: string) =>
    result.some((item) => item.url && item.url.toLowerCase() === url.toLowerCase());
  const hasPlatform = (platform: StoreEcosystemKey) =>
    result.some((item) => item.platform === platform);

  if (validateSafeUrl(game.officialStoreUrl) && !hasUrl(game.officialStoreUrl)) {
    const detected = detectStoreEcosystemFromUrl(game.officialStoreUrl);
    const existingIdx = detected !== 'custom' ? result.findIndex((item) => item.platform === detected) : -1;
    if (existingIdx >= 0 && !result[existingIdx].url) {
      result[existingIdx] = {
        ...result[existingIdx],
        url: game.officialStoreUrl.trim(),
      };
    } else if (!hasPlatform(detected) || detected === 'custom') {
      result.unshift({
        platform: detected,
        label: inferStoreLabelFromUrl(game.officialStoreUrl, detected),
        url: game.officialStoreUrl.trim(),
      });
    }
  }

  return result;
}

export interface MtpDirectPriceDisplay {
  hasOverride: boolean;
  isFree: boolean;
  priceCents: number;
  discountPercent: number;
  initialFormatted: string | null;
  finalFormatted: string;
  sourceLabel: string;
}

export function resolveMtpDirectPrice(
  game: Pick<GameItem, 'storeLinks' | 'priceCents' | 'discountPercent' | 'isFree'>,
  slot: MtpDirectSlotKey,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): MtpDirectPriceDisplay {
  const override = (game.storeLinks ?? []).find(
    (item) =>
      item.platform === slot &&
      typeof item.customPriceCents === 'number' &&
      Number.isFinite(item.customPriceCents) &&
      item.customPriceCents >= 0,
  );
  if (override && typeof override.customPriceCents === 'number') {
    const cents = Math.round(override.customPriceCents);
    const isFree = cents === 0;
    const discountPercent = isFree
      ? 0
      : Math.max(0, Math.min(95, Math.floor(override.customDiscountPercent || 0)));
    return {
      hasOverride: true,
      isFree,
      priceCents: cents,
      discountPercent,
      initialFormatted: formatOriginalGamePrice(cents, discountPercent, isFree, currency),
      finalFormatted: formatGamePrice(cents, discountPercent, isFree, currency),
      sourceLabel:
        slot === 'mtp_browser'
          ? 'MTP price · HTML5 / .zip'
          : 'MTP price · Windows .exe / .zip',
    };
  }

  const baseCents = Math.max(0, Math.round(game.priceCents || 0));
  const isFree = Boolean(game.isFree) || baseCents === 0;
  const discountPercent = isFree
    ? 0
    : Math.max(0, Math.min(95, Math.floor(game.discountPercent || 0)));
  return {
    hasOverride: false,
    isFree,
    priceCents: baseCents,
    discountPercent,
    initialFormatted: formatOriginalGamePrice(baseCents, discountPercent, isFree, currency),
    finalFormatted: formatGamePrice(baseCents, discountPercent, isFree, currency),
    sourceLabel:
      slot === 'mtp_browser'
        ? 'MTP direct · Instant browser play'
        : 'MTP direct · Verified desktop installer',
  };
}

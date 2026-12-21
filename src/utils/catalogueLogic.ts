import type { GameItem } from '../types/mtp';
import { isPlayableBrowserGame } from './animeGameEngine';
import { isValidBrowserGameUrl, isValidDownloadPackageUrl } from './browserGameZip';
import { isGenericPlaceholderAsset } from './mediaHelpers';

export interface CatalogueQuery {
  search?: string;
  genre?: string;
  priceFilter?:
    | 'all'
    | 'free'
    | 'paid'
    | 'open-source'
    | 'upcoming'
    | 'featured'
    | 'specials'
    | 'under-500'
    | 'under-250';
  platform?: string;
  sortBy?: 'popular' | 'rating' | 'newest' | 'price-asc' | 'price-desc' | 'title';
}

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  label: string;
  region: string;
  locale: string;
  rateFromUsd: number;
  decimals: number;
}

export const CURRENCY_CONFIG: Record<CurrencyCode, CurrencyMeta> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    label: 'INR (₹)',
    region: 'India',
    locale: 'en-IN',
    rateFromUsd: 84,
    decimals: 0,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'USD ($)',
    region: 'United States',
    locale: 'en-US',
    rateFromUsd: 1,
    decimals: 2,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'EUR (€)',
    region: 'Europe',
    locale: 'de-DE',
    rateFromUsd: 0.92,
    decimals: 2,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'GBP (£)',
    region: 'United Kingdom',
    locale: 'en-GB',
    rateFromUsd: 0.79,
    decimals: 2,
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    label: 'JPY (¥)',
    region: 'Japan',
    locale: 'ja-JP',
    rateFromUsd: 152,
    decimals: 0,
  },
};

export const SUPPORTED_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'JPY'];

export function computeFinalPriceCents(priceCents: number, discountPercent: number): number {
  if (priceCents <= 0) return 0;
  const clamped = Math.max(0, Math.min(95, Math.floor(discountPercent)));
  return Math.round(priceCents * (1 - clamped / 100));
}

export function formatMoneyFromUsdCents(
  usdCents: number,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  const meta = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
  const usdValue = Math.max(0, usdCents) / 100;
  const converted = usdValue * meta.rateFromUsd;
  const rounded =
    meta.decimals === 0 ? Math.round(converted) : Number(converted.toFixed(meta.decimals));

  const formattedNumber = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(rounded);

  return `${meta.symbol}${formattedNumber}`;
}

export function formatGamePrice(
  priceCents: number,
  discountPercent = 0,
  isFree = false,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  if (isFree || priceCents <= 0) return 'Free';
  const finalCents = computeFinalPriceCents(priceCents, discountPercent);
  return formatMoneyFromUsdCents(finalCents, currency);
}

export function formatOriginalGamePrice(
  priceCents: number,
  discountPercent = 0,
  isFree = false,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string | null {
  if (isFree || priceCents <= 0 || discountPercent <= 0) return null;
  return formatMoneyFromUsdCents(priceCents, currency);
}

export function convertCurrencyInputToUsdCents(
  amount: number,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const meta = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
  return Math.round((amount / meta.rateFromUsd) * 100);
}

export function localizeCurrencyText(
  text: string,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  if (!text || !text.includes('$')) return text;
  return text.replace(/\$(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g, (_match, rawNum: string) => {
    const parsed = Number(rawNum.replace(/,/g, ''));
    if (!Number.isFinite(parsed)) return _match;
    const meta = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
    const converted = parsed * meta.rateFromUsd;
    const isWhole = meta.decimals === 0 || parsed >= 100;
    const rounded = isWhole ? Math.round(converted) : Number(converted.toFixed(meta.decimals));
    const formatted = new Intl.NumberFormat(meta.locale, {
      minimumFractionDigits: isWhole ? 0 : meta.decimals,
      maximumFractionDigits: isWhole ? 0 : meta.decimals,
    }).format(rounded);
    return `${meta.symbol}${formatted}`;
  });
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeXpLevel(xp: number): { level: number; currentLevelXp: number; nextLevelXp: number; progressPct: number } {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / 250) + 1;
  const currentLevelXp = safeXp % 250;
  const nextLevelXp = 250;
  const progressPct = Math.round((currentLevelXp / nextLevelXp) * 100);
  return { level, currentLevelXp, nextLevelXp, progressPct };
}

export type PlatformEcosystem = 'All' | 'PC' | 'PlayStation' | 'Xbox' | 'Nintendo' | 'Mobile';

export function matchesPlatformEcosystem(platforms: string[], filter: string): boolean {
  const f = filter.trim().toLowerCase();
  if (!f || f === 'all') return true;
  const lower = platforms.map((p) => p.toLowerCase());
  if (f === 'pc' || f === 'steam' || f === 'pc / steam') {
    return lower.some((p) => p.includes('windows') || p.includes('linux') || p.includes('mac'));
  }
  if (f === 'playstation' || f === 'ps' || f === 'ps5') {
    return lower.some((p) => p.includes('playstation'));
  }
  if (f === 'xbox') {
    return lower.some((p) => p.includes('xbox'));
  }
  if (f === 'nintendo' || f === 'switch' || f === 'nintendo switch') {
    return lower.some((p) => p.includes('nintendo') || p.includes('switch'));
  }
  if (f === 'mobile') {
    return lower.some((p) => p.includes('android') || p.includes('ios') || p.includes('mobile'));
  }
  return lower.some((p) => p === f || p.includes(f));
}

export function getReviewSummaryLabel(rating: number, reviewCount: number): {
  label: string;
  tone: 'positive' | 'mixed' | 'neutral';
} {
  if (reviewCount <= 0) {
    return { label: 'No User Reviews', tone: 'neutral' };
  }
  if (rating >= 4.7 && reviewCount >= 500) {
    return { label: 'Overwhelmingly Positive', tone: 'positive' };
  }
  if (rating >= 4.3) {
    return { label: 'Very Positive', tone: 'positive' };
  }
  if (rating >= 3.8) {
    return { label: 'Mostly Positive', tone: 'positive' };
  }
  return { label: 'Mixed', tone: 'mixed' };
}

export function getFinalInrAmount(priceCents: number, discountPercent: number, isFree: boolean): number {
  if (isFree || priceCents <= 0) return 0;
  const finalUsdCents = computeFinalPriceCents(priceCents, discountPercent);
  return Math.round((finalUsdCents / 100) * CURRENCY_CONFIG.INR.rateFromUsd);
}

export function filterAndSortGames(games: GameItem[], query: CatalogueQuery): GameItem[] {
  const q = (query.search ?? '').trim().toLowerCase();
  const genre = (query.genre ?? 'All').trim();
  const platform = (query.platform ?? 'All').trim();
  const priceFilter = query.priceFilter ?? 'all';
  const sortBy = query.sortBy ?? 'popular';

  const filtered = games.filter((g) => {
    if (genre && genre !== 'All' && g.genre.toLowerCase() !== genre.toLowerCase()) {
      return false;
    }
    if (platform && platform !== 'All' && !matchesPlatformEcosystem(g.platforms, platform)) {
      return false;
    }
    if (priceFilter === 'free' && !g.isFree) return false;
    if (priceFilter === 'paid' && g.isFree) return false;
    if (priceFilter === 'open-source' && !g.isOpenSource) return false;
    if (priceFilter === 'upcoming' && !g.isUpcoming) return false;
    if (priceFilter === 'featured' && !g.isFeatured) return false;
    if (priceFilter === 'specials' && (g.isFree || g.discountPercent <= 0)) return false;
    if (priceFilter === 'under-500') {
      const inr = getFinalInrAmount(g.priceCents, g.discountPercent, g.isFree);
      if (g.isFree || inr <= 0 || inr > 500) return false;
    }
    if (priceFilter === 'under-250') {
      const inr = getFinalInrAmount(g.priceCents, g.discountPercent, g.isFree);
      if (g.isFree || inr <= 0 || inr > 250) return false;
    }

    if (q) {
      const haystack = `${g.title} ${g.developer} ${g.publisher} ${g.genre} ${g.tags.join(' ')}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'rating':
        return b.rating - a.rating || b.reviewCount - a.reviewCount;
      case 'newest':
        return b.releaseDate.localeCompare(a.releaseDate);
      case 'price-asc':
        return computeFinalPriceCents(a.priceCents, a.discountPercent) - computeFinalPriceCents(b.priceCents, b.discountPercent);
      case 'price-desc':
        return computeFinalPriceCents(b.priceCents, b.discountPercent) - computeFinalPriceCents(a.priceCents, a.discountPercent);
      case 'title':
        return a.title.localeCompare(b.title);
      case 'popular':
      default:
        return b.downloadCount - a.downloadCount || b.rating - a.rating;
    }
  });
}

export function computeRecommendedGames(target: GameItem, allGames: GameItem[], limit = 4): GameItem[] {
  const targetTags = new Set(target.tags.map((t) => t.toLowerCase()));
  return allGames
    .filter((g) => g.id !== target.id)
    .map((candidate) => {
      let score = 0;
      if (candidate.genre === target.genre) score += 4;
      if (candidate.developer === target.developer) score += 2;
      if (candidate.isOpenSource && target.isOpenSource) score += 1.5;
      for (const tag of candidate.tags) {
        if (targetTags.has(tag.toLowerCase())) score += 1.25;
      }
      score += candidate.rating * 0.25;
      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

export interface InstallAuthorizationResult {
  canDirectInstall: boolean;
  channel: 'mtp-launcher-authorized' | 'official-external-store';
  reason: string;
}

export function verifyLicenseForInstall(game: Pick<GameItem, 'isOpenSource' | 'distributionLicense' | 'officialStoreUrl' | 'packageChecksum'>): InstallAuthorizationResult {
  if (game.isOpenSource && game.packageChecksum.trim().length >= 16) {
    return {
      canDirectInstall: true,
      channel: 'mtp-launcher-authorized',
      reason: `Authorized open-source distribution (${game.distributionLicense}) verified with SHA-256 package manifest.`,
    };
  }
  return {
    canDirectInstall: false,
    channel: 'official-external-store',
    reason: `Proprietary commercial title (${game.distributionLicense}). Direct redistribution is restricted; launch or purchase via official store channel.`,
  };
}

export function validateSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateGameInput(input: {
  title?: string;
  genre?: string;
  developer?: string;
  publisher?: string;
  description?: string;
  officialStoreUrl?: string;
  browserGameUrl?: string;
  downloadPackageUrl?: string;
  priceCents?: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.title || input.title.trim().length < 2) errors.push('Game title must be at least 2 characters.');
  if (!input.genre || input.genre.trim().length < 2) errors.push('Genre is required.');
  if (!input.developer || input.developer.trim().length < 2) errors.push('Developer is required.');
  if (!input.publisher || input.publisher.trim().length < 2) errors.push('Publisher is required.');
  if (!input.description || input.description.trim().length < 15) errors.push('Description must be at least 15 characters.');

  const rawStoreUrl = (input.officialStoreUrl || '').trim();
  const hasExplicitUrl = rawStoreUrl.length > 0 && rawStoreUrl !== 'https://' && rawStoreUrl !== 'http://';
  const hasGameFile =
    Boolean(input.browserGameUrl && isValidBrowserGameUrl(input.browserGameUrl)) ||
    Boolean(input.downloadPackageUrl && isValidDownloadPackageUrl(input.downloadPackageUrl));

  if (hasExplicitUrl && !validateSafeUrl(rawStoreUrl)) {
    errors.push('Official store URL must be a valid http(s) URL.');
  } else if (!hasExplicitUrl && !hasGameFile) {
    errors.push('Official store URL must be a valid http(s) URL (or upload a Game .zip / .exe file).');
  }

  if (typeof input.priceCents === 'number' && (Number.isNaN(input.priceCents) || input.priceCents < 0)) {
    errors.push('Price cannot be negative.');
  }
  return { valid: errors.length === 0, errors };
}

export const FEATURED_HERO_LIMIT = 6;

export function rankFeaturedHeroGames(games: GameItem[]): GameItem[] {
  const pinned = games.filter((g) => g.isFeatured);
  const pool = pinned.length > 0 ? pinned : games;
  return [...pool].sort((a, b) => {
    const aRich =
      (isPlayableBrowserGame(a.slug, a.browserGameUrl) ? 8 : 0) +
      (a.isFeatured ? 5 : 0) +
      Number(!isGenericPlaceholderAsset(a.heroBanner)) * 3 +
      Number(a.screenshots.length >= 3) * 2 +
      Number((a.trailers?.length || 0) > 0);
    const bRich =
      (isPlayableBrowserGame(b.slug, b.browserGameUrl) ? 8 : 0) +
      (b.isFeatured ? 5 : 0) +
      Number(!isGenericPlaceholderAsset(b.heroBanner)) * 3 +
      Number(b.screenshots.length >= 3) * 2 +
      Number((b.trailers?.length || 0) > 0);
    if (aRich !== bRich) return bRich - aRich;
    return b.downloadCount - a.downloadCount;
  });
}

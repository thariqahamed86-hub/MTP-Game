import { validateSafeUrl } from './catalogueLogic';
import type { GameItem, StoreConnection, StoreEcosystemKey } from '../types/mtp';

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
  custom: 'Official Store',
};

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
    'custom',
  ]);
  const out: StoreConnection[] = [];
  const seenUrls = new Set<string>();
  const seenFixedSlots = new Set<StoreEcosystemKey>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<StoreConnection>;
    if (typeof candidate.url !== 'string') continue;
    const cleanUrl = candidate.url.trim();
    if (!validateSafeUrl(cleanUrl)) continue;

    const detected = detectStoreEcosystemFromUrl(cleanUrl);
    const platform: StoreEcosystemKey =
      candidate.platform && validKeys.has(candidate.platform) ? candidate.platform : detected;

    const urlKey = cleanUrl.toLowerCase();
    if (seenUrls.has(urlKey)) continue;
    if (platform !== 'custom' && seenFixedSlots.has(platform)) continue;

    seenUrls.add(urlKey);
    if (platform !== 'custom') seenFixedSlots.add(platform);

    const rawLabel = typeof candidate.label === 'string' ? candidate.label.trim() : '';
    const label = (rawLabel || inferStoreLabelFromUrl(cleanUrl, platform)).slice(0, 64);

    out.push({
      platform,
      label,
      url: cleanUrl,
    });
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
): Record<Exclude<StoreEcosystemKey, 'custom'>, string> {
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
  const normalized = normalizeStoreConnections(game.storeLinks ?? []);
  const result = [...normalized];
  const hasUrl = (url: string) =>
    result.some((item) => item.url.toLowerCase() === url.toLowerCase());
  const hasPlatform = (platform: StoreEcosystemKey) =>
    result.some((item) => item.platform === platform);

  if (validateSafeUrl(game.officialStoreUrl) && !hasUrl(game.officialStoreUrl)) {
    const detected = detectStoreEcosystemFromUrl(game.officialStoreUrl);
    if (!hasPlatform(detected) || detected === 'custom') {
      result.unshift({
        platform: detected,
        label: inferStoreLabelFromUrl(game.officialStoreUrl, detected),
        url: game.officialStoreUrl.trim(),
      });
    }
  }

  return result;
}

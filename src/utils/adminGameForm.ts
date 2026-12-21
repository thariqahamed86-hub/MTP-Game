import {
  CURRENCY_CONFIG,
  DEFAULT_CURRENCY,
  convertCurrencyInputToUsdCents,
  validateSafeUrl,
  type CurrencyCode,
} from './catalogueLogic';
import {
  classifyTrailerUrl,
  dedupeMediaUrls,
  isSafeMediaUrl,
  serializeTrailers,
} from './mediaHelpers';
import { normalizeBrowserGameUrl, normalizeDownloadPackageUrl } from './browserGameZip';
import {
  detectStoreEcosystemFromUrl,
  inferStoreLabelFromUrl,
  normalizeStoreConnections,
  pickPrimaryStoreUrl,
} from './storeConnections';
import type { GameItem, StoreConnection, SystemSpecs, TrailerItem } from '../types/mtp';

export const ADMIN_GENRES = [
  'Action',
  'Adventure',
  'RPG',
  'Shooting',
  'Strategy',
  'Racing',
  'Sports',
  'Simulation',
  'Indie',
  'Open World',
  'Survival',
  'Horror',
  'Puzzle',
  'Arcade',
  'Multiplayer',
  'Casual',
  'Educational',
] as const;

export const ADMIN_PLATFORMS = [
  'Windows',
  'macOS',
  'Linux',
  'Browser',
  'PlayStation',
  'Xbox',
  'Nintendo Switch',
  'Android',
  'iOS',
] as const;

export const DEFAULT_MIN_SPECS: SystemSpecs = {
  os: 'Windows 10 (64-bit)',
  cpu: 'Intel Core i5-8400 / AMD Ryzen 5 2600',
  ram: '8 GB RAM',
  gpu: 'NVIDIA GTX 1060 6GB / AMD RX 580',
  storage: '20 GB available space',
  directx: 'Version 12',
  network: 'Broadband Internet connection',
  sound: 'DirectX compatible audio device',
  notes: '',
};

export const DEFAULT_REC_SPECS: SystemSpecs = {
  os: 'Windows 11 (64-bit)',
  cpu: 'Intel Core i7-12700K / AMD Ryzen 7 5800X',
  ram: '16 GB RAM',
  gpu: 'NVIDIA RTX 3070 / AMD RX 6800 XT',
  storage: '20 GB NVMe SSD space',
  directx: 'Version 12',
  network: 'Broadband Internet connection',
  sound: 'Spatial / 7.1 compatible audio device',
  notes: 'SSD recommended for high-resolution 4K streaming assets.',
};

export const DEFAULT_COVER_ART = '/src/assets/images/cover_orbital_horizon_1797330526177.jpg';
export const DEFAULT_HERO_BANNER = '/src/assets/images/hero_cyber_city_1797330524129.jpg';

export interface AdminGameFormState {
  id: number | null;
  title: string;
  subtitle: string;
  genre: string;
  developer: string;
  publisher: string;
  releaseDate: string;
  version: string;
  sizeGb: string;
  officialStoreUrl: string;
  storeLinks: StoreConnection[];
  description: string;
  priceInput: string;
  discountPercent: string;
  isFree: boolean;
  isOpenSource: boolean;
  isFeatured: boolean;
  isExclusive: boolean;
  isUpcoming: boolean;
  platforms: string[];
  tagsInput: string;
  languagesInput: string;
  coverArt: string;
  heroBanner: string;
  screenshots: string[];
  trailers: TrailerItem[];
  browserGameUrl: string;
  downloadPackageUrl: string;
  packageChecksum: string;
  minSpecs: SystemSpecs;
  recSpecs: SystemSpecs;
}

export interface DetectedUploadMedia {
  kind: 'image' | 'video';
  ext: 'png' | 'jpg' | 'webp' | 'gif' | 'mp4' | 'webm';
  mimeType: string;
  maxBytes: number;
}

export function detectUploadedMediaType(
  buffer: Uint8Array,
  originalName = '',
): DetectedUploadMedia | null {
  if (!buffer || buffer.length < 12) return null;

  const lowerName = originalName.trim().toLowerCase();
  if (lowerName.endsWith('.svg') || lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return {
      kind: 'image',
      ext: 'png',
      mimeType: 'image/png',
      maxBytes: 15 * 1024 * 1024,
    };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return {
      kind: 'image',
      ext: 'jpg',
      mimeType: 'image/jpeg',
      maxBytes: 15 * 1024 * 1024,
    };
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return {
      kind: 'image',
      ext: 'gif',
      mimeType: 'image/gif',
      maxBytes: 15 * 1024 * 1024,
    };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return {
      kind: 'image',
      ext: 'webp',
      mimeType: 'image/webp',
      maxBytes: 15 * 1024 * 1024,
    };
  }

  // MP4 / ISO BMFF: ftyp at offset 4..8
  if (
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    return {
      kind: 'video',
      ext: 'mp4',
      mimeType: 'video/mp4',
      maxBytes: 60 * 1024 * 1024,
    };
  }

  // WebM / EBML: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return {
      kind: 'video',
      ext: 'webm',
      mimeType: 'video/webm',
      maxBytes: 60 * 1024 * 1024,
    };
  }

  return null;
}

export function parseCommaSeparatedList(raw: string, fallback: string[] = []): string[] {
  if (!raw || typeof raw !== 'string') return [...fallback];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean.slice(0, 48));
    }
  }
  return out.length ? out : [...fallback];
}

export function normalizeSystemSpecsInput(
  raw: Partial<SystemSpecs> | undefined | null,
  fallback: SystemSpecs,
): SystemSpecs {
  const clean = (val: unknown, def = ''): string =>
    typeof val === 'string' && val.trim() ? val.trim().slice(0, 180) : def;

  return {
    os: clean(raw?.os, fallback.os),
    cpu: clean(raw?.cpu, fallback.cpu),
    ram: clean(raw?.ram, fallback.ram),
    gpu: clean(raw?.gpu, fallback.gpu),
    storage: clean(raw?.storage, fallback.storage),
    directx: clean(raw?.directx, fallback.directx || ''),
    network: clean(raw?.network, fallback.network || ''),
    sound: clean(raw?.sound, fallback.sound || ''),
    notes: clean(raw?.notes, fallback.notes || ''),
  };
}

export function createEmptyAdminGameForm(): AdminGameFormState {
  return {
    id: null,
    title: '',
    subtitle: '',
    genre: 'Indie',
    developer: '',
    publisher: '',
    releaseDate: new Date().toISOString().slice(0, 10),
    version: '1.0.0',
    sizeGb: '12.5',
    officialStoreUrl: '',
    storeLinks: [],
    description: '',
    priceInput: '0',
    discountPercent: '0',
    isFree: true,
    isOpenSource: true,
    isFeatured: false,
    isExclusive: false,
    isUpcoming: false,
    platforms: ['Windows', 'Linux'],
    tagsInput: 'Indie, Open Source',
    languagesInput: 'English, Spanish, French, German, Japanese',
    coverArt: '',
    heroBanner: '',
    screenshots: [],
    trailers: [],
    browserGameUrl: '',
    downloadPackageUrl: '',
    packageChecksum: '',
    minSpecs: { ...DEFAULT_MIN_SPECS },
    recSpecs: { ...DEFAULT_REC_SPECS },
  };
}

export function formatUsdCentsToCurrencyInput(
  usdCents: number,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): string {
  if (!usdCents || usdCents <= 0) return '0';
  const meta = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
  const converted = (usdCents / 100) * meta.rateFromUsd;
  return meta.decimals === 0 ? String(Math.round(converted)) : converted.toFixed(meta.decimals);
}

export function gameToAdminFormState(
  game: GameItem,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): AdminGameFormState {
  const existingTrailers =
    game.trailers && game.trailers.length > 0
      ? game.trailers
      : game.trailerUrl
        ? (() => {
            const classified = classifyTrailerUrl(game.trailerUrl, `${game.title} Trailer`, game.heroBanner);
            return classified ? [classified] : [];
          })()
        : [];

  const hydratedStoreLinks = normalizeStoreConnections(game.storeLinks ?? []);
  if (validateSafeUrl(game.officialStoreUrl)) {
    const cleanPrimary = game.officialStoreUrl.trim();
    const detected = detectStoreEcosystemFromUrl(cleanPrimary);
    const hasUrl = hydratedStoreLinks.some((c) => c.url.toLowerCase() === cleanPrimary.toLowerCase());
    const hasPlatform = hydratedStoreLinks.some((c) => c.platform === detected);
    if (!hasUrl && (!hasPlatform || detected === 'custom')) {
      hydratedStoreLinks.unshift({
        platform: detected,
        label: inferStoreLabelFromUrl(cleanPrimary, detected),
        url: cleanPrimary,
      });
    }
  }

  return {
    id: game.id,
    title: game.title,
    subtitle: game.subtitle,
    genre: game.genre,
    developer: game.developer,
    publisher: game.publisher,
    releaseDate: game.releaseDate,
    version: game.version || '1.0.0',
    sizeGb: String(game.sizeGb ?? 10),
    officialStoreUrl: game.officialStoreUrl,
    storeLinks: hydratedStoreLinks,
    description: game.description,
    priceInput: game.isFree ? '0' : formatUsdCentsToCurrencyInput(game.priceCents, currency),
    discountPercent: String(game.discountPercent ?? 0),
    isFree: game.isFree,
    isOpenSource: game.isOpenSource,
    isFeatured: game.isFeatured,
    isExclusive: game.isExclusive,
    isUpcoming: game.isUpcoming,
    platforms: game.platforms.length ? [...game.platforms] : ['Windows'],
    tagsInput: game.tags.join(', '),
    languagesInput: game.languages.join(', '),
    coverArt: game.coverArt,
    heroBanner: game.heroBanner,
    screenshots: [...game.screenshots],
    trailers: existingTrailers,
    browserGameUrl: game.browserGameUrl || '',
    downloadPackageUrl: game.downloadPackageUrl || '',
    packageChecksum: game.packageChecksum || '',
    minSpecs: normalizeSystemSpecsInput(game.minSpecs, DEFAULT_MIN_SPECS),
    recSpecs: normalizeSystemSpecsInput(game.recSpecs, DEFAULT_REC_SPECS),
  };
}

export function buildAdminGamePayload(
  form: AdminGameFormState,
  currency: CurrencyCode = DEFAULT_CURRENCY,
) {
  const parsedPrice = Number(form.priceInput);
  const priceCents = form.isFree
    ? 0
    : convertCurrencyInputToUsdCents(Number.isFinite(parsedPrice) ? parsedPrice : 0, currency);
  const discountPercent = Math.max(
    0,
    Math.min(95, Math.round(Number(form.discountPercent) || 0)),
  );
  const sizeGb = Math.max(0.1, Number(form.sizeGb) || 4.5);

  const storeLinks = normalizeStoreConnections(form.storeLinks);
  const explicitPrimary = form.officialStoreUrl.trim();
  const primaryMatchesStoreLinks =
    !explicitPrimary ||
    storeLinks.some((c) => c.url.toLowerCase() === explicitPrimary.toLowerCase());
  const officialStoreUrl =
    storeLinks.length > 0 && !primaryMatchesStoreLinks
      ? pickPrimaryStoreUrl(storeLinks, '')
      : validateSafeUrl(explicitPrimary)
        ? explicitPrimary
        : storeLinks.length > 0
          ? pickPrimaryStoreUrl(storeLinks, '')
          : '';

  return {
    title: form.title.trim(),
    subtitle: form.subtitle.trim(),
    genre: form.genre.trim(),
    developer: form.developer.trim(),
    publisher: form.publisher.trim(),
    releaseDate: form.releaseDate.trim() || new Date().toISOString().slice(0, 10),
    version: form.version.trim() || '1.0.0',
    sizeGb,
    officialStoreUrl,
    storeLinks,
    description: form.description.trim(),
    priceCents,
    discountPercent,
    isFree: form.isFree || priceCents === 0,
    isOpenSource: form.isOpenSource,
    isFeatured: form.isFeatured,
    isExclusive: form.isExclusive,
    isUpcoming: form.isUpcoming,
    platforms: form.platforms.length ? form.platforms : ['Windows'],
    tags: parseCommaSeparatedList(form.tagsInput, [form.genre]),
    languages: parseCommaSeparatedList(form.languagesInput, ['English']),
    coverArt: form.coverArt.trim(),
    heroBanner: form.heroBanner.trim(),
    screenshots: dedupeMediaUrls(form.screenshots),
    trailers: form.trailers,
    browserGameUrl: normalizeBrowserGameUrl(form.browserGameUrl),
    downloadPackageUrl: normalizeDownloadPackageUrl(form.downloadPackageUrl),
    packageChecksum: form.packageChecksum.trim().slice(0, 128),
    minSpecs: form.minSpecs,
    recSpecs: form.recSpecs,
  };
}

export interface NormalizedServerGameValues {
  title: string;
  subtitle: string;
  description: string;
  genre: string;
  tags: string;
  developer: string;
  publisher: string;
  releaseDate: string;
  platforms: string;
  priceCents: number;
  discountPercent: number;
  isFree: boolean;
  isOpenSource: boolean;
  isFeatured: boolean;
  isExclusive: boolean;
  isUpcoming: boolean;
  sizeGb: number;
  languages: string;
  minSpecs: string;
  recSpecs: string;
  coverArt: string;
  heroBanner: string;
  screenshots: string;
  trailerUrl: string;
  browserGameUrl: string;
  downloadPackageUrl: string;
  packageChecksum: string;
  officialStoreUrl: string;
  storeLinks: string;
  distributionLicense: string;
  version: string;
}

export function normalizeServerGamePayload(
  body: Record<string, unknown>,
  fallback?: {
    coverArt?: string;
    heroBanner?: string;
    screenshots?: string[];
    trailerUrl?: string;
    browserGameUrl?: string;
    downloadPackageUrl?: string;
    packageChecksum?: string;
    storeLinks?: StoreConnection[];
    minSpecs?: SystemSpecs;
    recSpecs?: SystemSpecs;
  },
): NormalizedServerGameValues {
  const title = String(body.title || '').trim().slice(0, 140);
  const genre = String(body.genre || 'Indie').trim().slice(0, 48);
  const developer = String(body.developer || '').trim().slice(0, 100);
  const publisher = String(body.publisher || '').trim().slice(0, 100);
  const subtitleRaw = String(body.subtitle || '').trim();
  const subtitle = (subtitleRaw || `${genre} · ${developer}`).slice(0, 180);
  const description = String(body.description || '').trim().slice(0, 5000);
  const releaseDate =
    typeof body.releaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.releaseDate.trim())
      ? body.releaseDate.trim()
      : typeof body.releaseDate === 'string' && body.releaseDate.trim()
        ? body.releaseDate.trim().slice(0, 24)
        : new Date().toISOString().slice(0, 10);

  const version =
    typeof body.version === 'string' && body.version.trim()
      ? body.version.trim().slice(0, 32)
      : '1.0.0';

  const isOpenSource = Boolean(body.isOpenSource);
  const priceCents = Math.max(0, Math.round(Number(body.priceCents) || 0));
  const isFree = priceCents === 0 || Boolean(body.isFree);
  const discountPercent = isFree
    ? 0
    : Math.max(0, Math.min(95, Math.round(Number(body.discountPercent) || 0)));
  const sizeGb = Math.max(0.1, Math.min(500, Number(body.sizeGb) || 4.5));

  const rawPlatforms = Array.isArray(body.platforms)
    ? body.platforms.map((p) => String(p).trim()).filter(Boolean).slice(0, 12)
    : [];
  const platforms = rawPlatforms.length ? rawPlatforms : ['Windows', 'Linux'];

  const rawTags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
    : typeof body.tags === 'string'
      ? parseCommaSeparatedList(body.tags)
      : [];
  const tags = rawTags.length ? rawTags : [genre, isOpenSource ? 'Open Source' : 'Storefront'];

  const rawLanguages = Array.isArray(body.languages)
    ? body.languages.map((l) => String(l).trim()).filter(Boolean).slice(0, 25)
    : typeof body.languages === 'string'
      ? parseCommaSeparatedList(body.languages)
      : [];
  const languages = rawLanguages.length ? rawLanguages : ['English'];

  const coverCandidate = typeof body.coverArt === 'string' ? body.coverArt.trim() : '';
  const coverArt = isSafeMediaUrl(coverCandidate)
    ? coverCandidate
    : fallback?.coverArt && isSafeMediaUrl(fallback.coverArt)
      ? fallback.coverArt
      : DEFAULT_COVER_ART;

  const heroCandidate = typeof body.heroBanner === 'string' ? body.heroBanner.trim() : '';
  const heroBanner = isSafeMediaUrl(heroCandidate)
    ? heroCandidate
    : isSafeMediaUrl(coverCandidate)
      ? coverCandidate
      : fallback?.heroBanner && isSafeMediaUrl(fallback.heroBanner)
        ? fallback.heroBanner
        : DEFAULT_HERO_BANNER;

  const screenshotsRaw = Array.isArray(body.screenshots)
    ? body.screenshots.map((s) => String(s))
    : fallback?.screenshots || [heroBanner];
  const screenshots = dedupeMediaUrls(screenshotsRaw).slice(0, 24);
  if (screenshots.length === 0) {
    screenshots.push(heroBanner);
  }

  let trailerUrl = '';
  if (Array.isArray(body.trailers)) {
    const trailerCandidates: TrailerItem[] = [];
    for (const item of body.trailers) {
      if (!item || typeof item !== 'object') continue;
      const t = item as Partial<TrailerItem>;
      if (typeof t.url !== 'string') continue;
      const classified = classifyTrailerUrl(
        t.url,
        typeof t.title === 'string' && t.title.trim() ? t.title.trim().slice(0, 100) : `${title} Trailer`,
        typeof t.poster === 'string' && isSafeMediaUrl(t.poster) ? t.poster.trim() : heroBanner,
      );
      if (classified) trailerCandidates.push(classified);
    }
    trailerUrl = serializeTrailers(trailerCandidates.slice(0, 8));
  } else if (typeof body.trailerUrl === 'string') {
    if (body.trailerUrl.trim()) {
      const classified = classifyTrailerUrl(body.trailerUrl.trim(), `${title} Trailer`, heroBanner);
      trailerUrl = classified ? serializeTrailers([classified]) : '';
    }
  } else if (fallback?.trailerUrl) {
    trailerUrl = fallback.trailerUrl;
  }

  const minSpecs = normalizeSystemSpecsInput(
    body.minSpecs as Partial<SystemSpecs> | undefined,
    fallback?.minSpecs || DEFAULT_MIN_SPECS,
  );
  const recSpecs = normalizeSystemSpecsInput(
    body.recSpecs as Partial<SystemSpecs> | undefined,
    fallback?.recSpecs || DEFAULT_REC_SPECS,
  );

  const browserGameUrl =
    typeof body.browserGameUrl === 'string'
      ? normalizeBrowserGameUrl(body.browserGameUrl)
      : fallback?.browserGameUrl
        ? normalizeBrowserGameUrl(fallback.browserGameUrl)
        : '';

  const downloadPackageUrl =
    typeof body.downloadPackageUrl === 'string'
      ? normalizeDownloadPackageUrl(body.downloadPackageUrl)
      : fallback?.downloadPackageUrl
        ? normalizeDownloadPackageUrl(fallback.downloadPackageUrl)
        : '';

  const rawChecksum =
    typeof body.packageChecksum === 'string'
      ? body.packageChecksum.trim()
      : fallback?.packageChecksum || '';
  const packageChecksum = /^sha256:[a-f0-9]{64}$/i.test(rawChecksum) ? rawChecksum.toLowerCase() : '';

  const normalizedStoreLinks = Array.isArray(body.storeLinks)
    ? normalizeStoreConnections(body.storeLinks)
    : normalizeStoreConnections(fallback?.storeLinks ?? []);

  const rawStoreUrl = String(body.officialStoreUrl || '').trim();
  const officialStoreUrl = validateSafeUrl(rawStoreUrl)
    ? rawStoreUrl
    : normalizedStoreLinks.length > 0
      ? pickPrimaryStoreUrl(normalizedStoreLinks, '')
      : browserGameUrl || downloadPackageUrl
        ? ''
        : 'https://store.steampowered.com';

  return {
    title,
    subtitle,
    description,
    genre,
    tags: JSON.stringify(tags),
    developer,
    publisher,
    releaseDate,
    platforms: JSON.stringify(platforms),
    priceCents,
    discountPercent,
    isFree,
    isOpenSource,
    isFeatured: Boolean(body.isFeatured),
    isExclusive: Boolean(body.isExclusive),
    isUpcoming: Boolean(body.isUpcoming),
    sizeGb,
    languages: JSON.stringify(languages),
    minSpecs: JSON.stringify(minSpecs),
    recSpecs: JSON.stringify(recSpecs),
    coverArt,
    heroBanner,
    screenshots: JSON.stringify(screenshots),
    trailerUrl,
    browserGameUrl,
    downloadPackageUrl,
    packageChecksum,
    officialStoreUrl,
    storeLinks: JSON.stringify(normalizedStoreLinks),
    distributionLicense: isOpenSource
      ? 'Open Source (GPL / MIT) — Authorized Direct Install'
      : downloadPackageUrl
        ? 'Verified Direct Package — MTP Games Distribution'
        : 'Commercial Proprietary — Official Store Channel',
    version,
  };
}

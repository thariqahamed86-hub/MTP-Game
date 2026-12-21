import type { TrailerItem } from '../types/mtp';

export type MediaImageVariant = 'hero' | 'card' | 'screenshot' | 'poster';

export function isSafeMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) return true;
  if (/^\/uploads\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp|mp4|webm)$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        const id = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const v = parsed.searchParams.get('v') || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Returns an ordered list of safe image URLs from highest resolution down to
 * the original guaranteed URL so UI renderers can upgrade artwork to 4K/HD
 * without ever leaving a broken image if a CDN lacks a specific variant.
 */
export function getHighResImageChain(
  url: string,
  variant: MediaImageVariant = 'card',
): string[] {
  if (!isSafeMediaUrl(url)) return [];
  const trimmed = url.trim();
  const chain: string[] = [];
  const pushUnique = (candidate: string) => {
    if (candidate && isSafeMediaUrl(candidate) && !chain.includes(candidate)) {
      chain.push(candidate);
    }
  };

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    // 1. YouTube thumbnails -> upgrade hqdefault / mqdefault / sddefault -> maxresdefault
    if (host === 'i.ytimg.com' || host === 'img.youtube.com') {
      const ytMatch = parsed.pathname.match(/^\/vi(_webp)?\/([a-zA-Z0-9_-]{11})\/([^/]+)$/);
      if (ytMatch) {
        const isWebp = Boolean(ytMatch[1]);
        const id = ytMatch[2];
        const ext = isWebp ? 'webp' : 'jpg';
        const basePath = isWebp ? `/vi_webp/${id}` : `/vi/${id}`;
        pushUnique(`${parsed.origin}${basePath}/maxresdefault.${ext}${parsed.search}`);
        pushUnique(`${parsed.origin}${basePath}/sddefault.${ext}${parsed.search}`);
        pushUnique(`${parsed.origin}${basePath}/hqdefault.${ext}${parsed.search}`);
      }
    }

    // 2. Steam CDN assets
    if (host.includes('steamstatic.com') || host.includes('steamcdn-a.akamaihd.net')) {
      const appMatch = parsed.pathname.match(
        /^(.*\/steam\/apps\/\d+)\/(?:([^/]+)\/)?(header(?:_alt_assets_\d+)?\.jpg|capsule_\d+x\d+\.jpg|capsule_sm_120\.jpg|library_hero\.jpg|movie[^/]*\.jpg)$/i,
      );
      if (appMatch) {
        const appBase = `${parsed.origin}${appMatch[1]}`;
        const hashDir = appMatch[2] ? `${appMatch[2]}/` : '';
        const filename = appMatch[3].toLowerCase();

        if (filename.startsWith('header')) {
          if (variant === 'hero') {
            pushUnique(`${appBase}/library_hero_2x.jpg`);
            pushUnique(`${appBase}/library_hero.jpg`);
            pushUnique(`${appBase}/capsule_616x353.jpg`);
          } else if (variant === 'card' || variant === 'poster') {
            pushUnique(`${appBase}/capsule_616x353.jpg`);
          }
        } else if (filename.startsWith('capsule_')) {
          if (variant === 'hero') {
            pushUnique(`${appBase}/library_hero_2x.jpg`);
            pushUnique(`${appBase}/library_hero.jpg`);
          }
          if (filename !== 'capsule_616x353.jpg') {
            pushUnique(`${appBase}/capsule_616x353.jpg`);
          }
        } else if (filename === 'library_hero.jpg' && variant === 'hero') {
          pushUnique(`${appBase}/library_hero_2x.jpg`);
        } else if (
          filename === 'movie.293x165.jpg' ||
          filename === 'movie_184x104.jpg' ||
          filename === 'movie.jpg'
        ) {
          pushUnique(`${appBase}/${hashDir}movie_600x337.jpg${parsed.search}`);
        }
      }

      // Upgrade 600x338 Steam screenshots to 1920x1080
      if (/\.(600x338|800x600)\.(jpg|jpeg|png|webp)$/i.test(parsed.pathname)) {
        const upgradedPath = parsed.pathname.replace(
          /\.(600x338|800x600)\.(jpg|jpeg|png|webp)$/i,
          '.1920x1080.$2',
        );
        pushUnique(`${parsed.origin}${upgradedPath}${parsed.search}`);
      }
    }

    // 3. Wikimedia Commons thumbnails -> 1920px sharp version
    if (host.includes('wikimedia.org') && /\/\d+px-[^/]+$/.test(parsed.pathname)) {
      const match = parsed.pathname.match(/\/(\d+)px-([^/]+)$/);
      if (match && Number(match[1]) < 1600) {
        const upgradedPath = parsed.pathname.replace(/\/(\d+)px-/, '/1920px-');
        pushUnique(`${parsed.origin}${upgradedPath}${parsed.search}`);
      }
    }
  } catch {
    // Local relative asset path falls through to pushUnique(trimmed)
  }

  pushUnique(trimmed);
  return chain;
}

export function getPrimaryHighResUrl(
  url: string,
  variant: MediaImageVariant = 'card',
): string {
  return getHighResImageChain(url, variant)[0] || url;
}

export function isLowResSteamMoviePoster(url?: string): boolean {
  if (!url) return true;
  return /\/movie(?:\.293x165|_184x104|\.jpg)/i.test(url);
}

export function isSubHdPoster(url?: string): boolean {
  if (!url) return true;
  return /\/movie(?:\.293x165|_184x104|_600x337|\.jpg)/i.test(url);
}

export function formatResolutionTier(width: number, height: number): string {
  if (!width || !height) return '';
  if (width >= 3200 || height >= 2000) return '4K UHD';
  if (width >= 2400 || height >= 1400) return '1440p QHD';
  if (width >= 1800 || height >= 1000) return '1080p FHD';
  if (width >= 1200 || height >= 700) return '720p HD';
  return 'SD';
}

export function classifyTrailerUrl(
  url: string,
  title = 'Official Trailer',
  poster?: string,
): TrailerItem | null {
  if (!isSafeMediaUrl(url)) return null;
  const trimmed = url.trim();
  const ytId = extractYouTubeId(trimmed);
  const upgradedPoster =
    poster && isSafeMediaUrl(poster) ? getPrimaryHighResUrl(poster, 'poster') : undefined;

  if (ytId) {
    return {
      title,
      url: `https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`,
      poster: upgradedPoster || `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`,
      kind: 'youtube',
    };
  }
  if (/\.m3u8(\?|$)/i.test(trimmed)) {
    return {
      title,
      url: trimmed,
      poster: upgradedPoster,
      kind: 'hls',
    };
  }
  if (/\.(mp4|webm)(\?|$)/i.test(trimmed)) {
    return {
      title,
      url: trimmed,
      poster: upgradedPoster,
      kind: 'mp4',
    };
  }
  return null;
}

export function parseTrailerField(raw: string): TrailerItem[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Array<Partial<TrailerItem>>;
      if (!Array.isArray(parsed)) return [];
      const items: TrailerItem[] = [];
      const seen = new Set<string>();
      for (const entry of parsed) {
        if (!entry || typeof entry.url !== 'string') continue;
        const classified = classifyTrailerUrl(
          entry.url,
          typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : 'Official Trailer',
          typeof entry.poster === 'string' ? entry.poster : undefined,
        );
        if (classified && !seen.has(classified.url)) {
          seen.add(classified.url);
          items.push(classified);
        }
      }
      return items;
    } catch {
      return [];
    }
  }

  const single = classifyTrailerUrl(trimmed, 'Official Trailer');
  return single ? [single] : [];
}

export function serializeTrailers(trailers: TrailerItem[]): string {
  const valid: TrailerItem[] = [];
  const seen = new Set<string>();
  for (const t of trailers) {
    const classified = classifyTrailerUrl(t.url, t.title, t.poster);
    if (classified && !seen.has(classified.url)) {
      seen.add(classified.url);
      valid.push(classified);
    }
  }
  return valid.length ? JSON.stringify(valid) : '';
}

export function dedupeMediaUrls(urls: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const u of urls) {
    if (!isSafeMediaUrl(u)) continue;
    const clean = u.trim();
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

const LEGACY_PLACEHOLDER_PREFIXES = [
  '/src/assets/images/hero_cyber_city',
  '/src/assets/images/hero_elder_citadel',
  '/src/assets/images/hero_apex_circuit',
  '/src/assets/images/cover_tactical_ops',
  '/src/assets/images/cover_frontier_odyssey',
  '/src/assets/images/cover_orbital_horizon',
];

export function isGenericPlaceholderAsset(url: string): boolean {
  if (!url) return true;
  return LEGACY_PLACEHOLDER_PREFIXES.some((prefix) => url.startsWith(prefix));
}

export function normalizeGameSearchTitle(title: string): string {
  return title
    .replace(
      /:\s*(Ultimate Edition|Shadow of the Erdtree|Director[’']s Cut|Remastered|Special Edition|Definitive Edition|GotY Edition|Game of the Year Edition|Java & Bedrock Edition)/gi,
      '',
    )
    .replace(/\b(Remake|Remastered|SE|MAX)\b/gi, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickBestAutoplayTrailer(trailers?: TrailerItem[] | null): TrailerItem | null {
  if (!Array.isArray(trailers) || trailers.length === 0) return null;
  const valid = trailers.filter(
    (t) =>
      t &&
      typeof t.url === 'string' &&
      isSafeMediaUrl(t.url) &&
      (t.kind === 'hls' || t.kind === 'mp4' || t.kind === 'youtube'),
  );
  if (valid.length === 0) return null;
  // Respect the admin-selected order so whichever valid trailer is first autoplays in Featured & Recommended
  return valid[0];
}

export function buildAutoplayEmbedUrl(url: string, muted = true): string {
  const id = extractYouTubeId(url);
  if (id) {
    const params = new URLSearchParams({
      autoplay: '1',
      mute: muted ? '1' : '0',
      playsinline: '1',
      controls: '0',
      rel: '0',
      modestbranding: '1',
      loop: '1',
      playlist: id,
      iv_load_policy: '3',
      disablekb: '1',
      fs: '0',
      enablejsapi: '1',
    });
    return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}autoplay=1&mute=${muted ? '1' : '0'}&playsinline=1&rel=0`;
}

export function getHeroSlideAdvanceMs(hasActiveTrailer: boolean, isUserPaused: boolean): number {
  if (isUserPaused) return 0;
  return hasActiveTrailer ? 24000 : 9000;
}


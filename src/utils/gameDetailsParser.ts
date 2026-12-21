import type { SystemSpecs } from '../types/mtp.ts';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  trade: '™',
  reg: '®',
  copy: '©',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  hellip: '…',
  eacute: 'é',
  egrave: 'è',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  ntilde: 'ñ',
};

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

export function stripHtmlTags(input: string): string {
  if (!input) return '';
  const withoutDangerous = input
    .replace(/<(script|style|iframe|object|embed|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withoutDangerous).replace(/\s+/g, ' ').trim();
}

export function htmlToCleanParagraphs(
  html: string | undefined | null,
  maxParagraphs = 7,
  maxChars = 2200,
): string {
  if (!html || typeof html !== 'string') return '';

  // Remove non-text embeds, scripts, images, and Steam BB media wrappers
  let cleaned = html
    .replace(/<(script|style|iframe|object|embed|noscript|video|audio)[^>]*>[\s\S]*?<\/\1>/gi, '\n\n')
    .replace(/<img[^>]*>/gi, '\n')
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n\n$1\n\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n• $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|ul|ol|section|article|blockquote|tr)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n');

  const rawBlocks = cleaned
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter((line) => line.length > 0 && !/^https?:\/\/\S+$/i.test(line))
        .join('\n')
        .trim(),
    )
    .filter((block) => {
      if (block.length < 18 && !block.startsWith('•')) return false;
      // Drop bare marketing boilerplate lines
      if (/^(click here|pre-order now|wishlist now|join our discord|follow us on)/i.test(block)) {
        return false;
      }
      return true;
    });

  const result: string[] = [];
  let totalChars = 0;
  for (const block of rawBlocks) {
    if (result.length >= maxParagraphs) break;
    if (result.length > 0 && totalChars + block.length > maxChars) break;
    if (result[result.length - 1] === block) continue;
    result.push(block);
    totalChars += block.length + 2;
  }

  return result.join('\n\n').trim();
}

const SPEC_KEY_PATTERNS: Array<{ key: keyof SystemSpecs; regex: RegExp }> = [
  { key: 'os', regex: /^(?:os|operating\s+system)\s*\*?$/i },
  { key: 'cpu', regex: /^(?:processor|cpu)\s*\*?$/i },
  { key: 'ram', regex: /^(?:memory|ram|system\s+memory)\s*\*?$/i },
  { key: 'gpu', regex: /^(?:graphics|graphics\s+card|video\s+card|video|gpu)\s*\*?$/i },
  { key: 'directx', regex: /^(?:directx|direct\s+x)\s*\*?$/i },
  { key: 'network', regex: /^(?:network|internet|broadband)\s*\*?$/i },
  { key: 'storage', regex: /^(?:storage|hard\s+drive|hard\s+disk\s+space|disk\s+space|hdd|ssd)\s*\*?$/i },
  { key: 'sound', regex: /^(?:sound\s+card|sound|audio)\s*\*?$/i },
  { key: 'notes', regex: /^(?:additional\s+notes|notes|vr\s+support)\s*\*?$/i },
];

function matchSpecKey(rawLabel: string): keyof SystemSpecs | null {
  const normalized = rawLabel.replace(/[:*]+$/g, '').replace(/\s+/g, ' ').trim();
  for (const { key, regex } of SPEC_KEY_PATTERNS) {
    if (regex.test(normalized)) return key;
  }
  return null;
}

export function parseSteamPcRequirements(
  html: string | undefined | null,
): Partial<SystemSpecs> | null {
  if (!html || typeof html !== 'string') return null;

  // Break into logical item lines from <li> or <br>
  const withBreaks = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<p[^>]*>/gi, '\n');

  const lines = withBreaks
    .split('\n')
    .map((line) => decodeHtmlEntities(line.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const parsed: Partial<SystemSpecs> = {};
  const extraNotes: string[] = [];

  for (const line of lines) {
    if (/^(minimum|recommended):?$/i.test(line)) continue;
    if (/^requires a 64-bit processor and operating system$/i.test(line)) {
      extraNotes.push(line);
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx <= 32) {
      const label = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      const key = matchSpecKey(label);
      if (key && value) {
        if (key === 'notes') {
          extraNotes.push(value);
        } else if (!parsed[key]) {
          parsed[key] = value;
        }
        continue;
      }
    }

    // Some Steam entries omit the colon (rare) or add trailing footnote lines
    if (line.startsWith('*') && line.length > 10) {
      extraNotes.push(line.replace(/^\*+\s*/, ''));
    }
  }

  if (extraNotes.length) {
    parsed.notes = extraNotes.join(' · ').slice(0, 320);
  }

  const coreFieldCount = (['os', 'cpu', 'ram', 'gpu', 'storage'] as const).filter(
    (k) => Boolean(parsed[k]),
  ).length;

  return coreFieldCount >= 2 ? parsed : null;
}

export function mergeSystemSpecs(
  parsed: Partial<SystemSpecs> | null | undefined,
  fallback: SystemSpecs,
): SystemSpecs {
  if (!parsed) return fallback;
  const merged: SystemSpecs = {
    os: parsed.os?.trim() || fallback.os,
    cpu: parsed.cpu?.trim() || fallback.cpu,
    ram: parsed.ram?.trim() || fallback.ram,
    gpu: parsed.gpu?.trim() || fallback.gpu,
    storage: parsed.storage?.trim() || fallback.storage,
  };
  if (parsed.directx?.trim()) merged.directx = parsed.directx.trim();
  if (parsed.network?.trim()) merged.network = parsed.network.trim();
  if (parsed.sound?.trim()) merged.sound = parsed.sound.trim();
  if (parsed.notes?.trim()) merged.notes = parsed.notes.trim();
  return merged;
}

export function parseStorageSizeGb(storageStr: string | undefined | null): number | null {
  if (!storageStr || typeof storageStr !== 'string') return null;
  const match = storageStr.match(/(\d+(?:[.,]\d+)?)\s*(TB|GB|MB)\b/i);
  if (!match) return null;
  const num = Number.parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = match[2].toUpperCase();
  if (unit === 'TB') return Math.round(num * 1024 * 10) / 10;
  if (unit === 'MB') return Math.max(0.1, Math.round((num / 1024) * 10) / 10);
  return Math.round(num * 10) / 10;
}

export function parseSteamSupportedLanguages(html: string | undefined | null): string[] {
  if (!html || typeof html !== 'string') return [];
  // Strip trailing footnote "<br><strong>*</strong>languages with full audio support"
  const mainPart = html.split(/<br\s*\/?>/i)[0] ?? html;
  const plain = decodeHtmlEntities(mainPart.replace(/<[^>]+>/g, ''))
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) return [];
  const seen = new Set<string>();
  const languages: string[] = [];
  for (const part of plain.split(',')) {
    const clean = part.replace(/\(.*?\)/g, '').trim();
    if (!clean || clean.length < 2 || /languages with full audio/i.test(clean)) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      languages.push(clean);
    }
  }
  return languages;
}

const GENERIC_SEED_CPU_SIGNATURES = new Set([
  'intel core i5-8400 / amd ryzen 5 2600',
  'intel core i7-12700k / amd ryzen 7 5800x',
  'dual-core 2.4 ghz processor',
  'quad-core 3.2 ghz processor',
  'quad core',
  '6-core',
]);

const GENERIC_SEED_GPU_SIGNATURES = new Set([
  'nvidia gtx 1060 6gb / amd rx 580',
  'nvidia rtx 3070 / amd rx 6800 xt',
  'opengl 3.3 / vulkan 1.1 compatible gpu',
  'dedicated 4 gb gpu (gtx 1650 / rx 6500)',
  'gtx 1060',
  'rtx 3060',
]);

export function isSeedGenericSpecs(
  specsInput: string | Partial<SystemSpecs> | null | undefined,
): boolean {
  if (!specsInput) return true;
  let obj: Partial<SystemSpecs> | null = null;
  if (typeof specsInput === 'string') {
    try {
      obj = JSON.parse(specsInput) as Partial<SystemSpecs>;
    } catch {
      return true;
    }
  } else {
    obj = specsInput;
  }
  if (!obj) return true;
  const cpu = (obj.cpu || '').trim().toLowerCase();
  const gpu = (obj.gpu || '').trim().toLowerCase();
  return GENERIC_SEED_CPU_SIGNATURES.has(cpu) && GENERIC_SEED_GPU_SIGNATURES.has(gpu);
}

export function needsOfficialDetailsEnrichment(row: {
  description: string;
  minSpecs: string;
  recSpecs: string;
}): boolean {
  if (isSeedGenericSpecs(row.minSpecs) || isSeedGenericSpecs(row.recSpecs)) {
    return true;
  }
  const desc = (row.description || '').trim();
  // Seed descriptions are single short paragraphs (< 260 chars with no multi-paragraph break)
  if (desc.length < 260 && !desc.includes('\n\n')) {
    return true;
  }
  return false;
}

export function splitDescriptionParagraphs(description: string): string[] {
  if (!description) return [];
  return description
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

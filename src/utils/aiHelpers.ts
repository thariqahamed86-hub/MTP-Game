import type { GameItem } from '../types/mtp';
import { computeFinalPriceCents } from './catalogueLogic';

export interface ConciergeCatalogueItem {
  slug: string;
  title: string;
  genre: string;
  priceInr: number;
  isFree: boolean;
  isOpenSource: boolean;
  rating: number;
  subtitle: string;
  ramMb?: number;
  storageGb?: number;
  platforms: string[];
}

export interface UnlockedCreatureInput {
  baseId: number;
  name: string;
  element: string;
  superpowerName: string;
  superpowerDesc: string;
}

export interface SpliceArchitectPlan {
  parentAId: number;
  parentBId: number;
  hybridName: string;
  lore: string;
  battlePlan: string;
  recommendedMoveHint: string;
}

export interface ConciergeStructuredResponse {
  reply: string;
  suggestedSlugs: string[];
}

export function parseRamMbFromSpec(ramText?: string): number {
  if (!ramText) return 8192;
  const gbMatch = ramText.match(/(\d+(?:\.\d+)?)\s*gb/i);
  if (gbMatch) return Math.round(Number(gbMatch[1]) * 1024);
  const mbMatch = ramText.match(/(\d+)\s*mb/i);
  if (mbMatch) return Number(mbMatch[1]);
  return 8192;
}

export function getEstimatedInrPrice(game: GameItem): number {
  if (game.isFree || game.priceCents <= 0) return 0;
  const finalCents = computeFinalPriceCents(game.priceCents, game.discountPercent);
  return Math.round((finalCents / 100) * 84);
}

/**
 * Selects up to `maxItems` relevant games from the catalogue for grounded Gemini context,
 * always keeping flagship browser-playable games plus keyword/price/spec matches.
 */
export function selectRelevantCatalogueForPrompt(
  prompt: string,
  allGames: GameItem[],
  maxItems = 18,
): ConciergeCatalogueItem[] {
  const q = prompt.toLowerCase();
  const tokens = q
    .split(/[^a-z0-9₹]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const wantsFree = /\bfree\b|no cost|zero/i.test(q);
  const wantsOpenSource = /open[\s-]?source|foss|oss|linux/i.test(q);
  const wantsLowSpec = /4\s*gb|low[\s-]?end|potato|integrated|lightweight|browser/i.test(q);
  const underMatch = q.match(/under\s*₹?\s*(\d+)/i);
  const maxPrice = underMatch ? Number(underMatch[1]) : null;

  const scored = allGames.map((game) => {
    let score = 0;
    const hay = `${game.title} ${game.subtitle} ${game.genre} ${game.developer} ${game.tags.join(' ')}`.toLowerCase();
    const priceInr = getEstimatedInrPrice(game);
    const ramMb = parseRamMbFromSpec(game.minSpecs?.ram);

    if (
      game.slug === 'splicedex-3d-chimera-arena' ||
      game.slug === 'sakura-clash-heartbeat-academy'
    ) {
      score += 4;
    }

    for (const tok of tokens) {
      if (hay.includes(tok)) score += 6;
    }

    if (wantsFree && game.isFree) score += 8;
    if (wantsOpenSource && game.isOpenSource) score += 8;
    if (maxPrice !== null && priceInr <= maxPrice) score += 7;
    if (wantsLowSpec && ramMb <= 4096) score += 6;

    score += (game.rating || 0) * 0.5;
    if (game.isFeatured) score += 1.5;

    return { game, priceInr, ramMb, score };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, maxItems).map(({ game, priceInr, ramMb }) => ({
    slug: game.slug,
    title: game.title,
    genre: game.genre,
    priceInr,
    isFree: game.isFree,
    isOpenSource: game.isOpenSource,
    rating: game.rating,
    subtitle: game.subtitle,
    ramMb,
    storageGb: game.sizeGb,
    platforms: game.platforms,
  }));
}

/**
 * Validates and clamps an AI-returned Splice Architect plan so parent IDs always exist
 * in the player's actually unlocked roster and string fields remain clean and bounded.
 */
export function sanitizeSpliceArchitectPlan(
  raw: Partial<SpliceArchitectPlan> | null | undefined,
  unlockedCreatures: UnlockedCreatureInput[],
): SpliceArchitectPlan {
  if (!unlockedCreatures.length) {
    throw new Error('At least one unlocked creature is required for DNA splicing.');
  }

  const validIds = new Set(unlockedCreatures.map((c) => c.baseId));
  const fallbackA = unlockedCreatures[0].baseId;
  const fallbackB =
    unlockedCreatures.length > 1 ? unlockedCreatures[1].baseId : unlockedCreatures[0].baseId;

  let parentAId =
    typeof raw?.parentAId === 'number' && validIds.has(raw.parentAId)
      ? raw.parentAId
      : fallbackA;
  let parentBId =
    typeof raw?.parentBId === 'number' && validIds.has(raw.parentBId)
      ? raw.parentBId
      : fallbackB;

  if (unlockedCreatures.length > 1 && parentAId === parentBId) {
    const alternative = unlockedCreatures.find((c) => c.baseId !== parentAId);
    if (alternative) parentBId = alternative.baseId;
  }

  const cleanHybridName =
    String(raw?.hybridName || '')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .slice(0, 22) || 'Apex Chimera';

  const cleanLore =
    String(raw?.lore || '')
      .trim()
      .slice(0, 240) || 'Dual-helix fusion calibrated for sanctuary arena combat.';

  const cleanBattlePlan =
    String(raw?.battlePlan || '')
      .trim()
      .slice(0, 280) || 'Open with Strike to charge DNA Energy, then unleash Dual Overdrive.';

  const cleanHint =
    String(raw?.recommendedMoveHint || '')
      .trim()
      .slice(0, 120) || 'Lead with your elemental superpower before throwing a Capture Cube.';

  return {
    parentAId,
    parentBId,
    hybridName: cleanHybridName,
    lore: cleanLore,
    battlePlan: cleanBattlePlan,
    recommendedMoveHint: cleanHint,
  };
}

export function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

export function isTransientGeminiError(err: unknown): boolean {
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const upper = rawMsg.toUpperCase();
  return (
    upper.includes('503') ||
    upper.includes('502') ||
    upper.includes('504') ||
    upper.includes('500') ||
    upper.includes('429') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('TIMED OUT') ||
    upper.includes('TIMEOUT') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('ECONNRESET') ||
    upper.includes('EMPTY')
  );
}

/**
 * Normalizes Gemini API errors into clear HTTP status codes and user-actionable messages
 * without ever masking failures with fake outputs.
 */
export function classifyGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
  const upper = rawMsg.toUpperCase();

  if (upper.includes('GEMINI_API_KEY') && upper.includes('NOT CONFIGURED')) {
    return {
      status: 503,
      code: 'GEMINI_KEY_MISSING',
      message:
        'Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'Your Gemini API key was rejected (403/invalid). Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message:
        'Gemini API rate limit reached (429). Wait a moment or check quota in Settings > Secrets.',
    };
  }
  if (upper.includes('503') || upper.includes('UNAVAILABLE') || upper.includes('HIGH DEMAND') || upper.includes('OVERLOADED')) {
    return {
      status: 503,
      code: 'MODEL_BUSY',
      message:
        'AI Concierge models are temporarily busy right now. Please tap Retry in a few seconds.',
    };
  }
  if (upper.includes('TIMED OUT') || upper.includes('TIMEOUT')) {
    return {
      status: 504,
      code: 'GEMINI_TIMEOUT',
      message:
        'AI Concierge took too long to respond. Please tap Retry to try again.',
    };
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'Configured Gemini model endpoint was not found.',
    };
  }
  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: rawMsg.slice(0, 260),
  };
}

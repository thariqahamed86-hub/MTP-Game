import { GoogleGenAI } from '@google/genai';
import {
  isTransientGeminiError,
  sanitizeSpliceArchitectPlan,
  stripJsonCodeFences,
  type ConciergeCatalogueItem,
  type ConciergeStructuredResponse,
  type SpliceArchitectPlan,
  type UnlockedCreatureInput,
} from '../utils/aiHelpers.ts';

export const PRIMARY_GEMINI_MODEL = 'gemini-helium';

const GEMINI_FALLBACK_CHAIN: Array<{
  model: string;
  thinkingLevel: 'minimal' | 'low';
}> = [
  { model: 'gemini-helium', thinkingLevel: 'minimal' },
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
  { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
];

const ATTEMPT_TIMEOUT_MS = 18_000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function runStructuredInteraction(params: {
  input: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  emptyErrorLabel: string;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (let i = 0; i < GEMINI_FALLBACK_CHAIN.length; i++) {
    const candidate = GEMINI_FALLBACK_CHAIN[i];
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: candidate.model,
          input: params.input,
          system_instruction: params.systemInstruction,
          generation_config: { thinking_level: candidate.thinkingLevel },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: params.schema,
          },
        }),
        ATTEMPT_TIMEOUT_MS,
        `Gemini (${candidate.model})`,
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error(`Gemini (${candidate.model}) returned an empty ${params.emptyErrorLabel}.`);
      }

      return { text: stripJsonCodeFences(rawText), modelUsed: candidate.model };
    } catch (err) {
      lastError = err;
      const canRetryNext = isTransientGeminiError(err) && i < GEMINI_FALLBACK_CHAIN.length - 1;
      if (!canRetryNext) {
        throw err;
      }
      await sleep(350 * (i + 1));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Gemini failed to return a valid ${params.emptyErrorLabel}.`);
}

export interface ConciergeHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function askGameConcierge(params: {
  message: string;
  history?: ConciergeHistoryTurn[];
  catalogueItems: ConciergeCatalogueItem[];
}): Promise<ConciergeStructuredResponse & { modelUsed: string }> {
  const recentHistory = (params.history || [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Player' : 'Concierge'}: ${h.text.slice(0, 400)}`)
    .join('\n');

  const catalogueJson = JSON.stringify(
    params.catalogueItems.map((item) => ({
      slug: item.slug,
      title: item.title,
      genre: item.genre,
      price: item.isFree ? 'Free' : `₹${item.priceInr}`,
      openSource: item.isOpenSource,
      rating: item.rating,
      ramMb: item.ramMb ?? 8192,
      subtitle: item.subtitle,
    })),
  );

  const systemInstruction = [
    'You are the MTP Games Store AI Concierge & Hardware Matchmaker.',
    'Answer concisely in 2-4 crisp sentences tailored to gamers in India (INR pricing supported).',
    'Recommend ONLY games present in the provided MTP Catalogue JSON, citing exact slugs in suggestedSlugs (max 4).',
    'Highlight browser-playable exclusives like splicedex-3d-chimera-arena (3D creature splicing) and sakura-clash-heartbeat-academy (anime combat & romance) when relevant.',
  ].join(' ');

  const inputPrompt = [
    `MTP_CATALOGUE_CONTEXT: ${catalogueJson}`,
    recentHistory ? `RECENT_CONVERSATION:\n${recentHistory}` : '',
    `PLAYER_QUESTION: ${params.message.trim().slice(0, 600)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const { text, modelUsed } = await runStructuredInteraction({
    input: inputPrompt,
    systemInstruction,
    emptyErrorLabel: 'concierge response',
    schema: {
      type: 'object',
      properties: {
        reply: {
          type: 'string',
          description: 'Helpful, concise recommendation or answer grounded in MTP Games catalogue.',
        },
        suggestedSlugs: {
          type: 'array',
          items: { type: 'string' },
          description: 'Up to 4 exact slug strings from MTP_CATALOGUE_CONTEXT.',
        },
      },
      required: ['reply', 'suggestedSlugs'],
    },
  });

  const parsed = JSON.parse(text) as Partial<ConciergeStructuredResponse>;
  const validSlugSet = new Set(params.catalogueItems.map((c) => c.slug));
  const suggestedSlugs = Array.isArray(parsed.suggestedSlugs)
    ? parsed.suggestedSlugs
        .filter((s): s is string => typeof s === 'string' && validSlugSet.has(s))
        .slice(0, 4)
    : [];

  return {
    reply: String(parsed.reply || '').trim() || 'Here are the best matches from the MTP Games catalogue.',
    suggestedSlugs,
    modelUsed,
  };
}

export async function generateSpliceArchitectPlan(params: {
  prompt: string;
  mode: 'splice' | 'tactic';
  unlockedCreatures: UnlockedCreatureInput[];
  activePlayer: { name: string; element: string; hp: number; maxHp: number; energy: number };
  activeEnemy: { name: string; element: string; hp: number; maxHp: number; superpowerName: string };
}): Promise<{ plan: SpliceArchitectPlan; modelUsed: string }> {
  const rosterSummary = params.unlockedCreatures.slice(0, 30).map((c) => ({
    baseId: c.baseId,
    name: c.name,
    element: c.element,
    power: c.superpowerName,
  }));

  const systemInstruction = [
    'You are the SpliceDex 3D AI DNA Architect & Arena Strategist.',
    'Choose parentAId and parentBId strictly from UNLOCKED_CREATURES so the player can fuse a strong counter against the wild opponent.',
    'Elemental strengths: Pyro > Aero, Aero > Terra, Terra > Volt, Volt > Cryo, Cryo > Pyro, Void <-> Light/Balanced.',
    'Invent an evocative hybridName (max 20 characters), 1-sentence lore, and concise battlePlan & recommendedMoveHint.',
  ].join(' ');

  const inputPrompt = JSON.stringify({
    mode: params.mode,
    playerGoal: params.prompt.trim().slice(0, 300) || 'Suggest the best hybrid fusion and battle counter.',
    activePlayer: params.activePlayer,
    activeEnemy: params.activeEnemy,
    unlockedCreatures: rosterSummary,
  });

  const { text, modelUsed } = await runStructuredInteraction({
    input: inputPrompt,
    systemInstruction,
    emptyErrorLabel: 'Splice Architect plan',
    schema: {
      type: 'object',
      properties: {
        parentAId: { type: 'integer', description: 'baseId of first unlocked parent creature' },
        parentBId: { type: 'integer', description: 'baseId of second unlocked parent creature' },
        hybridName: { type: 'string', description: 'Short fused hybrid name under 22 characters' },
        lore: { type: 'string', description: '1-sentence origin description of the spliced chimera' },
        battlePlan: { type: 'string', description: 'Concise 1-2 sentence strategy against the active wild opponent' },
        recommendedMoveHint: { type: 'string', description: 'Short 1-sentence next move tip for the arena HUD' },
      },
      required: [
        'parentAId',
        'parentBId',
        'hybridName',
        'lore',
        'battlePlan',
        'recommendedMoveHint',
      ],
    },
  });

  const parsed = JSON.parse(text) as Partial<SpliceArchitectPlan>;
  return {
    plan: sanitizeSpliceArchitectPlan(parsed, params.unlockedCreatures),
    modelUsed,
  };
}

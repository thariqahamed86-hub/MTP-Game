import { useState, useRef, useEffect } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Gamepad2,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { GameItem } from '../types/mtp';
import { isPlayableBrowserGame } from '../utils/animeGameEngine';
import { formatGamePrice } from '../utils/catalogueLogic';
import { useCurrency } from '../context/CurrencyContext';

interface AiConciergeDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectGame: (game: GameItem) => void;
  onPlayBrowserGame: (game: GameItem) => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedGames?: GameItem[];
}

const STARTER_PROMPTS = [
  'Recommend a free 3D creature splicing game',
  'Best RPG & anime games I can play right now',
  'What open-source games work well on 4GB RAM?',
  'Best action titles under ₹500',
];

export function AiConciergeDrawer({
  open,
  onClose,
  onSelectGame,
  onPlayBrowserGame,
}: AiConciergeDrawerProps) {
  const { currency } = useCurrency();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me for personalized game picks, INR budget recommendations, open-source titles, or PC hardware matches across the MTP Games catalogue.',
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, loading, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sendPrompt = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || loading) return;

    setErrorMsg(null);
    setLastPrompt(prompt);
    setInput('');

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
    };

    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setLoading(true);

    try {
      const historyPayload = nextTurns
        .filter((t) => t.id !== 'welcome')
        .slice(-6)
        .map((t) => ({ role: t.role, text: t.text }));

      const res = await fetch('/api/ai/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          history: historyPayload.slice(0, -1),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status}).`);
      }

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: String(data.reply || ''),
        suggestedGames: Array.isArray(data.suggestedGames) ? data.suggestedGames : [],
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach AI Concierge right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MTP AI Game Concierge"
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-black/[0.08] bg-[#f5f5f7] text-[#1d1d1f] shadow-2xl dark:border-white/[0.1] dark:bg-[#0b0d13] dark:text-[#f5f5f7]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071e3]/12 text-[#0071e3] dark:bg-[#0a84ff]/20 dark:text-[#0a84ff]">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold tracking-tight text-[#1d1d1f] dark:text-white">
                AI Game Concierge
              </h2>
              <p className="text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                Catalogue Matchmaker &amp; Spec Advisor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Game Concierge"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] text-[#6e6e73] hover:bg-black/[0.05] hover:text-[#1d1d1f] dark:border-white/[0.12] dark:text-[#a1a1a6] dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Starter Prompts */}
        <div className="border-b border-black/[0.06] px-5 py-3 dark:border-white/[0.08]">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#86868b]">
            Quick Questions
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STARTER_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => sendPrompt(chip)}
                className="rounded-lg border border-black/[0.08] bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-[#1d1d1f] transition-colors hover:border-[#0071e3]/40 hover:text-[#0071e3] disabled:opacity-50 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:border-[#0a84ff]/50 dark:hover:text-[#0a84ff]"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Thread */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                  turn.role === 'user'
                    ? 'bg-[#0071e3] text-white dark:bg-[#0a84ff]'
                    : 'border border-black/[0.08] bg-white text-[#1d1d1f] dark:border-white/[0.1] dark:bg-[#141720] dark:text-[#e5e5ea]'
                }`}
              >
                {turn.text}
              </div>

              {turn.suggestedGames && turn.suggestedGames.length > 0 && (
                <div className="mt-2.5 w-full space-y-2">
                  {turn.suggestedGames.map((game) => {
                    const playable = isPlayableBrowserGame(game.slug, game.browserGameUrl);
                    return (
                      <div
                        key={game.id}
                        className="flex items-center gap-3 rounded-xl border border-black/[0.08] bg-white p-2.5 dark:border-white/[0.1] dark:bg-[#141720]"
                      >
                        <img
                          src={game.coverArt}
                          alt={game.title}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#1d1d1f] dark:text-white">
                            {game.title}
                          </p>
                          <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                            {game.genre} · {formatGamePrice(game.priceCents, game.discountPercent, game.isFree, currency)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {playable && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onPlayBrowserGame(game);
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500 px-2.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                            >
                              <Gamepad2 className="h-3 w-3" />
                              <span>Play</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectGame(game);
                            }}
                            aria-label={`View ${game.title}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-black/[0.08] bg-[#f5f5f7] px-2.5 text-[11px] font-semibold text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.12] dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.14]"
                          >
                            <span>Open</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#6e6e73] dark:text-[#86868b]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0071e3] dark:text-[#0a84ff]" />
              <span>Matching MTP Games catalogue &amp; hardware specs...</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex-1">{errorMsg}</span>
              </div>
              {lastPrompt && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(lastPrompt)}
                  className="self-start rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-500/25 disabled:opacity-50 dark:text-rose-100"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="border-t border-black/[0.06] bg-white/80 p-4 dark:border-white/[0.08] dark:bg-[#0e1017]"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for RPGs, budget picks, specs..."
              aria-label="Ask AI Game Concierge"
              disabled={loading}
              className="h-10 flex-1 rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3.5 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-white dark:focus:border-[#0a84ff]"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 2}
              aria-label="Send question to AI Concierge"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0071e3] text-white transition-colors hover:bg-[#0077ed] disabled:opacity-45 dark:bg-[#0a84ff] dark:hover:bg-[#3398ff]"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Gamepad2, Maximize2, RotateCcw, Video, X } from 'lucide-react';
import { isValidBrowserGameUrl } from '../utils/browserGameZip';

interface BrowserGamePlayerModalProps {
  open: boolean;
  gameTitle: string;
  browserGameUrl: string;
  onClose: () => void;
  onPlayTogether?: () => void;
  onSessionComplete?: () => void;
}

export function BrowserGamePlayerModal({
  open,
  gameTitle,
  browserGameUrl,
  onClose,
  onPlayTogether,
  onSessionComplete,
}: BrowserGamePlayerModalProps) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const frameWrapRef = useRef<HTMLDivElement>(null);
  const reportedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      reportedRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      if (!reportedRef.current) {
        reportedRef.current = true;
        onSessionComplete?.();
      }
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [open, browserGameUrl, onSessionComplete]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !isValidBrowserGameUrl(browserGameUrl)) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Play ${gameTitle} in browser`}
      data-testid="browser-game-player-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        ref={frameWrapRef}
        className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0c10] text-white shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0071e3]/20 text-[#0a84ff]">
              <Gamepad2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-sm font-bold sm:text-base">{gameTitle}</h2>
              <p className="font-mono-tabular truncate text-[11px] text-zinc-400">
                HTML5 Browser Runtime · {browserGameUrl}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onPlayTogether && (
              <button
                type="button"
                onClick={onPlayTogether}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071e3] px-3 text-xs font-semibold text-white hover:bg-[#0077ed]"
              >
                <Video className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Play Together</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              aria-label="Restart browser game"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-zinc-100 hover:bg-white/[0.12]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Restart</span>
            </button>
            <a
              href={browserGameUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open browser game in new tab"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-zinc-100 hover:bg-white/[0.12]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Tab</span>
            </a>
            <button
              type="button"
              onClick={() => frameWrapRef.current?.requestFullscreen?.().catch(() => {})}
              aria-label="Fullscreen browser game"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-zinc-100 hover:bg-white/[0.12]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close browser game player"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600/90 px-3 text-xs font-semibold text-white hover:bg-red-500"
            >
              <X className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>

        <div className="relative flex-1 bg-black">
          <iframe
            key={`${browserGameUrl}-${reloadNonce}`}
            src={browserGameUrl}
            title={gameTitle}
            sandbox="allow-scripts allow-pointer-lock allow-forms"
            allow="fullscreen; gamepad; autoplay"
            className="h-full w-full border-0 bg-black"
          />
        </div>
      </div>
    </div>
  );
}

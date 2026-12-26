import { useState } from 'react';
import { MonitorSmartphone, Download, Share, Smartphone, Monitor, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'nav' | 'drawer' | 'footer';
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'nav', onAction }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onAction?.();
      }
      return;
    }
    setGuideOpen(true);
  };

  const buttonClass =
    variant === 'nav'
      ? 'hidden lg:inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-black/[0.08] bg-white/80 px-3.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/20 hover:bg-white dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]'
      : variant === 'drawer'
        ? 'flex w-full items-center justify-center gap-2 rounded-xl border border-black/[0.08] py-2.5 text-xs font-semibold text-[#1d1d1f] dark:border-white/[0.12] dark:text-[#f5f5f7]'
        : 'inline-flex h-9 items-center gap-2 rounded-full border border-black/[0.08] bg-[#f5f5f7] px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]';

  const label = isInstallable ? 'Install App' : isIOS ? 'Get Phone App' : 'Get App';

  return (
    <>
      <button
        type="button"
        data-testid={`pwa-install-btn-${variant}`}
        onClick={handleClick}
        className={buttonClass}
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <MonitorSmartphone className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install MTP Games app"
          onClick={() => setGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-black/[0.08] bg-white p-6 shadow-2xl dark:border-white/[0.12] dark:bg-[#111318]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="MTP Games app icon"
                  className="h-11 w-11 rounded-xl border border-black/10 object-cover dark:border-white/10"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-[#1d1d1f] dark:text-white">
                    Install MTP Games
                  </h3>
                  <p className="text-xs text-[#6e6e73] dark:text-[#86868b]">
                    Desktop software &amp; phone app in one click
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] text-[#6e6e73] hover:text-[#1d1d1f] dark:border-white/[0.1] dark:text-[#a1a1a6] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs leading-relaxed text-[#424245] dark:text-[#d2d2d7]">
              <div
                className={`rounded-xl border p-3.5 ${
                  !isIOS && !isAndroid
                    ? 'border-[#0071e3]/40 bg-[#0071e3]/5 dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/10'
                    : 'border-black/[0.07] bg-black/[0.02] dark:border-white/[0.08] dark:bg-white/[0.03]'
                }`}
              >
                <p className="flex items-center gap-2 font-semibold text-[#1d1d1f] dark:text-white">
                  <Monitor className="h-4 w-4 text-[#0071e3] dark:text-[#0a84ff]" />
                  <span>Windows / Mac / Linux Desktop</span>
                </p>
                <p className="mt-1">
                  Open this site in Chrome or Edge, click the <strong>Install</strong> icon in the
                  address bar (or Menu → <strong>Install MTP Games</strong>), or download the
                  desktop software kit below (includes instant Windows launcher &amp; Electron{' '}
                  <code>.exe</code> / <code>.dmg</code> / <code>.AppImage</code> builder).
                </p>
                <a
                  href="/api/desktop-app/zip"
                  download="MTP-Games-Desktop-App.zip"
                  data-testid="download-desktop-software-btn"
                  className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071e3] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#0077ed] dark:bg-[#0a84ff] dark:hover:bg-[#339aff]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Desktop Software (.zip)</span>
                </a>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  isAndroid
                    ? 'border-[#0071e3]/40 bg-[#0071e3]/5 dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/10'
                    : 'border-black/[0.07] bg-black/[0.02] dark:border-white/[0.08] dark:bg-white/[0.03]'
                }`}
              >
                <p className="flex items-center gap-2 font-semibold text-[#1d1d1f] dark:text-white">
                  <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Android Phone / Tablet</span>
                </p>
                <p className="mt-1">
                  Open in Chrome, tap the <strong>⋮</strong> menu, then tap{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  isIOS
                    ? 'border-[#0071e3]/40 bg-[#0071e3]/5 dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/10'
                    : 'border-black/[0.07] bg-black/[0.02] dark:border-white/[0.08] dark:bg-white/[0.03]'
                }`}
              >
                <p className="flex items-center gap-2 font-semibold text-[#1d1d1f] dark:text-white">
                  <Share className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <span>iPhone / iPad (Safari)</span>
                </p>
                <p className="mt-1">
                  Tap the <strong>Share</strong> button in Safari&apos;s toolbar, scroll down, and
                  tap <strong>Add to Home Screen</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-5 h-10 w-full rounded-full bg-[#1d1d1f] text-xs font-semibold text-white transition-colors hover:bg-[#323236] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}

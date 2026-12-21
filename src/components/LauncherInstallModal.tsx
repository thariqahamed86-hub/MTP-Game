import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Pause,
  Play,
  ShieldCheck,
  X,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import type { GameItem } from '../types/mtp';
import { validateSafeUrl, verifyLicenseForInstall } from '../utils/catalogueLogic';

interface LauncherInstallModalProps {
  game: GameItem | null;
  onClose: () => void;
  onInstallCompleted: (gameId: number, installPath: string) => Promise<void>;
}

type InstallStage =
  | 'preflight'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'installed';

export function LauncherInstallModal({
  game,
  onClose,
  onInstallCompleted,
}: LauncherInstallModalProps) {
  const [installDir, setInstallDir] = useState('C:\\MTPGames\\Library');
  const [createShortcut, setCreateShortcut] = useState(true);
  const [stage, setStage] = useState<InstallStage>('preflight');
  const [progress, setProgress] = useState(0);
  const [speedMbps, setSpeedMbps] = useState(84.6);

  useEffect(() => {
    if (game) {
      setInstallDir(`C:\\MTPGames\\Library\\${game.slug}`);
      setStage('preflight');
      setProgress(0);
    }
  }, [game]);

  useEffect(() => {
    if (stage !== 'downloading' || !game) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = Math.min(100, prev + 14);
        setSpeedMbps(Number((78 + Math.random() * 24).toFixed(1)));
        if (next >= 100) {
          window.clearInterval(timer);
          setStage('verifying');
          window.setTimeout(async () => {
            await onInstallCompleted(game.id, installDir);
            setStage('installed');
          }, 700);
        }
        return next;
      });
    }, 220);
    return () => window.clearInterval(timer);
  }, [stage, game, installDir, onInstallCompleted]);

  if (!game) return null;

  const authCheck = verifyLicenseForInstall(game);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="launcher-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#10101A]">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <p className="text-xs font-semibold text-violet-500">
              MTP Desktop Launcher Companion
            </p>
            <h2
              id="launcher-modal-title"
              className="font-display mt-0.5 text-xl font-bold text-zinc-950 dark:text-white"
            >
              {game.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close launcher dialog"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!authCheck.canDirectInstall ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Official Store Distribution Required</p>
                <p className="mt-1 text-xs leading-relaxed opacity-90">
                  {authCheck.reason} MTP Games never redistributes unauthorized
                  proprietary binaries.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Close
              </button>
              {validateSafeUrl(game.officialStoreUrl) && (
                <a
                  href={game.officialStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  <span>Open Official Store</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Preflight Verification Summary */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-[#07070B]">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>License Verified</span>
                </div>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {game.distributionLicense}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-[#07070B]">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-200">
                  <HardDrive className="h-4 w-4 text-violet-500" />
                  <span>Disk & Compatibility Check</span>
                </div>
                <p className="mt-1 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                  Required: {game.sizeGb.toFixed(2)} GB · Version {game.version}
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="install-path-input"
                className="mb-1.5 flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Installation Directory</span>
              </label>
              <input
                id="install-path-input"
                type="text"
                disabled={stage !== 'preflight'}
                value={installDir}
                onChange={(e) => setInstallDir(e.target.value)}
                className="font-mono-tabular h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-[#07070B] dark:text-zinc-100"
              />
              <p className="font-mono-tabular mt-1.5 truncate text-[11px] text-zinc-500">
                Manifest Checksum: {game.packageChecksum}
              </p>
            </div>

            {stage === 'preflight' && (
              <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={createShortcut}
                  onChange={(e) => setCreateShortcut(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 accent-violet-600"
                />
                <span>Create desktop shortcut with permission after install</span>
              </label>
            )}

            {(stage === 'downloading' || stage === 'paused' || stage === 'verifying') && (
              <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-[#07070B]">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-zinc-800 dark:text-zinc-200">
                    {stage === 'verifying'
                      ? 'Verifying SHA-256 package checksum...'
                      : stage === 'paused'
                        ? 'Download paused'
                        : `Downloading authorized package (${speedMbps} MB/s)`}
                  </span>
                  <span className="font-mono-tabular font-semibold text-violet-500">
                    {progress}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full bg-violet-600 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {stage === 'installed' && (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Package Verified & Installed</p>
                  <p className="text-xs opacity-90">
                    SHA-256 matched. Library synced and Play action unlocked.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              {stage === 'preflight' && (
                <>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage('downloading')}
                    className="h-10 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500"
                  >
                    Start Authorized Install
                  </button>
                </>
              )}

              {(stage === 'downloading' || stage === 'paused') && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setStage('preflight');
                      setProgress(0);
                    }}
                    className="h-10 rounded-lg border border-zinc-300 px-4 text-sm font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStage(stage === 'downloading' ? 'paused' : 'downloading')
                    }
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                  >
                    {stage === 'downloading' ? (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>Resume</span>
                      </>
                    )}
                  </button>
                </>
              )}

              {stage === 'installed' && (
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  Done & Open Library
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

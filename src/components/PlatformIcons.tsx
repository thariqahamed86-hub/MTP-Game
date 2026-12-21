import type { PlatformEcosystem } from '../utils/catalogueLogic';

interface IconProps {
  className?: string;
}

/** Crisp geometric Steam / PC emblem */
export function SteamPcIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2a10 10 0 0 0-9.96 9.1l5.35 2.21a2.84 2.84 0 0 1 1.6-.49l2.4-3.48v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.42 2.44a2.85 2.85 0 0 1-5.64.51L2.24 14.5A10 10 0 1 0 12 2Zm-3.17 15.17a2.14 2.14 0 0 1-1.22-.39l.97.4a1.57 1.57 0 1 0 1.2-2.9l-1-.42a2.14 2.14 0 0 1 2.24 2.09 2.13 2.13 0 0 1-2.19 1.22Zm6.34-5.94a2.52 2.52 0 1 0 0-5.04 2.52 2.52 0 0 0 0 5.04Zm0-4.4a1.88 1.88 0 1 1 0 3.76 1.88 1.88 0 0 1 0-3.76Z" />
    </svg>
  );
}

/** Crisp geometric PlayStation-inspired controller glyph */
export function PlayStationIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M9.6 3.5v16.1l3.1 1.1V8.4c0-.9.4-1.3 1-1.1.7.2 1 .8 1 1.7v4.9c2.2 1.1 4.1.2 4.1-2.8 0-2.8-1.1-4.3-4-5.3L9.6 3.5ZM2.5 16.5c-1 .4-1.2 1.3-.1 1.9 1.3.7 3 .9 4.7.6l1.7-.5v-2l-2.6.8c-.9.3-1.6.2-1.8-.1-.2-.3.2-.7 1.1-1l3.3-1.1v-2.1l-6.3 3.5Zm18.8-.3c-1.4-.6-3.3-.8-5.1-.3l-2.6.8v2.1l3.6-1.2c.9-.3 1.7-.2 1.9.1.2.3-.2.7-1.1 1l-4.4 1.5v2l6.8-2.3c1.6-.6 2.1-1.8.9-3.7Z" />
    </svg>
  );
}

/** Crisp geometric Xbox sphere emblem */
export function XboxIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-5.1 3.7c1.4-.9 3.2-1.5 5.1-1.5s3.7.6 5.1 1.5c-1.2.6-3.1 1.9-5.1 3.8-2-1.9-3.9-3.2-5.1-3.8Zm-2.7 6.3c0-1.9.7-3.6 1.8-5 1.3 1.2 3.1 3.2 4.5 5.1-1.9 2.2-3.4 4.4-4 6a7.8 7.8 0 0 1-2.3-6.1Zm7.8 7.8c-1.5 0-2.9-.4-4.1-1.1.7-1.7 2.2-3.8 4.1-5.6 1.9 1.8 3.4 3.9 4.1 5.6-1.2.7-2.6 1.1-4.1 1.1Zm5.5-1.7c-.6-1.6-2.1-3.8-4-6 1.4-1.9 3.2-3.9 4.5-5.1a7.8 7.8 0 0 1-.5 11.1Z" />
    </svg>
  );
}

/** Crisp geometric Nintendo Switch Joy-Con emblem */
export function NintendoIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M9.6 3H7.2A4.2 4.2 0 0 0 3 7.2v9.6A4.2 4.2 0 0 0 7.2 21h2.4a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1Zm-.8 16.2H7.2a2.4 2.4 0 0 1-2.4-2.4V7.2a2.4 2.4 0 0 1 2.4-2.4h1.6v14.4ZM7 10.6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM16.8 3h-2.4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h2.4a4.2 4.2 0 0 0 4.2-4.2V7.2A4.2 4.2 0 0 0 16.8 3Zm.2 12.6a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Z" />
    </svg>
  );
}

/** Crisp Mobile icon */
export function MobilePlatformIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="7" y="2.5" width="10" height="19" rx="2" />
      <line x1="11" y1="18" x2="13" y2="18" />
    </svg>
  );
}

export function PlatformBadgeRow({
  platforms,
  compact = false,
}: {
  platforms: string[];
  compact?: boolean;
}) {
  const lower = platforms.map((p) => p.toLowerCase());
  const hasPc = lower.some((p) => p.includes('windows') || p.includes('linux') || p.includes('mac'));
  const hasPs = lower.some((p) => p.includes('playstation'));
  const hasXbox = lower.some((p) => p.includes('xbox'));
  const hasNintendo = lower.some((p) => p.includes('nintendo') || p.includes('switch'));
  const hasMobile = lower.some((p) => p.includes('android') || p.includes('ios') || p.includes('mobile'));

  const iconSize = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';

  return (
    <span
      className="inline-flex items-center gap-1.5 text-zinc-400 dark:text-zinc-500"
      aria-label={`Available on ${platforms.join(', ')}`}
    >
      {hasPc && (
        <span title="PC / Steam" className="transition-colors group-hover:text-sky-400">
          <SteamPcIcon className={iconSize} />
        </span>
      )}
      {hasPs && (
        <span title="PlayStation" className="transition-colors group-hover:text-blue-400">
          <PlayStationIcon className={iconSize} />
        </span>
      )}
      {hasXbox && (
        <span title="Xbox" className="transition-colors group-hover:text-emerald-400">
          <XboxIcon className={iconSize} />
        </span>
      )}
      {hasNintendo && (
        <span title="Nintendo Switch" className="transition-colors group-hover:text-rose-400">
          <NintendoIcon className={iconSize} />
        </span>
      )}
      {hasMobile && !hasPs && !hasXbox && !hasNintendo && (
        <span title="Mobile" className="transition-colors group-hover:text-violet-400">
          <MobilePlatformIcon className={iconSize} />
        </span>
      )}
    </span>
  );
}

export const ECOSYSTEM_METADATA: Array<{
  id: PlatformEcosystem;
  label: string;
  shortLabel: string;
  subtitle: string;
  accentClass: string;
  activeRingClass: string;
  dotColor: string;
}> = [
  {
    id: 'All',
    label: 'All Ecosystems',
    shortLabel: 'All',
    subtitle: 'Unified Global Store',
    accentClass: 'text-violet-500 dark:text-violet-400',
    activeRingClass: 'border-violet-500 bg-violet-500/[0.08] dark:bg-violet-500/[0.14]',
    dotColor: '#8B5CF6',
  },
  {
    id: 'PC',
    label: 'PC / Steam',
    shortLabel: 'Steam · PC',
    subtitle: 'Windows · Linux · macOS',
    accentClass: 'text-sky-500 dark:text-sky-400',
    activeRingClass: 'border-sky-500 bg-sky-500/[0.08] dark:bg-sky-500/[0.14]',
    dotColor: '#38BDF8',
  },
  {
    id: 'PlayStation',
    label: 'PlayStation',
    shortLabel: 'PlayStation',
    subtitle: 'PS5 · PS4 Classics',
    accentClass: 'text-blue-600 dark:text-blue-400',
    activeRingClass: 'border-blue-500 bg-blue-500/[0.08] dark:bg-blue-500/[0.14]',
    dotColor: '#3B82F6',
  },
  {
    id: 'Xbox',
    label: 'Xbox',
    shortLabel: 'Xbox',
    subtitle: 'Series X|S · Game Pass',
    accentClass: 'text-emerald-600 dark:text-emerald-400',
    activeRingClass: 'border-emerald-500 bg-emerald-500/[0.08] dark:bg-emerald-500/[0.14]',
    dotColor: '#10B981',
  },
  {
    id: 'Nintendo',
    label: 'Nintendo',
    shortLabel: 'Nintendo',
    subtitle: 'Switch · Handheld Icons',
    accentClass: 'text-rose-600 dark:text-rose-400',
    activeRingClass: 'border-rose-500 bg-rose-500/[0.08] dark:bg-rose-500/[0.14]',
    dotColor: '#F43F5E',
  },
];

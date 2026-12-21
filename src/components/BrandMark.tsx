import { useEffect, useMemo, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { getHighResImageChain, type MediaImageVariant } from '../utils/mediaHelpers';

export const MTP_LOGO_SRC =
  '/assets/aistudio/7610bf78-35ed-427a-b164-e57104b23fcf_48c35bc6.jpg';

export function MtpLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black ring-1 ring-violet-500/45 shadow-[0_0_16px_-4px_rgba(124,58,237,0.65)] ${className}`}
    >
      <img
        src={MTP_LOGO_SRC}
        alt="MTP Games emblem"
        className="h-full w-full scale-110 object-cover"
      />
    </span>
  );
}

interface ResilientImageProps {
  src: string;
  fallbackSrc?: string;
  alt: string;
  variant?: MediaImageVariant;
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  onAllFailed?: () => void;
  onResolvedDimensions?: (width: number, height: number) => void;
}

export function ResilientImage({
  src,
  fallbackSrc,
  alt,
  variant = 'card',
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  onAllFailed,
  onResolvedDimensions,
}: ResilientImageProps) {
  const candidates = useMemo(() => {
    const primaryChain = getHighResImageChain(src, variant);
    if (!fallbackSrc) return primaryChain;
    const secondaryChain = getHighResImageChain(fallbackSrc, variant);
    const merged = [...primaryChain];
    for (const u of secondaryChain) {
      if (!merged.includes(u)) merged.push(u);
    }
    return merged;
  }, [src, fallbackSrc, variant]);

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [src, fallbackSrc, variant]);

  const activeUrl = candidates[idx];
  if (!activeUrl) return null;

  return (
    <img
      src={activeUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      loading={loading}
      fetchPriority={fetchPriority}
      onLoad={(e) => {
        if (onResolvedDimensions) {
          onResolvedDimensions(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
        }
      }}
      onError={() => {
        if (idx + 1 < candidates.length) {
          setIdx((prev) => prev + 1);
        } else {
          onAllFailed?.();
        }
      }}
      className={className}
    />
  );
}

const GENRE_PALETTES: Record<string, { bg: string; accent: string; pattern: string }> = {
  Action: { bg: 'from-[#0C0B16] via-[#151226] to-violet-950/80', accent: '#8B5CF6', pattern: 'M0 24 L40 0 L80 24' },
  RPG: { bg: 'from-[#0D0A18] via-violet-950/70 to-zinc-950', accent: '#A78BFA', pattern: 'M40 4 L72 36 L40 68 L8 36 Z' },
  Racing: { bg: 'from-slate-950 via-[#131124] to-indigo-950/75', accent: '#818CF8', pattern: 'M0 40 L80 12 M0 56 L80 28' },
  Shooting: { bg: 'from-zinc-950 via-[#151226] to-violet-950/60', accent: '#7C3AED', pattern: 'M40 8 V72 M8 40 H72' },
  Strategy: { bg: 'from-slate-950 via-[#141326] to-purple-950/65', accent: '#C084FC', pattern: 'M12 12 H68 V68 H12 Z' },
  Simulation: { bg: 'from-zinc-950 via-slate-900 to-indigo-950/65', accent: '#60A5FA', pattern: 'M8 40 A32 32 0 1 0 72 40 A32 32 0 1 0 8 40' },
  Sports: { bg: 'from-zinc-950 via-emerald-950/45 to-[#121022]', accent: '#34D399', pattern: 'M0 40 H80 M40 0 V80' },
  Survival: { bg: 'from-[#0E0B18] via-zinc-900 to-violet-950/60', accent: '#8B5CF6', pattern: 'M10 66 L40 14 L70 66 Z' },
  Horror: { bg: 'from-neutral-950 via-[#160B18] to-rose-950/65', accent: '#F43F5E', pattern: 'M16 16 L64 64 M64 16 L16 64' },
  Indie: { bg: 'from-[#100E1C] via-zinc-900 to-violet-950/55', accent: '#A78BFA', pattern: 'M20 20 H60 V60 H20 Z' },
  'Open World': { bg: 'from-[#0D0B18] via-violet-950/60 to-zinc-950', accent: '#8B5CF6', pattern: 'M4 58 Q40 16 76 58' },
  Multiplayer: { bg: 'from-slate-950 via-[#141126] to-violet-950/70', accent: '#7C3AED', pattern: 'M20 40 A20 20 0 1 0 60 40' },
  Adventure: { bg: 'from-[#0E0B1A] via-indigo-950/55 to-slate-950', accent: '#A78BFA', pattern: 'M12 62 L40 18 L68 62' },
  Puzzle: { bg: 'from-zinc-950 via-slate-900 to-indigo-950/60', accent: '#818CF8', pattern: 'M16 16 H40 V40 H16 Z M40 40 H64 V64 H40 Z' },
  Arcade: { bg: 'from-zinc-950 via-[#151126] to-violet-950/70', accent: '#8B5CF6', pattern: 'M12 40 L40 12 L68 40 L40 68 Z' },
  Casual: { bg: 'from-[#0F101E] via-zinc-900 to-teal-950/50', accent: '#2DD4BF', pattern: 'M16 40 C28 16 52 64 64 40' },
  Educational: { bg: 'from-slate-950 via-[#131426] to-sky-950/60', accent: '#60A5FA', pattern: 'M12 20 H68 M12 40 H68 M12 60 H48' },
};

interface GameArtworkProps {
  src: string;
  fallbackSrc?: string;
  title: string;
  genre: string;
  aspectClass?: string;
  className?: string;
  usePhotographic?: boolean;
  variant?: MediaImageVariant;
}

export function GameArtwork({
  src,
  fallbackSrc,
  title,
  genre,
  aspectClass = 'aspect-[4/3]',
  className = '',
  usePhotographic = true,
  variant = 'card',
}: GameArtworkProps) {
  const [failed, setFailed] = useState(false);
  const palette = GENRE_PALETTES[genre] || GENRE_PALETTES.Action;

  useEffect(() => {
    setFailed(false);
  }, [src, fallbackSrc]);

  const showImg = usePhotographic && Boolean(src) && !failed;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette.bg} ${aspectClass} ${className}`}
    >
      {showImg ? (
        <ResilientImage
          src={src}
          fallbackSrc={fallbackSrc}
          alt={title}
          variant={variant}
          onAllFailed={() => setFailed(true)}
          className="h-full w-full object-cover contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out group-hover:scale-[1.035]"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-4">
          <svg
            viewBox="0 0 80 80"
            className="absolute right-3 top-3 h-20 w-20 opacity-20"
            fill="none"
            aria-hidden="true"
          >
            <path d={palette.pattern} stroke={palette.accent} strokeWidth="2.5" />
          </svg>
          <div className="relative z-10 flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-zinc-300">
            <Gamepad2 className="h-3.5 w-3.5 text-violet-400" />
            <span>{genre}</span>
          </div>
          <div className="relative z-10">
            <p className="font-display line-clamp-2 text-base font-bold leading-snug text-white">
              {title}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

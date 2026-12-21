import { Heart, Play } from 'lucide-react';
import { GameArtwork } from './BrandMark';
import { PlatformBadgeRow } from './PlatformIcons';
import { useCurrency } from '../context/CurrencyContext';
import { formatGamePrice, formatOriginalGamePrice } from '../utils/catalogueLogic';
import type { GameItem } from '../types/mtp';

interface GameCardProps {
  game: GameItem;
  onSelect: (game: GameItem) => void;
  wishlisted?: boolean;
  onToggleWishlist?: (gameId: number) => void;
  usePhotographic?: boolean;
  compact?: boolean;
  className?: string;
}

export function GameCard({
  game,
  onSelect,
  wishlisted = false,
  onToggleWishlist,
  usePhotographic = true,
  compact = false,
  className = '',
}: GameCardProps) {
  const { currency } = useCurrency();
  const priceLabel = formatGamePrice(game.priceCents, game.discountPercent, game.isFree, currency);
  const originalLabel = formatOriginalGamePrice(
    game.priceCents,
    game.discountPercent,
    game.isFree,
    currency,
  );
  const hasTrailers = (game.trailers?.length || 0) > 0;

  return (
    <article
      className={`luxury-surface group flex flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white transition-all duration-200 ease-out hover:-translate-y-1 hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#111318] dark:hover:border-white/[0.2] dark:hover:bg-[#161921] ${className}`}
    >
      <div className="relative overflow-hidden bg-black">
        <button
          type="button"
          onClick={() => onSelect(game)}
          className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff]"
        >
          <GameArtwork
            src={game.coverArt}
            fallbackSrc={game.heroBanner}
            title={game.title}
            genre={game.genre}
            aspectClass="aspect-[16/9]"
            usePhotographic={usePhotographic}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-80 transition-opacity duration-200 group-hover:opacity-100"
          />
          {hasTrailers && !compact && (
            <span
              aria-hidden="true"
              className="luxury-glass pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white/95"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              <span>Trailer</span>
            </span>
          )}
        </button>

        {onToggleWishlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(game.id);
            }}
            aria-label={
              wishlisted
                ? `Remove ${game.title} from wishlist`
                : `Add ${game.title} to wishlist`
            }
            className={`luxury-glass absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-150 ${
              wishlisted
                ? 'border-[#0a84ff] bg-[#0a84ff] text-white shadow-md'
                : 'border-white/20 bg-black/45 text-white/90 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-black/75'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${wishlisted ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Luxury Apple-Style Content & Tabular Pricing Footer */}
      <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-3.5' : 'p-4'}`}>
        <div>
          {!compact && (
            <p className="truncate text-[11px] font-medium text-[#6e6e73] dark:text-[#86868b]">
              {game.genre} · {game.developer}
            </p>
          )}
          <button
            type="button"
            onClick={() => onSelect(game)}
            className={`${compact ? '' : 'mt-1'} block w-full text-left focus-visible:outline-none focus-visible:underline`}
          >
            <h3
              className={`font-display line-clamp-1 font-semibold tracking-tight text-[#1d1d1f] transition-colors group-hover:text-[#0071e3] dark:text-[#f5f5f7] dark:group-hover:text-white ${
                compact ? 'text-[14px]' : 'text-[15px]'
              }`}
            >
              {game.title}
            </h3>
          </button>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-black/[0.05] pt-3 dark:border-white/[0.06]">
          <PlatformBadgeRow platforms={game.platforms} compact />

          <div className="flex shrink-0 items-baseline gap-1.5 font-mono-tabular text-xs">
            {originalLabel && game.discountPercent > 0 && (
              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                -{game.discountPercent}%
              </span>
            )}
            {originalLabel && game.discountPercent > 0 && (
              <span className="text-[11px] text-[#86868b] line-through">
                {originalLabel}
              </span>
            )}
            <span
              className={`font-semibold ${
                game.isFree
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-[#1d1d1f] dark:text-white'
              }`}
            >
              {priceLabel}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

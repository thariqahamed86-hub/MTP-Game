import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ResilientImage } from './BrandMark';
import { HeroTrailerBackdrop } from './HeroTrailerBackdrop';
import { StoreSubNav } from './StoreSubNav';
import { MtpBrandAnimation } from './MtpBrandAnimation';
import { PlatformBadgeRow } from './PlatformIcons';
import { useCurrency } from '../context/CurrencyContext';
import {
  FEATURED_HERO_LIMIT,
  formatGamePrice,
  formatOriginalGamePrice,
  getFinalInrAmount,
  getReviewSummaryLabel,
  rankFeaturedHeroGames,
} from '../utils/catalogueLogic';
import {
  dedupeMediaUrls,
  getHeroSlideAdvanceMs,
  isGenericPlaceholderAsset,
  isLowResSteamMoviePoster,
  pickBestAutoplayTrailer,
} from '../utils/mediaHelpers';
import {
  getPlayableBrowserButtonLabel,
  isPlayableBrowserGame,
} from '../utils/animeGameEngine';
import type { GameItem, GamingEventItem, NewsArticleItem } from '../types/mtp';
import type { AppRoute } from './TopNav';

type DiscoveryTab = 'new-releases' | 'top-sellers' | 'upcoming' | 'specials' | 'trending-free';

interface HomeViewProps {
  games: GameItem[];
  news: NewsArticleItem[];
  events: GamingEventItem[];
  wishlistIds: number[];
  libraryCount?: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSelectGame: (game: GameItem, preferTrailer?: boolean) => void;
  onPlayBrowserGame?: (game: GameItem) => void;
  onToggleWishlist: (gameId: number) => void;
  onNavigate: (route: AppRoute, presetFilter?: string) => void;
  onQuickSearch: (query: string) => void;
}

const CATEGORY_TILES = [
  { genre: 'Action', label: 'Action', tint: 'from-black/85 via-black/35 to-rose-950/35' },
  { genre: 'RPG', label: 'Role-Playing', tint: 'from-black/85 via-black/35 to-amber-950/35' },
  { genre: 'Open World', label: 'Open World', tint: 'from-black/85 via-black/35 to-emerald-950/35' },
  { genre: 'Shooting', label: 'Shooters', tint: 'from-black/85 via-black/35 to-sky-950/35' },
  { genre: 'Strategy', label: 'Strategy', tint: 'from-black/85 via-black/35 to-indigo-950/35' },
  { genre: 'Survival', label: 'Survival', tint: 'from-black/85 via-black/35 to-teal-950/35' },
  { genre: 'Racing', label: 'Racing', tint: 'from-black/85 via-black/35 to-blue-950/35' },
  { genre: 'Multiplayer', label: 'Multiplayer', tint: 'from-black/85 via-black/35 to-violet-950/35' },
  { genre: 'Horror', label: 'Horror', tint: 'from-black/90 via-black/45 to-red-950/40' },
  { genre: 'Indie', label: 'Indie', tint: 'from-black/85 via-black/35 to-slate-900/45' },
];

function LuxuryPriceDisplay({
  priceCents,
  discountPercent,
  isFree,
  currency,
  size = 'sm',
}: {
  priceCents: number;
  discountPercent: number;
  isFree: boolean;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';
  size?: 'xs' | 'sm' | 'md';
}) {
  const priceLabel = formatGamePrice(priceCents, discountPercent, isFree, currency);
  const originalLabel = formatOriginalGamePrice(priceCents, discountPercent, isFree, currency);

  const textClass = size === 'md' ? 'text-base' : size === 'xs' ? 'text-xs' : 'text-sm';

  return (
    <div className="inline-flex shrink-0 items-baseline gap-1.5 font-mono-tabular leading-none">
      {originalLabel && discountPercent > 0 && (
        <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
          -{discountPercent}%
        </span>
      )}
      {originalLabel && discountPercent > 0 && (
        <span className="text-[11px] text-[#86868b] line-through">{originalLabel}</span>
      )}
      <span
        className={`font-semibold tracking-tight ${textClass} ${
          isFree
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-[#1d1d1f] dark:text-white'
        }`}
      >
        {priceLabel}
      </span>
    </div>
  );
}

export function HomeView({
  games,
  wishlistIds,
  libraryCount = 0,
  theme,
  onToggleTheme,
  onSelectGame,
  onPlayBrowserGame,
  onNavigate,
  onQuickSearch,
}: HomeViewProps) {
  const { currency } = useCurrency();

  const [heroIdx, setHeroIdx] = useState(0);
  const [showBrandReel, setShowBrandReel] = useState(false);
  const [heroHoverShot, setHeroHoverShot] = useState<string | null>(null);
  const [heroTrailerMuted, setHeroTrailerMuted] = useState(true);
  const [heroTrailerPaused, setHeroTrailerPaused] = useState(false);
  const [heroTrailerPlaying, setHeroTrailerPlaying] = useState(false);
  const [categoryPage, setCategoryPage] = useState(0);
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('new-releases');
  const [inspectedId, setInspectedId] = useState<number | null>(null);
  const [under500Page, setUnder500Page] = useState(0);

  const featuredGames = useMemo(
    () => rankFeaturedHeroGames(games).slice(0, FEATURED_HERO_LIMIT),
    [games],
  );

  const activeHeroGame = featuredGames[heroIdx % Math.max(1, featuredGames.length)] ?? null;
  const activeHeroTrailer = useMemo(
    () => pickBestAutoplayTrailer(activeHeroGame?.trailers),
    [activeHeroGame],
  );

  useEffect(() => {
    setHeroHoverShot(null);
    setHeroTrailerPlaying(false);
  }, [heroIdx, showBrandReel]);

  useEffect(() => {
    if (showBrandReel || featuredGames.length <= 1) return;
    const delayMs = getHeroSlideAdvanceMs(
      Boolean(activeHeroTrailer && heroTrailerPlaying),
      heroTrailerPaused,
    );
    if (!delayMs) return;
    const t = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % featuredGames.length);
    }, delayMs);
    return () => window.clearInterval(t);
  }, [showBrandReel, featuredGames.length, activeHeroTrailer, heroTrailerPlaying, heroTrailerPaused]);

  const heroThumbs = useMemo(() => {
    if (!activeHeroGame) return [];
    const trailerPosters = (activeHeroGame.trailers || [])
      .map((tr) => tr.poster)
      .filter((p): p is string => Boolean(p) && !isLowResSteamMoviePoster(p));
    const urls = dedupeMediaUrls([
      ...activeHeroGame.screenshots,
      ...trailerPosters,
      activeHeroGame.heroBanner,
      activeHeroGame.coverArt,
    ]).filter((u) => !isGenericPlaceholderAsset(u));
    return urls.slice(0, 4);
  }, [activeHeroGame]);

  const spotlightDeals = useMemo(() => {
    const discounted = [...games]
      .filter((g) => !g.isFree && g.discountPercent > 0 && !isGenericPlaceholderAsset(g.coverArt))
      .sort((a, b) => b.discountPercent - a.discountPercent || b.downloadCount - a.downloadCount);
    const fallback = [...games].filter((g) => !isGenericPlaceholderAsset(g.coverArt));
    const pool = discounted.length >= 3 ? discounted : [...discounted, ...fallback];
    return pool.slice(0, 3).map((game, idx) => ({
      game,
      dealTitle:
        idx === 0 ? 'Midweek Spotlight' : idx === 1 ? 'Publisher Showcase' : 'Featured Offer',
      dealSubtitle:
        idx === 0
          ? 'Curated limited-time savings'
          : idx === 1
            ? `${game.publisher} edition`
            : 'Daily editorial pick',
    }));
  }, [games]);

  const visibleCategories = useMemo(() => {
    const start = categoryPage * 5;
    return CATEGORY_TILES.slice(start, start + 5).map((cat) => {
      const match =
        games.find(
          (g) =>
            g.genre.toLowerCase() === cat.genre.toLowerCase() &&
            !isGenericPlaceholderAsset(g.coverArt),
        ) || games[0];
      return {
        ...cat,
        backdrop: match?.coverArt || '',
      };
    });
  }, [categoryPage, games]);

  const tabGames = useMemo(() => {
    const pool = [...games].filter((g) => !isGenericPlaceholderAsset(g.coverArt));
    const list = pool.length >= 8 ? pool : [...games];
    switch (activeTab) {
      case 'top-sellers':
        return list.sort((a, b) => b.downloadCount - a.downloadCount).slice(0, 8);
      case 'upcoming': {
        const up = list.filter((g) => g.isUpcoming);
        return (up.length >= 5 ? up : list.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))).slice(0, 8);
      }
      case 'specials':
        return list
          .filter((g) => !g.isFree && g.discountPercent > 0)
          .sort((a, b) => b.discountPercent - a.discountPercent || b.downloadCount - a.downloadCount)
          .slice(0, 8);
      case 'trending-free':
        return list
          .filter((g) => g.isFree || g.isOpenSource)
          .sort((a, b) => b.downloadCount - a.downloadCount)
          .slice(0, 8);
      case 'new-releases':
      default:
        return list
          .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.rating - a.rating)
          .slice(0, 8);
    }
  }, [games, activeTab]);

  const inspectedGame = tabGames.find((g) => g.id === inspectedId) || tabGames[0] || null;

  const inspectedShots = useMemo(() => {
    if (!inspectedGame) return [];
    const raw = dedupeMediaUrls([
      ...inspectedGame.screenshots,
      inspectedGame.heroBanner,
      inspectedGame.coverArt,
    ]).filter((u) => !isGenericPlaceholderAsset(u));
    return (raw.length ? raw : [inspectedGame.coverArt]).slice(0, 3);
  }, [inspectedGame]);

  const inspectedMetaTags = useMemo(() => {
    if (!inspectedGame) return [];
    return Array.from(
      new Map(
        [inspectedGame.genre, ...inspectedGame.tags]
          .filter(Boolean)
          .map((t) => [t.toLowerCase(), t]),
      ).values(),
    ).slice(0, 5);
  }, [inspectedGame]);

  const competitiveGames = useMemo(() => {
    const matched = games.filter(
      (g) =>
        !isGenericPlaceholderAsset(g.coverArt) &&
        (g.genre === 'Shooting' ||
          g.tags.some((t) => /pvp|competitive|fps|esports|shooter|tactical/i.test(t))),
    );
    return (matched.length >= 4 ? matched : games).slice(0, 4);
  }, [games]);

  const coopGames = useMemo(() => {
    const usedIds = new Set(competitiveGames.map((g) => g.id));
    const matched = games.filter(
      (g) =>
        !usedIds.has(g.id) &&
        !isGenericPlaceholderAsset(g.coverArt) &&
        (g.genre === 'Multiplayer' ||
          g.tags.some((t) => /co-op|multiplayer|survival|open world|online/i.test(t))),
    );
    return (matched.length >= 4 ? matched : games.slice(4)).slice(0, 4);
  }, [games, competitiveGames]);

  const under500Games = useMemo(() => {
    const pool = games
      .filter((g) => {
        if (g.isFree || isGenericPlaceholderAsset(g.coverArt)) return false;
        const inr = getFinalInrAmount(g.priceCents, g.discountPercent, g.isFree);
        return inr > 0 && inr <= 500;
      })
      .sort((a, b) => b.discountPercent - a.discountPercent || b.rating - a.rating);
    if (pool.length >= 5) return pool.slice(0, 15);
    return [...games]
      .filter((g) => !g.isFree && !isGenericPlaceholderAsset(g.coverArt))
      .sort(
        (a, b) =>
          getFinalInrAmount(a.priceCents, a.discountPercent, a.isFree) -
          getFinalInrAmount(b.priceCents, b.discountPercent, b.isFree),
      )
      .slice(0, 10);
  }, [games]);

  const under500Pages = Math.max(1, Math.ceil(under500Games.length / 5));
  const safeUnder500Page = under500Page % under500Pages;
  const visibleUnder500 = under500Games.slice(safeUnder500Page * 5, safeUnder500Page * 5 + 5);

  const publisherShowcase = useMemo(() => {
    const seen = new Set<string>();
    const picked: GameItem[] = [];
    for (const g of games) {
      if (isGenericPlaceholderAsset(g.coverArt)) continue;
      const pubKey = g.publisher.toLowerCase();
      if (seen.has(pubKey)) continue;
      seen.add(pubKey);
      picked.push(g);
      if (picked.length >= 5) break;
    }
    return picked;
  }, [games]);

  const firstTrailerGame = featuredGames.find((g) => (g.trailers?.length || 0) > 0) || games[0];
  const heroReviewSummary = activeHeroGame
    ? getReviewSummaryLabel(activeHeroGame.rating, activeHeroGame.reviewCount)
    : null;
  const heroUniqueTags = activeHeroGame
    ? Array.from(
        new Map(
          [activeHeroGame.genre, ...activeHeroGame.tags]
            .filter(Boolean)
            .map((t) => [t.toLowerCase(), t]),
        ).values(),
      ).slice(0, 3)
    : [];

  return (
    <div className="mx-auto max-w-[1320px] space-y-14 px-4 py-6 sm:px-6 lg:px-8">
      {/* Floating Apple-Style Frosted Glass Command Bar */}
      <StoreSubNav
        onNavigate={onNavigate}
        onQuickSearch={onQuickSearch}
        wishlistCount={wishlistIds.length}
        libraryCount={libraryCount}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      {/* SECTION 1: FEATURED & RECOMMENDED FLAGSHIP SHOWCASE */}
      <section aria-labelledby="featured-recommended-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="featured-recommended-heading"
              className="font-display text-2xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-[28px] dark:text-[#f5f5f7]"
            >
              Featured &amp; Recommended
            </h2>
            <p className="mt-0.5 text-sm text-[#6e6e73] dark:text-[#86868b]">
              Hand-picked flagship releases across PC, PlayStation, Xbox, and Nintendo Switch
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!showBrandReel && featuredGames.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIdx((prev) => (prev - 1 + featuredGames.length) % featuredGames.length)
                  }
                  aria-label="Previous featured game"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.12]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroIdx((prev) => (prev + 1) % featuredGames.length)}
                  aria-label="Next featured game"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.12]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowBrandReel((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-all duration-150 ${
                showBrandReel
                  ? 'bg-[#0071e3] text-white dark:bg-[#0a84ff]'
                  : 'border border-black/[0.08] bg-white text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.12]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{showBrandReel ? 'Back to Featured' : 'MTP Showcase Reel'}</span>
            </button>
          </div>
        </div>

        {showBrandReel || !activeHeroGame ? (
          <div className="luxury-surface overflow-hidden rounded-[24px] border border-black/[0.08] bg-[#050507] dark:border-white/[0.1] min-h-[430px] lg:min-h-[470px]">
            <MtpBrandAnimation
              totalGames={games.length}
              onExploreStore={() => onNavigate('store', 'all')}
              onWatchFeaturedTrailer={
                firstTrailerGame ? () => onSelectGame(firstTrailerGame, true) : undefined
              }
            />
          </div>
        ) : (
          <div
            data-testid="featured-hero-split"
            className="luxury-surface grid grid-cols-1 overflow-hidden rounded-[24px] border border-black/[0.07] bg-white lg:grid-cols-12 dark:border-white/[0.1] dark:bg-[#101218]"
          >
            {/* Left 8 cols: Full-Bleed Cinematic 4K Stage with Clean Auto-Playing Official Trailer */}
            <div className="group relative aspect-[16/9] w-full overflow-hidden bg-black lg:col-span-8 lg:aspect-auto lg:min-h-[470px]">
              <button
                type="button"
                onClick={() => onSelectGame(activeHeroGame, Boolean(activeHeroTrailer))}
                aria-label={`Open ${activeHeroGame.title} page`}
                className="relative block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0a84ff]"
              >
                <ResilientImage
                  key={`${activeHeroGame.id}-${heroHoverShot || 'hero'}`}
                  src={heroHoverShot || activeHeroGame.heroBanner || activeHeroGame.coverArt}
                  fallbackSrc={activeHeroGame.screenshots[0] || activeHeroGame.coverArt}
                  alt={activeHeroGame.title}
                  variant={heroHoverShot ? 'screenshot' : 'hero'}
                  loading="eager"
                  fetchPriority="high"
                  className="absolute inset-0 h-full w-full object-cover contrast-[1.02] saturate-[1.05] transition-transform duration-700 ease-out group-hover:scale-[1.025]"
                />
                {activeHeroTrailer && (
                  <HeroTrailerBackdrop
                    trailer={activeHeroTrailer}
                    active={!showBrandReel}
                    muted={heroTrailerMuted}
                    paused={heroTrailerPaused}
                    suppressed={Boolean(heroHoverShot)}
                    onVideoReadyChange={setHeroTrailerPlaying}
                    onEnded={() => {
                      if (!heroTrailerPaused && featuredGames.length > 1) {
                        setHeroIdx((prev) => (prev + 1) % featuredGames.length);
                      }
                    }}
                  />
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
              </button>

              {isPlayableBrowserGame(activeHeroGame.slug, activeHeroGame.browserGameUrl) && onPlayBrowserGame ? (
                <button
                  type="button"
                  onClick={() => onPlayBrowserGame(activeHeroGame)}
                  className="luxury-glass absolute bottom-4 left-4 z-10 inline-flex items-center gap-2 rounded-full border border-teal-300/40 bg-teal-600/90 px-4 py-1.5 text-xs font-bold text-white shadow-lg transition-colors hover:bg-teal-500"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{getPlayableBrowserButtonLabel(activeHeroGame.slug, activeHeroGame.browserGameUrl)}</span>
                </button>
              ) : activeHeroTrailer ? (
                <div className="absolute inset-x-4 bottom-4 z-10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectGame(activeHeroGame, true)}
                    className="luxury-glass inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/65 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-black/90"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Watch Official Trailer</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHeroTrailerPaused((p) => !p)}
                        aria-label={heroTrailerPaused ? 'Resume auto-playing trailer' : 'Pause auto-playing trailer'}
                        data-testid="hero-trailer-toggle-play"
                        className="luxury-glass flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white transition-colors hover:bg-black/90"
                      >
                        {heroTrailerPaused ? (
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroTrailerMuted((m) => !m)}
                        aria-label={heroTrailerMuted ? 'Unmute trailer preview' : 'Mute trailer preview'}
                        data-testid="hero-trailer-toggle-mute"
                        className="luxury-glass flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white transition-colors hover:bg-black/90"
                      >
                        {heroTrailerMuted ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                </div>
              ) : null}
            </div>

            {/* Right 4 cols: Machined Titanium Editorial Panel + 2x2 Hover Gallery */}
            <div className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-4 dark:bg-gradient-to-b dark:from-[#12141b] dark:to-[#0c0e13]">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#0071e3] dark:text-[#0a84ff]">
                    {activeHeroGame.isUpcoming ? 'Coming Soon' : 'Now Available'} ·{' '}
                    {activeHeroGame.developer}
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectGame(activeHeroGame)}
                    className="mt-1.5 text-left focus-visible:outline-none focus-visible:underline"
                  >
                    <h1 className="font-display line-clamp-2 text-2xl font-bold leading-[1.12] text-[#1d1d1f] transition-colors hover:text-[#0071e3] sm:text-[28px] dark:text-white dark:hover:text-[#0a84ff]">
                      {activeHeroGame.title}
                    </h1>
                  </button>
                  {heroReviewSummary && (
                    <p className="mt-2 text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
                      <span className="font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                        {heroReviewSummary.label}
                      </span>{' '}
                      · {activeHeroGame.reviewCount.toLocaleString()} player reviews
                    </p>
                  )}
                </div>

                {/* Concentric 2x2 Interactive Screenshot Hover Grid */}
                <div
                  data-testid="hero-screenshot-previews"
                  className="grid grid-cols-2 gap-2.5"
                  onMouseLeave={() => setHeroHoverShot(null)}
                >
                  {heroThumbs.map((shotUrl, idx) => {
                    const activeShot = heroHoverShot === shotUrl;
                    return (
                      <button
                        key={`${shotUrl}-${idx}`}
                        type="button"
                        onMouseEnter={() => setHeroHoverShot(shotUrl)}
                        onFocus={() => setHeroHoverShot(shotUrl)}
                        onClick={() => onSelectGame(activeHeroGame)}
                        aria-label={`Preview ${activeHeroGame.title} screenshot ${idx + 1}`}
                        className={`overflow-hidden rounded-xl border bg-black transition-all duration-150 ${
                          activeShot
                            ? 'border-[#0a84ff] ring-2 ring-[#0a84ff]/40 opacity-100'
                            : 'border-black/[0.08] opacity-85 hover:opacity-100 dark:border-white/[0.1]'
                        }`}
                      >
                        <ResilientImage
                          src={shotUrl}
                          fallbackSrc={activeHeroGame.coverArt}
                          alt=""
                          variant="screenshot"
                          loading="eager"
                          className="aspect-[16/9] w-full object-cover contrast-[1.02] saturate-[1.04]"
                        />
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-[#6e6e73] dark:text-[#86868b]">
                  {heroUniqueTags.join(' · ')}
                </p>
              </div>

              <div className="mt-5 space-y-4 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <PlatformBadgeRow platforms={activeHeroGame.platforms} compact />
                  <LuxuryPriceDisplay
                    priceCents={activeHeroGame.priceCents}
                    discountPercent={activeHeroGame.discountPercent}
                    isFree={activeHeroGame.isFree}
                    currency={currency}
                    size="md"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isPlayableBrowserGame(activeHeroGame.slug, activeHeroGame.browserGameUrl) && onPlayBrowserGame && (
                    <button
                      type="button"
                      onClick={() => onPlayBrowserGame(activeHeroGame)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-rose-600 px-4 text-xs font-bold text-white transition-colors hover:bg-rose-500"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Play Now</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectGame(activeHeroGame)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[#1d1d1f] px-5 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#323236] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
                  >
                    <span>Explore Title</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Minimal Apple Carousel Pagination Indicators */}
        {!showBrandReel && featuredGames.length > 1 && (
          <div className="flex items-center justify-center gap-2 pt-1">
            {featuredGames.map((g, idx) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setHeroIdx(idx)}
                aria-label={`Show featured game ${idx + 1}: ${g.title}`}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === heroIdx
                    ? 'w-7 bg-[#1d1d1f] dark:bg-white'
                    : 'w-2 bg-black/20 hover:bg-black/40 dark:bg-white/20 dark:hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        )}
      </section>

      {/* SECTION 2: CURATED OFFERS (3-Column Flagship Spotlight) */}
      <section aria-labelledby="discounts-events-heading" className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="discounts-events-heading"
              className="font-display text-2xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-[26px] dark:text-[#f5f5f7]"
            >
              Curated Offers
            </h2>
            <p className="mt-0.5 text-sm text-[#6e6e73] dark:text-[#86868b]">
              Verified publisher discounts in Indian Rupees and global currencies
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('store', 'specials')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] transition-colors hover:underline dark:text-[#0a84ff]"
          >
            <span>See all offers</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {spotlightDeals.map(({ game, dealTitle, dealSubtitle }) => (
            <article
              key={game.id}
              className="luxury-surface group flex flex-col overflow-hidden rounded-[20px] border border-black/[0.06] bg-white transition-all duration-200 ease-out hover:-translate-y-1 hover:border-black/[0.15] dark:border-white/[0.08] dark:bg-[#111318] dark:hover:border-white/[0.2]"
            >
              <button
                type="button"
                onClick={() => onSelectGame(game)}
                className="relative aspect-[16/9] w-full overflow-hidden bg-black text-left"
              >
                <ResilientImage
                  src={game.heroBanner || game.coverArt}
                  fallbackSrc={game.coverArt}
                  alt={game.title}
                  variant="screenshot"
                  className="h-full w-full object-cover contrast-[1.02] saturate-[1.05] transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </button>
              <div className="flex flex-1 items-end justify-between gap-4 p-4 sm:p-5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                    {dealTitle}
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectGame(game)}
                    className="mt-1 block max-w-full text-left"
                  >
                    <h3 className="font-display truncate text-base font-bold text-[#1d1d1f] transition-colors group-hover:text-[#0071e3] dark:text-white dark:group-hover:text-[#0a84ff]">
                      {game.title}
                    </h3>
                  </button>
                  <p className="mt-0.5 truncate text-xs text-[#6e6e73] dark:text-[#86868b]">
                    {dealSubtitle}
                  </p>
                </div>

                <LuxuryPriceDisplay
                  priceCents={game.priceCents}
                  discountPercent={game.discountPercent}
                  isFree={game.isFree}
                  currency={currency}
                  size="md"
                />
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SECTION 3: EXPLORE BY GENRE (5-Tile Visual Gallery) */}
      <section aria-labelledby="browse-category-heading" className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="browse-category-heading"
              className="font-display text-2xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-[26px] dark:text-[#f5f5f7]"
            >
              Explore by Genre
            </h2>
            <p className="mt-0.5 text-sm text-[#6e6e73] dark:text-[#86868b]">
              Jump directly into curated worlds and competitive arenas
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryPage((p) => (p === 0 ? 1 : 0))}
              aria-label="Previous category page"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.12]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCategoryPage((p) => (p === 0 ? 1 : 0))}
              aria-label="Next category page"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.12]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {visibleCategories.map((cat) => (
            <button
              key={cat.genre}
              type="button"
              onClick={() => onNavigate('store', `genre:${cat.genre}`)}
              className="luxury-surface group relative aspect-[16/10] overflow-hidden rounded-2xl border border-black/[0.08] bg-black text-left transition-all duration-200 ease-out hover:-translate-y-1 hover:border-white/30 dark:border-white/[0.1]"
            >
              {cat.backdrop && (
                <ResilientImage
                  src={cat.backdrop}
                  alt=""
                  variant="card"
                  className="absolute inset-0 h-full w-full object-cover opacity-85 contrast-[1.02] saturate-[1.05] transition-transform duration-500 ease-out group-hover:scale-105"
                />
              )}
              <div className={`absolute inset-0 bg-gradient-to-t ${cat.tint}`} />
              <div className="relative z-10 flex h-full items-end p-4">
                <span className="font-display text-base font-bold tracking-tight text-white drop-shadow">
                  {cat.label}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 4: STORE CHARTS + LIVE 3-SCREENSHOT PREVIEW INSPECTOR */}
      <section
        aria-labelledby="popular-tabs-heading"
        data-testid="steam-discovery-section"
        className="space-y-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="popular-tabs-heading"
              className="font-display text-2xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-[26px] dark:text-[#f5f5f7]"
            >
              Store Charts
            </h2>
            <p className="mt-0.5 text-sm text-[#6e6e73] dark:text-[#86868b]">
              Hover any title to preview official screenshots and live ratings
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Store release and chart lists"
            className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-black/[0.07] bg-black/[0.04] p-1 dark:border-white/[0.08] dark:bg-white/[0.04]"
          >
            {(
              [
                { id: 'new-releases', label: 'New Releases' },
                { id: 'top-sellers', label: 'Top Sellers' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'specials', label: 'Specials' },
                { id: 'trending-free', label: 'Free & Open Source' },
              ] as Array<{ id: DiscoveryTab; label: string }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setInspectedId(null);
                  }}
                  className={`whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 ${
                    active
                      ? 'bg-white text-[#1d1d1f] shadow-sm dark:bg-[#f5f5f7] dark:text-[#050507]'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          {/* Left 8 cols: Refined Luxury Rows */}
          <div className="space-y-2 lg:col-span-8">
            {tabGames.map((item) => {
              const isSelected = inspectedGame?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setInspectedId(item.id)}
                  onFocus={() => setInspectedId(item.id)}
                  onClick={() => onSelectGame(item)}
                  className={`group flex w-full items-center gap-4 overflow-hidden rounded-2xl border p-2.5 text-left transition-all duration-150 ${
                    isSelected
                      ? 'luxury-surface border-black/[0.12] bg-white dark:border-white/[0.2] dark:bg-[#171a22]'
                      : 'border-black/[0.05] bg-white/75 hover:border-black/[0.1] hover:bg-white dark:border-white/[0.06] dark:bg-[#0f1116] dark:hover:bg-[#14171f]'
                  }`}
                >
                  <ResilientImage
                    src={item.coverArt}
                    fallbackSrc={item.heroBanner}
                    alt={item.title}
                    variant="card"
                    className="h-[68px] w-32 shrink-0 rounded-xl object-cover contrast-[1.02] saturate-[1.04] sm:w-40"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[15px] font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#6e6e73] dark:text-[#86868b]">
                      {item.genre} · {item.tags.slice(0, 3).join(', ')}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2.5 text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                      <PlatformBadgeRow platforms={item.platforms} compact />
                      <span className="hidden sm:inline font-mono-tabular">
                        {item.releaseDate}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 pr-2">
                    <LuxuryPriceDisplay
                      priceCents={item.priceCents}
                      discountPercent={item.discountPercent}
                      isFree={item.isFree}
                      currency={currency}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right 4 cols: Flagship Live 3-Screenshot Preview Panel */}
          {inspectedGame && (
            <aside
              data-testid="steam-live-inspector"
              className="luxury-surface rounded-[22px] border border-black/[0.07] bg-white p-5 lg:col-span-4 dark:border-white/[0.1] dark:bg-[#111319]"
            >
              <div className="space-y-1.5">
                <h3 className="font-display text-xl font-bold text-[#1d1d1f] dark:text-white">
                  {inspectedGame.title}
                </h3>
                <p className="text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
                  <span className="font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                    {getReviewSummaryLabel(inspectedGame.rating, inspectedGame.reviewCount).label}
                  </span>{' '}
                  · {inspectedGame.reviewCount.toLocaleString()} reviews
                </p>
                <p className="text-xs text-[#6e6e73] dark:text-[#86868b]">
                  {inspectedMetaTags.join(' · ')}
                </p>
              </div>

              {/* Vertical Stack of 3 Crisp 16:9 Screenshots */}
              <div key={inspectedGame.id} className="mt-4 space-y-2.5">
                {inspectedShots.map((shot, idx) => (
                  <button
                    key={`${shot}-${idx}`}
                    type="button"
                    onClick={() => onSelectGame(inspectedGame)}
                    aria-label={`Open ${inspectedGame.title} page from screenshot ${idx + 1}`}
                    className="block w-full overflow-hidden rounded-xl border border-black/[0.06] bg-black dark:border-white/[0.08]"
                  >
                    <ResilientImage
                      src={shot}
                      fallbackSrc={inspectedGame.coverArt}
                      alt={`${inspectedGame.title} screenshot ${idx + 1}`}
                      variant="screenshot"
                      className="aspect-[16/9] w-full object-cover contrast-[1.02] saturate-[1.04] transition-transform duration-300 ease-out hover:scale-[1.03]"
                    />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onSelectGame(inspectedGame)}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-xs font-semibold text-white transition-colors hover:bg-[#323236] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
              >
                <span>Open Store Page</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </aside>
          )}
        </div>
      </section>

      {/* SECTION 5A: CURATED COLLECTIONS (Competitive | Multiplayer & Co-op) */}
      <section aria-label="Curated Collections" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {(
          [
            {
              title: 'Competitive Arena',
              subtitle: 'Precision shooters and tactical matches',
              filter: 'genre:Shooting',
              items: competitiveGames,
            },
            {
              title: 'Multiplayer & Co-op',
              subtitle: 'Shared worlds built for squads',
              filter: 'genre:Multiplayer',
              items: coopGames,
            },
          ] as const
        ).map((group) => (
          <div
            key={group.title}
            className="luxury-surface rounded-[22px] border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]"
          >
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
                  {group.title}
                </h2>
                <p className="text-xs text-[#6e6e73] dark:text-[#86868b]">{group.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('store', group.filter)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#0a84ff]"
              >
                <span>See more</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {group.items.map((game) => (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => onSelectGame(game)}
                  className="group overflow-hidden rounded-xl border border-black/[0.06] bg-[#f5f5f7] text-left transition-all duration-150 hover:border-black/[0.15] dark:border-white/[0.07] dark:bg-[#0b0c10] dark:hover:border-white/[0.18]"
                >
                  <ResilientImage
                    src={game.coverArt}
                    fallbackSrc={game.heroBanner}
                    alt={game.title}
                    variant="card"
                    className="aspect-[16/9] w-full object-cover contrast-[1.02] saturate-[1.04] transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="flex items-center justify-between gap-2 p-2.5">
                    <span className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {game.title}
                    </span>
                    <LuxuryPriceDisplay
                      priceCents={game.priceCents}
                      discountPercent={game.discountPercent}
                      isFree={game.isFree}
                      currency={currency}
                      size="xs"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* SECTION 5B: UNDER ₹ 500 VALUE GALLERY */}
      <section aria-labelledby="under-500-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="under-500-heading"
              className="font-display text-2xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-[26px] dark:text-[#f5f5f7]"
            >
              Under ₹500
            </h2>
            <p className="mt-0.5 text-sm text-[#6e6e73] dark:text-[#86868b]">
              Acclaimed titles priced for everyday discovery
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('store', 'under-500')}
              className="h-9 rounded-full border border-black/[0.08] bg-white px-4 font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
            >
              All Under ₹500
            </button>
            <button
              type="button"
              onClick={() => onNavigate('store', 'under-250')}
              className="h-9 rounded-full border border-black/[0.08] bg-white px-4 font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
            >
              Under ₹250
            </button>
            {under500Pages > 1 && (
              <div className="ml-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setUnder500Page((p) => (p - 1 + under500Pages) % under500Pages)
                  }
                  aria-label="Previous Under ₹ 500 page"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setUnder500Page((p) => (p + 1) % under500Pages)}
                  aria-label="Next Under ₹ 500 page"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#e5e5ea]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {visibleUnder500.map((game) => (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectGame(game)}
              className="luxury-surface group flex flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white text-left transition-all duration-200 ease-out hover:-translate-y-1 hover:border-black/[0.15] dark:border-white/[0.08] dark:bg-[#111318] dark:hover:border-white/[0.2]"
            >
              <ResilientImage
                src={game.coverArt}
                fallbackSrc={game.heroBanner}
                alt={game.title}
                variant="card"
                className="aspect-[16/9] w-full object-cover contrast-[1.02] saturate-[1.04]"
              />
              <div className="flex flex-1 items-center justify-between gap-2 p-3">
                <span className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                  {game.title}
                </span>
                <LuxuryPriceDisplay
                  priceCents={game.priceCents}
                  discountPercent={game.discountPercent}
                  isFree={game.isFree}
                  currency={currency}
                  size="xs"
                />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 6: TITANIUM DISCOVERY BANNER + STUDIOS & PUBLISHERS */}
      <section aria-label="Discovery Queue and Publishers" className="space-y-10">
        <div className="luxury-surface flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[24px] border border-black/[0.08] bg-gradient-to-br from-[#1d1d1f] via-[#12151f] to-[#08090d] p-7 text-white sm:flex-row sm:items-center sm:p-9 dark:border-white/[0.12]">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#0a84ff]">
              <Compass className="h-4 w-4" />
              <span>MTP Discovery Queue</span>
            </p>
            <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
              Explore all {games.length}+ verified titles
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#a1a1a6]">
              Filter across PC, PlayStation, Xbox, and Nintendo Switch with live regional Indian Rupee pricing and SHA-256 open-source installs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('store', 'all')}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#f5f5f7] px-6 text-xs font-semibold text-[#050507] transition-all duration-150 hover:bg-white"
          >
            <span>Browse Full Catalogue</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-[26px] dark:text-[#f5f5f7]">
              Studios &amp; Publishers
            </h2>
            <p className="mt-0.5 text-sm text-[#6e6e73] dark:text-[#86868b]">
              Flagship creators represented in the MTP Games catalogue
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {publisherShowcase.map((game) => (
              <div
                key={game.id}
                className="luxury-surface flex flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#111318]"
              >
                <button
                  type="button"
                  onClick={() => onSelectGame(game)}
                  className="aspect-[16/9] w-full overflow-hidden bg-black"
                >
                  <ResilientImage
                    src={game.coverArt}
                    fallbackSrc={game.heroBanner}
                    alt={game.title}
                    variant="card"
                    className="h-full w-full object-cover contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out hover:scale-105"
                  />
                </button>
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <p className="truncate text-xs font-bold text-[#1d1d1f] dark:text-white">
                      {game.publisher}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                      {game.title}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[0.05] pt-2.5 dark:border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => onQuickSearch(game.publisher)}
                      className="text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#0a84ff]"
                    >
                      Explore
                    </button>
                    <LuxuryPriceDisplay
                      priceCents={game.priceCents}
                      discountPercent={game.discountPercent}
                      isFree={game.isFree}
                      currency={currency}
                      size="xs"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

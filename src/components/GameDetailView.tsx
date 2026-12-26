import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Gamepad2,
  Globe,
  HardDrive,
  Heart,
  Library,
  Maximize2,
  MessageSquare,
  Play,
  RefreshCw,
  ShieldCheck,
  Star,
  ThumbsDown,
  ThumbsUp,
  Users,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ResilientImage } from './BrandMark';
import { GameCard } from './GameCard';
import { GameTrailerPlayer } from './GameTrailerPlayer';
import { StoreSubNav } from './StoreSubNav';
import {
  NintendoIcon,
  PlatformBadgeRow,
  PlayStationIcon,
  SteamPcIcon,
  XboxIcon,
} from './PlatformIcons';
import { useCurrency } from '../context/CurrencyContext';
import { apiFetch } from '../lib/firebase';
import {
  formatGamePrice,
  formatOriginalGamePrice,
  getReviewSummaryLabel,
  validateSafeUrl,
  verifyLicenseForInstall,
} from '../utils/catalogueLogic';
import { getPackageFileExt, isValidDownloadPackageUrl } from '../utils/browserGameZip';
import { splitDescriptionParagraphs } from '../utils/gameDetailsParser';
import {
  dedupeMediaUrls,
  formatResolutionTier,
  isGenericPlaceholderAsset,
  isLowResSteamMoviePoster,
  parseTrailerField,
} from '../utils/mediaHelpers';
import {
  getPlayableBrowserButtonLabel,
  isPlayableBrowserGame,
} from '../utils/animeGameEngine';
import {
  buildOfficialStoreRows,
  type OfficialPricesResponse,
} from '../utils/officialStorePricing';
import { resolveMtpDirectPrice } from '../utils/storeConnections';
import type {
  GameItem,
  GameReview,
  LibraryEntry,
  StoreEcosystemKey,
  SystemSpecs,
  TrailerItem,
  UserProfile,
} from '../types/mtp';
import type { AppRoute } from './TopNav';

interface GameDetailViewProps {
  game: GameItem;
  user: UserProfile | null;
  libraryEntry: LibraryEntry | undefined;
  wishlisted: boolean;
  wishlistCount?: number;
  libraryCount?: number;
  preferTrailer?: boolean;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onBack: () => void;
  onSelectGame: (game: GameItem) => void;
  onAddToLibrary: (gameId: number) => Promise<void>;
  onToggleWishlist: (gameId: number) => Promise<void>;
  onOpenInstall: (game: GameItem) => void;
  onPlayBrowserGame?: (game: GameItem) => void;
  onPlayTogether?: (game: GameItem) => void;
  onOpenAuth: () => void;
  onNavigate?: (route: AppRoute, presetFilter?: string) => void;
  onQuickSearch?: (query: string) => void;
}

type MediaSlide =
  | { type: 'trailer'; trailer: TrailerItem; thumb: string; label: string }
  | { type: 'screenshot'; url: string; thumb: string; label: string };

export function GameDetailView({
  game,
  user,
  libraryEntry,
  wishlisted,
  wishlistCount = 0,
  libraryCount = 0,
  theme = 'dark',
  onToggleTheme,
  onBack,
  onSelectGame,
  onAddToLibrary,
  onToggleWishlist,
  onOpenInstall,
  onPlayBrowserGame,
  onPlayTogether,
  onOpenAuth,
  onNavigate,
  onQuickSearch,
}: GameDetailViewProps) {
  const { currency, meta } = useCurrency();
  const [detailGame, setDetailGame] = useState<GameItem>(game);
  const [reviews, setReviews] = useState<GameReview[]>([]);
  const [related, setRelated] = useState<GameItem[]>([]);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [lightboxDims, setLightboxDims] = useState<{ width: number; height: number } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showFullOverview, setShowFullOverview] = useState(false);
  const [showAllLanguages, setShowAllLanguages] = useState(false);
  const [officialPrices, setOfficialPrices] = useState<OfficialPricesResponse | null>(null);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [priceRefreshNonce, setPriceRefreshNonce] = useState(0);

  useEffect(() => {
    setDetailGame(game);
    setActiveMediaIdx(0);
    setLightboxUrl(null);
    setLightboxZoomed(false);
    setLightboxDims(null);
    setShowFullOverview(false);
    setShowAllLanguages(false);
    let cancelled = false;

    fetch(`/api/games/${encodeURIComponent(game.slug)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.game) setDetailGame(data.game);
        if (Array.isArray(data.reviews)) setReviews(data.reviews);
        if (Array.isArray(data.related)) setRelated(data.related);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [game.slug, game]);

  useEffect(() => {
    let cancelled = false;
    setLoadingPrices(true);
    const force = priceRefreshNonce > 0 ? '&refresh=1' : '';
    fetch(`/api/games/${detailGame.id}/official-prices?currency=${encodeURIComponent(currency)}${force}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: OfficialPricesResponse | null) => {
        if (cancelled) return;
        if (data && data.gameId === detailGame.id) {
          setOfficialPrices(data);
        } else {
          setOfficialPrices(null);
        }
      })
      .catch(() => {
        if (!cancelled) setOfficialPrices(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPrices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailGame.id, currency, priceRefreshNonce]);

  const activeOfficialPrices =
    officialPrices && officialPrices.gameId === detailGame.id && officialPrices.currency === currency
      ? officialPrices
      : null;

  const officialStoreRows = useMemo(() => {
    if (activeOfficialPrices?.stores?.length) return activeOfficialPrices.stores;
    return buildOfficialStoreRows(detailGame, null, {}, currency);
  }, [activeOfficialPrices, detailGame, currency]);

  const hasBrowserGameFile = isPlayableBrowserGame(detailGame.slug, detailGame.browserGameUrl);
  const hasDesktopBuildFile = isValidDownloadPackageUrl(detailGame.downloadPackageUrl || '');
  const mtpBrowserPrice = useMemo(
    () => resolveMtpDirectPrice(detailGame, 'mtp_browser', currency),
    [detailGame, currency],
  );
  const mtpExePrice = useMemo(
    () => resolveMtpDirectPrice(detailGame, 'mtp_exe', currency),
    [detailGame, currency],
  );

  const liveSteam = activeOfficialPrices?.steam ?? null;
  const primaryOfficialUrl =
    (liveSteam && validateSafeUrl(liveSteam.url) ? liveSteam.url : '') || detailGame.officialStoreUrl;

  const renderStoreIcon = (platform: StoreEcosystemKey) => {
    if (platform === 'steam') return <SteamPcIcon className="h-4 w-4 shrink-0" />;
    if (platform === 'playstation') return <PlayStationIcon className="h-4 w-4 shrink-0" />;
    if (platform === 'xbox') return <XboxIcon className="h-4 w-4 shrink-0" />;
    if (platform === 'nintendo') return <NintendoIcon className="h-4 w-4 shrink-0" />;
    return <Globe className="h-4 w-4 shrink-0" />;
  };

  const trailers = useMemo<TrailerItem[]>(() => {
    if (Array.isArray(detailGame.trailers) && detailGame.trailers.length) {
      return detailGame.trailers;
    }
    return parseTrailerField(detailGame.trailerUrl);
  }, [detailGame.trailers, detailGame.trailerUrl]);

  const officialScreenshots = useMemo<string[]>(() => {
    const raw = dedupeMediaUrls([
      ...detailGame.screenshots,
      detailGame.heroBanner,
      detailGame.coverArt,
    ]);
    const nonGeneric = raw.filter((u) => !isGenericPlaceholderAsset(u));
    return (nonGeneric.length ? nonGeneric : raw).slice(0, 8);
  }, [detailGame.screenshots, detailGame.heroBanner, detailGame.coverArt]);

  const mediaSlides = useMemo<MediaSlide[]>(() => {
    const slides: MediaSlide[] = [];
    trailers.forEach((tr, i) => {
      const cleanPoster =
        tr.poster && !isLowResSteamMoviePoster(tr.poster)
          ? tr.poster
          : officialScreenshots[i % Math.max(1, officialScreenshots.length)] ||
            tr.poster ||
            detailGame.coverArt;
      slides.push({
        type: 'trailer',
        trailer: tr,
        thumb: cleanPoster,
        label: tr.title || `Official Trailer ${i + 1}`,
      });
    });
    officialScreenshots.forEach((url, i) => {
      slides.push({
        type: 'screenshot',
        url,
        thumb: url,
        label: `In-Game Screenshot ${i + 1}`,
      });
    });
    return slides;
  }, [trailers, officialScreenshots, detailGame.coverArt]);

  const safeMediaIdx = Math.min(activeMediaIdx, Math.max(0, mediaSlides.length - 1));
  const currentSlide = mediaSlides[safeMediaIdx];

  useEffect(() => {
    setLightboxZoomed(false);
    setLightboxDims(null);
  }, [lightboxUrl]);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxUrl(null);
      if (e.key === 'ArrowRight') {
        const idx = officialScreenshots.indexOf(lightboxUrl);
        if (idx >= 0 && officialScreenshots.length > 1) {
          setLightboxUrl(officialScreenshots[(idx + 1) % officialScreenshots.length]);
        }
      }
      if (e.key === 'ArrowLeft') {
        const idx = officialScreenshots.indexOf(lightboxUrl);
        if (idx >= 0 && officialScreenshots.length > 1) {
          setLightboxUrl(
            officialScreenshots[(idx - 1 + officialScreenshots.length) % officialScreenshots.length],
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxUrl, officialScreenshots]);

  const license = verifyLicenseForInstall(detailGame);
  const priceLabel = formatGamePrice(
    detailGame.priceCents,
    detailGame.discountPercent,
    detailGame.isFree,
    currency,
  );
  const originalPriceLabel = formatOriginalGamePrice(
    detailGame.priceCents,
    detailGame.discountPercent,
    detailGame.isFree,
    currency,
  );
  const reviewSummary = getReviewSummaryLabel(detailGame.rating, detailGame.reviewCount);

  const shortBlurb = useMemo(() => {
    const paras = splitDescriptionParagraphs(detailGame.description);
    const first = paras[0] || detailGame.subtitle || detailGame.description;
    return first.length > 220 ? `${first.slice(0, 217).trim()}...` : first;
  }, [detailGame.description, detailGame.subtitle]);

  const uniqueTags = useMemo(() => {
    return Array.from(
      new Map(
        [detailGame.genre, ...detailGame.tags]
          .filter(Boolean)
          .map((t) => [t.toLowerCase(), t]),
      ).values(),
    ).slice(0, 6);
  }, [detailGame.genre, detailGame.tags]);

  const featureRows = useMemo(() => {
    const tagsLower = detailGame.tags.map((t) => t.toLowerCase());
    const hasMulti = tagsLower.some((t) => /multiplayer|co-op|pvp|online|mmo/i.test(t));
    return [
      {
        icon: Users,
        label: hasMulti ? 'Online Multiplayer & Co-op' : 'Single-player Campaign',
      },
      {
        icon: Award,
        label: 'MTP Achievements & Cloud Profile',
      },
      {
        icon: Gamepad2,
        label: detailGame.platforms.some((p) => /playstation|xbox|nintendo/i.test(p))
          ? 'Full Controller Support'
          : 'Keyboard, Mouse & Gamepad',
      },
      {
        icon: HardDrive,
        label: `Storage Footprint: ${detailGame.sizeGb} GB`,
      },
      {
        icon: ShieldCheck,
        label: detailGame.isOpenSource ? 'SHA-256 Verified Open Source' : 'Official Publisher Channel',
      },
    ];
  }, [detailGame.tags, detailGame.platforms, detailGame.sizeGb, detailGame.isOpenSource]);

  const visibleLanguages = showAllLanguages
    ? detailGame.languages
    : detailGame.languages.slice(0, 5);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setReviewError(null);
    setSubmittingReview(true);
    try {
      const res = await apiFetch(`/api/games/${detailGame.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle,
          body: reviewBody,
          recommended: reviewRating >= 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Could not publish review.');
        return;
      }
      setReviews((prev) => [data.review, ...prev]);
      setReviewTitle('');
      setReviewBody('');
    } catch {
      setReviewError('Network error submitting review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="relative overflow-x-clip">
      {/* Subtle Ambient Hero Backdrop Halo */}
      {(detailGame.heroBanner || detailGame.coverArt) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[480px] overflow-hidden opacity-[0.12] dark:opacity-[0.26]"
        >
          <ResilientImage
            src={detailGame.heroBanner || detailGame.coverArt}
            fallbackSrc={detailGame.coverArt}
            alt=""
            variant="hero"
            loading="eager"
            className="h-full w-full scale-105 object-cover blur-3xl"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#f5f5f7]/35 via-[#f5f5f7]/80 to-[#f5f5f7] dark:from-[#050507]/25 dark:via-[#050507]/85 dark:to-[#050507]" />
        </div>
      )}

      <div className="relative mx-auto max-w-[1320px] space-y-8 px-4 py-6 sm:px-6 lg:px-8">
        {onNavigate && onQuickSearch && (
          <StoreSubNav
            onNavigate={onNavigate}
            onQuickSearch={onQuickSearch}
            wishlistCount={wishlistCount}
            libraryCount={libraryCount}
            theme={theme}
            onToggleTheme={onToggleTheme}
          />
        )}

        {/* Editorial Breadcrumb + Flagship Title */}
        <div className="space-y-2">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2 text-xs text-[#6e6e73] dark:text-[#86868b]"
          >
            <button
              type="button"
              onClick={onBack}
              className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white"
            >
              All Games
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => onNavigate?.('store', `genre:${detailGame.genre}`)}
              className="transition-colors hover:text-[#1d1d1f] dark:hover:text-white"
            >
              {detailGame.genre}
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">{detailGame.title}</span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-4xl dark:text-white">
              {detailGame.title}
            </h1>

            <button
              type="button"
              onClick={() => onNavigate?.('hub')}
              className="h-9 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
            >
              Community Hub
            </button>
          </div>
        </div>

        {/* TOP CINEMA SHOWCASE SPLIT */}
        <section
          aria-label="Game Media and Summary"
          className="luxury-surface grid grid-cols-1 gap-6 rounded-[24px] border border-black/[0.07] bg-white p-4 sm:p-5 lg:grid-cols-12 dark:border-white/[0.1] dark:bg-[#101218]"
        >
          {/* Left 8 Cols: Cinema Trailer / Screenshot Stage + Horizontal Filmstrip */}
          <div className="space-y-3 lg:col-span-8">
            <div className="overflow-hidden rounded-[20px] bg-black ring-1 ring-black/[0.08] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.55)] dark:ring-white/[0.1] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.88)]">
              {currentSlide?.type === 'trailer' ? (
                <GameTrailerPlayer
                  trailer={currentSlide.trailer}
                  fallbackPoster={officialScreenshots[0] || detailGame.heroBanner || detailGame.coverArt}
                  autoPlay
                  onEnded={() => {
                    if (mediaSlides.length > 1) {
                      setActiveMediaIdx((prev) => (prev + 1) % mediaSlides.length);
                    }
                  }}
                />
              ) : currentSlide?.type === 'screenshot' ? (
                <div className="group relative aspect-[16/9] bg-black">
                  <ResilientImage
                    src={currentSlide.url}
                    fallbackSrc={detailGame.coverArt}
                    alt={`${detailGame.title} — ${currentSlide.label}`}
                    variant="screenshot"
                    loading="eager"
                    fetchPriority="high"
                    className="h-full w-full object-cover contrast-[1.02] saturate-[1.04]"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(currentSlide.url)}
                    aria-label={`Open ${currentSlide.label} in 4K Cinema Lightbox`}
                    className="absolute inset-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0a84ff]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  <div className="luxury-glass pointer-events-none absolute left-3.5 bottom-3.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 font-mono-tabular text-[11px] font-medium text-white/90">
                    {safeMediaIdx + 1} / {mediaSlides.length} · HD Capture
                  </div>
                  {mediaSlides.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMediaIdx(
                            (safeMediaIdx - 1 + mediaSlides.length) % mediaSlides.length,
                          )
                        }
                        aria-label="Previous media item"
                        className="luxury-glass absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white transition-colors hover:bg-black/85"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMediaIdx((safeMediaIdx + 1) % mediaSlides.length)
                        }
                        aria-label="Next media item"
                        className="luxury-glass absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white transition-colors hover:bg-black/85"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(currentSlide.url)}
                    aria-label="Expand screenshot fullscreen"
                    className="luxury-glass absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-black/85"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Full Resolution</span>
                  </button>
                </div>
              ) : null}
            </div>

            {mediaSlides.length > 1 && (
              <div
                data-testid="media-gallery-strip"
                className="flex items-center gap-2.5 overflow-x-auto pb-1 mtp-scroll-thin"
              >
                {mediaSlides.map((slide, idx) => {
                  const selected = idx === safeMediaIdx;
                  return (
                    <button
                      key={`${slide.type}-${idx}-${slide.thumb}`}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      aria-label={`View ${slide.label}`}
                      className={`group relative h-[74px] w-[132px] shrink-0 overflow-hidden rounded-xl border-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] ${
                        selected
                          ? 'border-[#0071e3] opacity-100 shadow-md dark:border-white'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <ResilientImage
                        src={slide.thumb}
                        fallbackSrc={detailGame.coverArt}
                        alt={slide.label}
                        variant="card"
                        loading="lazy"
                        className="h-full w-full object-cover contrast-[1.02] saturate-[1.04]"
                      />
                      {slide.type === 'trailer' && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                          <span className="luxury-glass flex h-7 w-7 items-center justify-center rounded-full border border-white/30 bg-black/65 text-white">
                            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 4 Cols: Editorial Capsule Summary */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-4">
            <div className="space-y-4">
              <div className="overflow-hidden rounded-2xl bg-black ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
                <ResilientImage
                  src={detailGame.coverArt}
                  fallbackSrc={detailGame.heroBanner}
                  alt={`${detailGame.title} official cover`}
                  variant="card"
                  loading="eager"
                  className="aspect-[16/9] w-full object-cover contrast-[1.02] saturate-[1.04]"
                />
              </div>

              <p className="text-xs leading-relaxed text-[#424245] dark:text-[#c7c7cc]">
                {shortBlurb}
              </p>

              <dl
                data-testid="game-details-table"
                className="space-y-2 border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.08]"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Recent Reviews</dt>
                  <dd className="text-right font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                    {reviewSummary.label}{' '}
                    <span className="font-normal text-[#6e6e73] dark:text-[#86868b]">
                      ({Math.max(12, Math.round(detailGame.reviewCount * 0.14)).toLocaleString()})
                    </span>
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">All Reviews</dt>
                  <dd className="text-right font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                    {reviewSummary.label}{' '}
                    <span className="font-normal text-[#6e6e73] dark:text-[#86868b]">
                      ({detailGame.reviewCount.toLocaleString()})
                    </span>
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Release Date</dt>
                  <dd className="font-mono-tabular text-right text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {detailGame.releaseDate}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Developer</dt>
                  <dd className="text-right">
                    <button
                      type="button"
                      onClick={() => onQuickSearch?.(detailGame.developer)}
                      className="font-medium text-[#0071e3] hover:underline dark:text-[#0a84ff]"
                    >
                      {detailGame.developer}
                    </button>
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Publisher</dt>
                  <dd className="text-right">
                    <button
                      type="button"
                      onClick={() => onQuickSearch?.(detailGame.publisher)}
                      className="font-medium text-[#0071e3] hover:underline dark:text-[#0a84ff]"
                    >
                      {detailGame.publisher}
                    </button>
                  </dd>
                </div>
              </dl>
            </div>

            {/* Interactive Filter Tags */}
            <div className="border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
              <p className="text-[11px] font-medium text-[#6e6e73] dark:text-[#86868b]">
                Explore related tags
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {uniqueTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onQuickSearch?.(tag)}
                    className="rounded-lg border border-black/[0.07] bg-[#f5f5f7] px-2.5 py-1 text-[11px] font-medium text-[#424245] transition-colors hover:border-[#0071e3] hover:text-[#0071e3] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#c7c7cc] dark:hover:border-[#0a84ff] dark:hover:text-white"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ACTION BAR */}
        <div className="luxury-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white px-4 py-3 dark:border-white/[0.08] dark:bg-[#111318]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleWishlist(detailGame.id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors ${
                wishlisted
                  ? 'bg-[#0071e3] text-white dark:bg-[#0a84ff]'
                  : 'border border-black/[0.08] bg-[#f5f5f7] text-[#1d1d1f] hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${wishlisted ? 'fill-current' : ''}`} />
              <span>{wishlisted ? 'On your wishlist' : 'Add to wishlist'}</span>
            </button>

            <button
              type="button"
              onClick={() => onAddToLibrary(detailGame.id)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#f5f5f7] px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
            >
              {libraryEntry ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span>In Library ({libraryEntry.status})</span>
                </>
              ) : (
                <>
                  <Library className="h-3.5 w-3.5" />
                  <span>Add to Library</span>
                </>
              )}
            </button>

            {isPlayableBrowserGame(detailGame.slug, detailGame.browserGameUrl) && onPlayBrowserGame && (
              <button
                type="button"
                onClick={() => onPlayBrowserGame(detailGame)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-teal-600 px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-teal-500"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{getPlayableBrowserButtonLabel(detailGame.slug, detailGame.browserGameUrl)}</span>
              </button>
            )}

            {onPlayTogether && (
              <button
                type="button"
                onClick={() => onPlayTogether(detailGame)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#0071e3]/35 bg-[#0071e3]/10 px-4 text-xs font-semibold text-[#0071e3] transition-colors hover:bg-[#0071e3]/20 dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/15 dark:text-[#66b3ff] dark:hover:bg-[#0a84ff]/25"
              >
                <Video className="h-3.5 w-3.5" />
                <span>Play Together</span>
              </button>
            )}

            {trailers.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveMediaIdx(0)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#f5f5f7] px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Watch Trailer</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#6e6e73] transition-colors hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Store</span>
          </button>
        </div>

        {/* MAIN BODY SPLIT */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* LEFT 8 COLS */}
          <div className="space-y-10 lg:col-span-8">
            {/* FLAGSHIP PURCHASE / INSTALL CARD */}
            <div
              data-testid="steam-purchase-box"
              className="luxury-surface rounded-[22px] border border-black/[0.08] bg-white p-6 dark:border-white/[0.12] dark:bg-gradient-to-br dark:from-[#161922] dark:to-[#0f1117]"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#1d1d1f] sm:text-2xl dark:text-white">
                    {license.canDirectInstall
                      ? `Install ${detailGame.title}`
                      : detailGame.isFree
                        ? `Play ${detailGame.title}`
                        : `Acquire ${detailGame.title}`}
                  </h2>
                  <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#6e6e73] dark:text-[#a1a1a6]">
                    {license.reason}
                  </p>
                  {(!detailGame.isFree || liveSteam) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#86868b]">
                      <span>
                        {liveSteam || officialStoreRows.some((s) => s.price.kind === 'live')
                          ? `Live official store prices · ${meta.label} (${meta.region})`
                          : loadingPrices
                            ? `Checking live official store prices · ${meta.label}...`
                            : `Estimated regional pricing · ${meta.label} (${meta.region})`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPriceRefreshNonce((n) => n + 1)}
                        disabled={loadingPrices}
                        aria-label="Refresh live store prices"
                        title="Refresh live store prices"
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#0071e3] transition-colors hover:bg-[#0071e3]/10 disabled:opacity-50 dark:text-[#66b3ff] dark:hover:bg-[#0a84ff]/15"
                      >
                        <RefreshCw className={`h-3 w-3 ${loadingPrices ? 'animate-spin' : ''}`} />
                        <span>{loadingPrices ? 'Checking' : 'Refresh'}</span>
                      </button>
                    </div>
                  )}
                </div>
                <PlatformBadgeRow platforms={detailGame.platforms} />
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
                <div className="flex items-baseline gap-2.5 font-mono-tabular">
                  {liveSteam ? (
                    liveSteam.isFree ? (
                      <span
                        data-testid="acquire-primary-price"
                        className="text-2xl font-bold tracking-tight text-[#1d1d1f] dark:text-white"
                      >
                        {liveSteam.finalFormatted}
                      </span>
                    ) : (
                      <>
                        {liveSteam.discountPercent > 0 && liveSteam.initialFormatted && (
                          <span className="rounded-lg bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                            -{liveSteam.discountPercent}%
                          </span>
                        )}
                        {liveSteam.discountPercent > 0 && liveSteam.initialFormatted && (
                          <span
                            data-testid="acquire-original-price"
                            className="text-sm text-[#86868b] line-through"
                          >
                            {liveSteam.initialFormatted}
                          </span>
                        )}
                        <span
                          data-testid="acquire-primary-price"
                          className="text-2xl font-bold tracking-tight text-[#1d1d1f] dark:text-white"
                        >
                          {liveSteam.finalFormatted}
                        </span>
                      </>
                    )
                  ) : (
                    <>
                      {originalPriceLabel && detailGame.discountPercent > 0 && (
                        <span className="rounded-lg bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                          -{detailGame.discountPercent}%
                        </span>
                      )}
                      {originalPriceLabel && detailGame.discountPercent > 0 && (
                        <span
                          data-testid="acquire-original-price"
                          className="text-sm text-[#86868b] line-through"
                        >
                          {originalPriceLabel}
                        </span>
                      )}
                      <span
                        data-testid="acquire-primary-price"
                        className="text-2xl font-bold tracking-tight text-[#1d1d1f] dark:text-white"
                      >
                        {priceLabel}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {hasBrowserGameFile && onPlayBrowserGame && (
                    <button
                      type="button"
                      onClick={() => onPlayBrowserGame(detailGame)}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-rose-600 px-6 text-xs font-bold text-white shadow-md transition-all duration-150 hover:bg-rose-500"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>
                        Play in Browser Now
                        {mtpBrowserPrice.hasOverride ? ` · ${mtpBrowserPrice.finalFormatted}` : ''}
                      </span>
                    </button>
                  )}

                  {onPlayTogether && (
                    <button
                      type="button"
                      onClick={() => onPlayTogether(detailGame)}
                      className="inline-flex h-11 items-center gap-2 rounded-full border border-[#0071e3]/40 bg-[#0071e3]/10 px-5 text-xs font-semibold text-[#0071e3] transition-colors hover:bg-[#0071e3]/20 dark:border-[#0a84ff]/45 dark:bg-[#0a84ff]/15 dark:text-[#66b3ff] dark:hover:bg-[#0a84ff]/25"
                    >
                      <Video className="h-4 w-4" />
                      <span>Play Together</span>
                    </button>
                  )}

                  {hasDesktopBuildFile && (
                    <a
                      href={detailGame.downloadPackageUrl}
                      download
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-violet-600 px-6 text-xs font-bold text-white shadow-md transition-all duration-150 hover:bg-violet-500"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        Download Windows Build (.{getPackageFileExt(detailGame.downloadPackageUrl || '')})
                        {mtpExePrice.hasOverride ? ` · ${mtpExePrice.finalFormatted}` : ''}
                      </span>
                    </a>
                  )}

                  {license.canDirectInstall ? (
                    <button
                      type="button"
                      onClick={() => onOpenInstall(detailGame)}
                      className={`inline-flex h-11 items-center gap-2 rounded-full px-6 text-xs font-semibold shadow-md transition-all duration-150 ${
                        isPlayableBrowserGame(detailGame.slug, detailGame.browserGameUrl)
                          ? 'border border-black/[0.1] bg-[#f5f5f7] text-[#1d1d1f] hover:bg-black/10 dark:border-white/[0.15] dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.15]'
                          : 'bg-[#0071e3] text-white hover:bg-[#0077ed] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white'
                      }`}
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {libraryEntry?.status === 'installed'
                          ? 'Verify / Reinstall'
                          : 'Install via MTP Launcher'}
                      </span>
                    </button>
                  ) : validateSafeUrl(primaryOfficialUrl) ? (
                    <a
                      href={primaryOfficialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0071e3] px-6 text-xs font-semibold text-white shadow-md transition-all duration-150 hover:bg-[#0077ed] dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
                    >
                      <span>Open Official Store</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  ) : null}
                </div>
              </div>

              {/* MTP Direct Builds & Official Storefronts */}
              {(officialStoreRows.length > 0 || hasBrowserGameFile || hasDesktopBuildFile || mtpBrowserPrice.hasOverride || mtpExePrice.hasOverride) && (
                <div
                  data-testid="official-store-rows"
                  className="mt-5 divide-y divide-black/[0.06] overflow-hidden rounded-2xl border border-black/[0.07] bg-black/[0.015] dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.02]"
                >
                  {(hasBrowserGameFile || mtpBrowserPrice.hasOverride) && (
                    <div
                      data-testid="official-store-row-mtp_browser"
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-300">
                          <Play className="h-4 w-4 fill-current" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                            MTP Browser Game (.zip / HTML5)
                          </p>
                          <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                            {mtpBrowserPrice.sourceLabel}
                          </p>
                        </div>
                      </div>
                      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
                        <div className="flex items-baseline gap-2 text-right">
                          {mtpBrowserPrice.isFree ? (
                            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              Free
                            </span>
                          ) : (
                            <span className="inline-flex items-baseline gap-2 font-mono-tabular">
                              {mtpBrowserPrice.discountPercent > 0 && mtpBrowserPrice.initialFormatted && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                                  -{mtpBrowserPrice.discountPercent}%
                                </span>
                              )}
                              {mtpBrowserPrice.discountPercent > 0 && mtpBrowserPrice.initialFormatted && (
                                <span className="text-[11px] text-[#86868b] line-through">
                                  {mtpBrowserPrice.initialFormatted}
                                </span>
                              )}
                              <span className="text-xs font-bold text-[#1d1d1f] dark:text-white">
                                {mtpBrowserPrice.finalFormatted}
                              </span>
                            </span>
                          )}
                        </div>
                        {hasBrowserGameFile && onPlayBrowserGame && (
                          <button
                            type="button"
                            onClick={() => onPlayBrowserGame(detailGame)}
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-teal-600 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-teal-500"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>Play</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {(hasDesktopBuildFile || mtpExePrice.hasOverride) && (
                    <div
                      data-testid="official-store-row-mtp_exe"
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300">
                          <Download className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                            MTP Windows Build (.{hasDesktopBuildFile ? getPackageFileExt(detailGame.downloadPackageUrl || '') : 'exe'})
                          </p>
                          <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                            {mtpExePrice.sourceLabel}
                          </p>
                        </div>
                      </div>
                      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
                        <div className="flex items-baseline gap-2 text-right">
                          {mtpExePrice.isFree ? (
                            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              Free
                            </span>
                          ) : (
                            <span className="inline-flex items-baseline gap-2 font-mono-tabular">
                              {mtpExePrice.discountPercent > 0 && mtpExePrice.initialFormatted && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                                  -{mtpExePrice.discountPercent}%
                                </span>
                              )}
                              {mtpExePrice.discountPercent > 0 && mtpExePrice.initialFormatted && (
                                <span className="text-[11px] text-[#86868b] line-through">
                                  {mtpExePrice.initialFormatted}
                                </span>
                              )}
                              <span className="text-xs font-bold text-[#1d1d1f] dark:text-white">
                                {mtpExePrice.finalFormatted}
                              </span>
                            </span>
                          )}
                        </div>
                        {hasDesktopBuildFile && (
                          <a
                            href={detailGame.downloadPackageUrl}
                            download
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-violet-600 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-violet-500"
                          >
                            <Download className="h-3 w-3" />
                            <span>Download</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {officialStoreRows.map((store) => (
                    <div
                      key={`${store.platform}-${store.url}`}
                      data-testid={`official-store-row-${store.platform}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.05] text-[#1d1d1f] dark:bg-white/[0.08] dark:text-white">
                          {renderStoreIcon(store.platform)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                            {store.label}
                          </p>
                          <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                            {store.price.sourceLabel}
                          </p>
                        </div>
                      </div>

                      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
                        <div className="flex items-baseline gap-2 text-right">
                          {store.price.kind === 'live' ? (
                            <span className="inline-flex items-baseline gap-2 font-mono-tabular">
                              {store.price.discountPercent > 0 && store.price.initialFormatted && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                                  -{store.price.discountPercent}%
                                </span>
                              )}
                              {store.price.discountPercent > 0 && store.price.initialFormatted && (
                                <span className="text-[11px] text-[#86868b] line-through">
                                  {store.price.initialFormatted}
                                </span>
                              )}
                              <span className="text-xs font-bold text-[#1d1d1f] dark:text-white">
                                {store.price.finalFormatted}
                              </span>
                            </span>
                          ) : store.price.kind === 'free' ? (
                            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              {store.price.finalFormatted}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#86868b]">
                              {store.price.finalFormatted}
                            </span>
                          )}
                        </div>

                        {validateSafeUrl(store.url) && (
                          <a
                            href={store.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3 text-[11px] font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 hover:bg-black/[0.03] dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:bg-white/[0.12]"
                          >
                            <span>Open</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ABOUT THIS GAME */}
            <section data-testid="about-this-game" className="space-y-4">
              <div className="border-b border-black/[0.08] pb-2.5 dark:border-white/[0.09]">
                <h2 className="font-display text-xl font-bold text-[#1d1d1f] dark:text-white">
                  About This Game
                </h2>
              </div>

              {(() => {
                const paragraphs = splitDescriptionParagraphs(detailGame.description);
                const visibleParagraphs = showFullOverview ? paragraphs : paragraphs.slice(0, 4);
                const hasMore = paragraphs.length > 4;

                return (
                  <div className="space-y-4">
                    {visibleParagraphs.map((block, idx) => {
                      const lines = block.split('\n').filter(Boolean);
                      const isBulletList = lines.length > 0 && lines.every((l) => l.startsWith('•'));
                      const isHeading =
                        lines.length === 1 &&
                        block.length <= 68 &&
                        !block.endsWith('.') &&
                        (block === block.toUpperCase() || idx > 0);

                      if (isBulletList) {
                        return (
                          <ul
                            key={idx}
                            className="list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#424245] dark:text-[#c7c7cc]"
                          >
                            {lines.map((line, lIdx) => (
                              <li key={lIdx}>{line.replace(/^•\s*/, '')}</li>
                            ))}
                          </ul>
                        );
                      }

                      if (isHeading && block.length <= 56 && block === block.toUpperCase()) {
                        return (
                          <h3
                            key={idx}
                            className="font-display pt-2 text-base font-bold text-[#1d1d1f] dark:text-white"
                          >
                            {block}
                          </h3>
                        );
                      }

                      return (
                        <p
                          key={idx}
                          className="text-[15px] leading-7 text-[#424245] dark:text-[#c7c7cc]"
                        >
                          {block}
                        </p>
                      );
                    })}

                    {hasMore && (
                      <button
                        type="button"
                        onClick={() => setShowFullOverview((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#0a84ff]"
                      >
                        <span>{showFullOverview ? 'Show less' : 'Read full overview'}</span>
                        {showFullOverview ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* SYSTEM REQUIREMENTS */}
            <section data-testid="system-requirements" className="space-y-5">
              <div className="border-b border-black/[0.08] pb-2.5 dark:border-white/[0.09]">
                <h2 className="font-display text-xl font-bold text-[#1d1d1f] dark:text-white">
                  System Requirements
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {(
                  [
                    { label: 'Minimum', specs: detailGame.minSpecs },
                    { label: 'Recommended', specs: detailGame.recSpecs },
                  ] as Array<{ label: string; specs: SystemSpecs }>
                ).map(({ label, specs }) => {
                  const rows: Array<{ key: string; value: string }> = [
                    { key: 'OS', value: specs.os },
                    { key: 'Processor', value: specs.cpu },
                    { key: 'Memory', value: specs.ram },
                    { key: 'Graphics', value: specs.gpu },
                    ...(specs.directx ? [{ key: 'DirectX', value: specs.directx }] : []),
                    ...(specs.network ? [{ key: 'Network', value: specs.network }] : []),
                    { key: 'Storage', value: specs.storage },
                    ...(specs.sound ? [{ key: 'Sound', value: specs.sound }] : []),
                    ...(specs.notes ? [{ key: 'Notes', value: specs.notes }] : []),
                  ];

                  return (
                    <div
                      key={label}
                      className="luxury-surface rounded-2xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]"
                    >
                      <h3 className="font-display text-sm font-bold text-[#1d1d1f] dark:text-white">
                        {label}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                        64-bit processor and operating system required
                      </p>
                      <dl className="mt-4 divide-y divide-black/[0.05] text-xs dark:divide-white/[0.06]">
                        {rows.map((row) => (
                          <div
                            key={row.key}
                            className="grid grid-cols-[84px_1fr] gap-3 py-2"
                          >
                            <dt className="font-medium text-[#6e6e73] dark:text-[#86868b]">
                              {row.key}
                            </dt>
                            <dd className="leading-relaxed text-[#1d1d1f] dark:text-[#e5e5ea]">
                              {row.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* MORE LIKE THIS */}
            {related.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5 dark:border-white/[0.09]">
                  <h2 className="font-display text-xl font-bold text-[#1d1d1f] dark:text-white">
                    More Like This
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('store', `genre:${detailGame.genre}`)}
                    className="text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#0a84ff]"
                  >
                    See all
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {related.slice(0, 4).map((rec) => (
                    <GameCard key={rec.id} game={rec} onSelect={onSelectGame} compact />
                  ))}
                </div>
              </section>
            )}

            {/* CUSTOMER REVIEWS */}
            <section className="space-y-5">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5 dark:border-white/[0.09]">
                <h2 className="font-display text-xl font-bold text-[#1d1d1f] dark:text-white">
                  Player Reviews ({reviews.length})
                </h2>
                <span className="text-xs font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                  {reviewSummary.label}
                </span>
              </div>

              <form
                onSubmit={handleReviewSubmit}
                className="luxury-surface space-y-3.5 rounded-2xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#1d1d1f] dark:text-white">
                    Write a review for {detailGame.title}
                  </p>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className="p-0.5"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= reviewRating
                              ? 'fill-[#0071e3] text-[#0071e3] dark:fill-[#0a84ff] dark:text-[#0a84ff]'
                              : 'text-black/20 dark:text-white/20'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Review headline..."
                  required
                  minLength={3}
                  className="h-10 w-full rounded-xl border border-black/[0.09] bg-[#f5f5f7] px-3.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white dark:focus:border-[#0a84ff]"
                />
                <textarea
                  rows={3}
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                  placeholder="Share performance impressions, visuals, or multiplayer gameplay..."
                  required
                  minLength={10}
                  className="w-full rounded-xl border border-black/[0.09] bg-[#f5f5f7] p-3.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-black/40 dark:text-white dark:focus:border-[#0a84ff]"
                />
                {reviewError && <p className="text-xs font-medium text-red-500">{reviewError}</p>}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="h-10 rounded-full bg-[#1d1d1f] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#323236] disabled:opacity-60 dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white"
                  >
                    {submittingReview ? 'Publishing...' : user ? 'Post Review' : 'Sign In to Review'}
                  </button>
                </div>
              </form>

              <div className="space-y-3.5">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="luxury-surface grid grid-cols-1 gap-4 rounded-2xl border border-black/[0.06] bg-white p-5 sm:grid-cols-12 dark:border-white/[0.08] dark:bg-[#111318]"
                  >
                    <div className="flex items-center gap-3 sm:col-span-3 sm:flex-col sm:items-start">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-xs font-bold text-[#1d1d1f] dark:bg-white/[0.08] dark:text-white">
                        {rev.authorName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                          {rev.authorName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                          {rev.rating}.0 / 5.0
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5 sm:col-span-9">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            rev.recommended
                              ? 'bg-[#0071e3]/10 text-[#0071e3] dark:bg-[#0a84ff]/15 dark:text-[#0a84ff]'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {rev.recommended ? (
                            <ThumbsUp className="h-3.5 w-3.5" />
                          ) : (
                            <ThumbsDown className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#1d1d1f] dark:text-white">
                            {rev.recommended ? 'Recommended' : 'Not Recommended'}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                            Posted {rev.createdAt.slice(0, 10)}
                          </p>
                        </div>
                      </div>

                      <p className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                        {rev.title}
                      </p>
                      <p className="text-sm leading-relaxed text-[#424245] dark:text-[#c7c7cc]">
                        {rev.body}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT 4 COLS: Luxury Specification Sidebar */}
          <aside className="space-y-5 lg:col-span-4">
            {/* Capabilities Box */}
            <div className="luxury-surface rounded-2xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]">
              <h3 className="font-display text-sm font-bold text-[#1d1d1f] dark:text-white">
                Capabilities
              </h3>
              <ul className="mt-3 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {featureRows.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li
                      key={item.label}
                      className="flex items-center gap-3 py-2.5 text-xs text-[#424245] dark:text-[#e5e5ea]"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[#0071e3] dark:text-[#0a84ff]" />
                      <span>{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Languages Matrix */}
            <div
              data-testid="languages-matrix"
              className="luxury-surface rounded-2xl border border-black/[0.06] bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]"
            >
              <h3 className="font-display text-sm font-bold text-[#1d1d1f] dark:text-white">
                Languages
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.06] text-[11px] text-[#6e6e73] dark:border-white/[0.08] dark:text-[#86868b]">
                      <th className="py-2 pr-2 font-medium" />
                      <th className="px-1.5 py-2 text-center font-medium">Interface</th>
                      <th className="px-1.5 py-2 text-center font-medium">Audio</th>
                      <th className="pl-1.5 py-2 text-center font-medium">Subtitles</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                    {visibleLanguages.map((lang, idx) => {
                      const hasAudio = idx < 3 || lang.toLowerCase() === 'english';
                      return (
                        <tr key={lang}>
                          <td className="py-2 pr-2 text-[#1d1d1f] dark:text-[#e5e5ea]">
                            {lang}
                          </td>
                          <td className="px-1.5 py-2 text-center font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                            ✓
                          </td>
                          <td className="px-1.5 py-2 text-center font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                            {hasAudio ? '✓' : '—'}
                          </td>
                          <td className="pl-1.5 py-2 text-center font-semibold text-[#0071e3] dark:text-[#0a84ff]">
                            ✓
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {detailGame.languages.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllLanguages((prev) => !prev)}
                  className="mt-3 text-xs font-semibold text-[#0071e3] hover:underline dark:text-[#0a84ff]"
                >
                  {showAllLanguages
                    ? 'Show fewer languages'
                    : `See all ${detailGame.languages.length} supported languages`}
                </button>
              )}
            </div>

            {/* Metadata & Links */}
            <div className="luxury-surface space-y-4 rounded-2xl border border-black/[0.06] bg-white p-5 text-xs dark:border-white/[0.08] dark:bg-[#111318]">
              <h3 className="font-display text-sm font-bold text-[#1d1d1f] dark:text-white">
                Product Information
              </h3>
              <dl className="divide-y divide-black/[0.05] text-xs dark:divide-white/[0.06]">
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Genre</dt>
                  <dd className="font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">{detailGame.genre}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Developer</dt>
                  <dd className="text-right font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {detailGame.developer}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Publisher</dt>
                  <dd className="text-right font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {detailGame.publisher}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Release Date</dt>
                  <dd className="font-mono-tabular text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {detailGame.releaseDate}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#6e6e73] dark:text-[#86868b]">Platforms</dt>
                  <dd className="text-right text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {detailGame.platforms.join(', ')}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 pt-1">
                {hasDesktopBuildFile && (
                  <a
                    href={detailGame.downloadPackageUrl}
                    download
                    className="flex h-10 items-center justify-between rounded-xl border border-violet-500/30 bg-violet-500/10 px-3.5 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-500/20 dark:text-violet-300"
                  >
                    <span>
                      Download Desktop Build (.{getPackageFileExt(detailGame.downloadPackageUrl || '')})
                      {mtpExePrice.hasOverride ? ` · ${mtpExePrice.finalFormatted}` : ''}
                    </span>
                    <Download className="h-3.5 w-3.5" />
                  </a>
                )}
                {validateSafeUrl(detailGame.officialStoreUrl) && (
                  <a
                    href={detailGame.officialStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-10 items-center justify-between rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-[#f5f5f7] dark:hover:bg-white/[0.1]"
                  >
                    <span>Visit Official Store Page</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#0071e3] dark:text-[#0a84ff]" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate?.('comms')}
                  className="flex h-10 w-full items-center justify-between rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:border-black/25 dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-[#f5f5f7] dark:hover:bg-white/[0.1]"
                >
                  <span>Squad Voice / Video Comms</span>
                  <MessageSquare className="h-3.5 w-3.5 text-[#0071e3] dark:text-[#0a84ff]" />
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* Fullscreen 4K Cinema Screenshot Lightbox */}
        {lightboxUrl && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Full-resolution game screenshot"
            onClick={() => setLightboxUrl(null)}
            className="luxury-glass fixed inset-0 z-50 flex flex-col justify-between bg-black/95 p-4 sm:p-6"
          >
            {/* Top Cinema Toolbar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <h2 className="font-display text-sm font-bold text-white sm:text-base">
                  {detailGame.title}
                </h2>
                <span className="font-mono-tabular text-xs text-zinc-400">
                  {Math.max(1, officialScreenshots.indexOf(lightboxUrl) + 1)} /{' '}
                  {officialScreenshots.length}
                </span>
                {lightboxDims && (
                  <span className="font-mono-tabular rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                    {lightboxDims.width} × {lightboxDims.height}
                    {formatResolutionTier(lightboxDims.width, lightboxDims.height)
                      ? ` · ${formatResolutionTier(lightboxDims.width, lightboxDims.height)}`
                      : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLightboxZoomed((z) => !z)}
                  aria-label={lightboxZoomed ? 'Fit screenshot to screen' : 'Zoom to 1:1 native resolution'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  {lightboxZoomed ? (
                    <>
                      <ZoomOut className="h-3.5 w-3.5" />
                      <span>Fit Screen</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="h-3.5 w-3.5" />
                      <span>1:1 Zoom</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxUrl(null)}
                  aria-label="Close fullscreen screenshot"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white hover:text-black"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Center Viewport Stage */}
            <div className="relative my-3 flex flex-1 items-center justify-center overflow-hidden">
              {officialScreenshots.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const idx = officialScreenshots.indexOf(lightboxUrl);
                      const prevIdx =
                        (Math.max(0, idx) - 1 + officialScreenshots.length) %
                        officialScreenshots.length;
                      setLightboxUrl(officialScreenshots[prevIdx]);
                    }}
                    aria-label="Previous screenshot"
                    className="luxury-glass absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white transition-colors hover:bg-white hover:text-black sm:left-4"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const idx = officialScreenshots.indexOf(lightboxUrl);
                      const nextIdx = (Math.max(0, idx) + 1) % officialScreenshots.length;
                      setLightboxUrl(officialScreenshots[nextIdx]);
                    }}
                    aria-label="Next screenshot"
                    className="luxury-glass absolute right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white transition-colors hover:bg-white hover:text-black sm:right-4"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <div
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxZoomed((z) => !z);
                }}
                className={
                  lightboxZoomed
                    ? 'max-h-[76vh] max-w-[94vw] cursor-zoom-out overflow-auto rounded-2xl'
                    : 'flex max-h-[76vh] max-w-[94vw] cursor-zoom-in items-center justify-center'
                }
              >
                <ResilientImage
                  src={lightboxUrl}
                  fallbackSrc={detailGame.coverArt}
                  alt={`${detailGame.title} full-resolution screenshot`}
                  variant="screenshot"
                  loading="eager"
                  fetchPriority="high"
                  onResolvedDimensions={(w, h) => setLightboxDims({ width: w, height: h })}
                  className={
                    lightboxZoomed
                      ? 'max-h-none max-w-none rounded-xl shadow-2xl'
                      : 'max-h-[76vh] max-w-[92vw] rounded-2xl object-contain shadow-[0_32px_90px_rgba(0,0,0,0.9)]'
                  }
                />
              </div>
            </div>

            {/* Bottom Filmstrip Selector */}
            {officialScreenshots.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mx-auto flex max-w-[1100px] items-center gap-2.5 overflow-x-auto pb-1 mtp-scroll-thin"
              >
                {officialScreenshots.map((shot, idx) => {
                  const selected = shot === lightboxUrl;
                  return (
                    <button
                      key={`lightbox-${shot}-${idx}`}
                      type="button"
                      onClick={() => setLightboxUrl(shot)}
                      aria-label={`Inspect screenshot ${idx + 1}`}
                      className={`h-14 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                        selected
                          ? 'border-white opacity-100'
                          : 'border-transparent opacity-50 hover:opacity-90'
                      }`}
                    >
                      <ResilientImage
                        src={shot}
                        fallbackSrc={detailGame.coverArt}
                        alt=""
                        variant="card"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

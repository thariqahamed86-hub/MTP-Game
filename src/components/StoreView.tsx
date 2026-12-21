import { useMemo, useState, useEffect } from 'react';
import { Search, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { GameCard } from './GameCard';
import { StoreSubNav } from './StoreSubNav';
import { MtpLogo } from './BrandMark';
import {
  ECOSYSTEM_METADATA,
  MobilePlatformIcon,
  NintendoIcon,
  PlayStationIcon,
  SteamPcIcon,
  XboxIcon,
} from './PlatformIcons';
import {
  filterAndSortGames,
  matchesPlatformEcosystem,
  type CatalogueQuery,
  type PlatformEcosystem,
} from '../utils/catalogueLogic';
import type { GameItem } from '../types/mtp';
import type { AppRoute } from './TopNav';

const ALL_GENRES = [
  'All',
  'Action',
  'Adventure',
  'RPG',
  'Shooting',
  'Strategy',
  'Racing',
  'Sports',
  'Simulation',
  'Open World',
  'Survival',
  'Multiplayer',
  'Horror',
  'Indie',
  'Puzzle',
  'Arcade',
  'Casual',
  'Educational',
];

const PAGE_SIZE = 24;

interface StoreViewProps {
  games: GameItem[];
  wishlistIds: number[];
  libraryCount?: number;
  initialSearch?: string;
  initialGenre?: string;
  initialPriceFilter?: CatalogueQuery['priceFilter'];
  initialPlatform?: string;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onSelectGame: (game: GameItem) => void;
  onToggleWishlist: (gameId: number) => void;
  onNavigate?: (route: AppRoute, presetFilter?: string) => void;
  onQuickSearch?: (query: string) => void;
}

function renderStorePlatformGlyph(id: PlatformEcosystem) {
  switch (id) {
    case 'PC':
      return <SteamPcIcon className="h-3.5 w-3.5" />;
    case 'PlayStation':
      return <PlayStationIcon className="h-3.5 w-3.5" />;
    case 'Xbox':
      return <XboxIcon className="h-3.5 w-3.5" />;
    case 'Nintendo':
      return <NintendoIcon className="h-3.5 w-3.5" />;
    case 'Mobile':
      return <MobilePlatformIcon className="h-3.5 w-3.5" />;
    case 'All':
    default:
      return <MtpLogo className="h-3.5 w-3.5" />;
  }
}

export function StoreView({
  games,
  wishlistIds,
  libraryCount = 0,
  initialSearch = '',
  initialGenre = 'All',
  initialPriceFilter = 'all',
  initialPlatform = 'All',
  theme = 'dark',
  onToggleTheme,
  onSelectGame,
  onToggleWishlist,
  onNavigate,
  onQuickSearch,
}: StoreViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [genre, setGenre] = useState(initialGenre);
  const [priceFilter, setPriceFilter] = useState<CatalogueQuery['priceFilter']>(initialPriceFilter);
  const [platform, setPlatform] = useState(initialPlatform);
  const [sortBy, setSortBy] = useState<CatalogueQuery['sortBy']>('popular');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    setGenre(initialGenre);
  }, [initialGenre]);

  useEffect(() => {
    setPriceFilter(initialPriceFilter);
  }, [initialPriceFilter]);

  useEffect(() => {
    setPlatform(initialPlatform);
  }, [initialPlatform]);

  useEffect(() => {
    setPage(1);
  }, [search, genre, priceFilter, platform, sortBy]);

  const platformCounts = useMemo(() => {
    const map: Record<string, number> = { All: games.length };
    for (const eco of ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'] as const) {
      map[eco] = games.filter((g) => matchesPlatformEcosystem(g.platforms, eco)).length;
    }
    return map;
  }, [games]);

  const filteredGames = useMemo(
    () =>
      filterAndSortGames(games, {
        search,
        genre,
        priceFilter,
        platform,
        sortBy,
      }),
    [games, search, genre, priceFilter, platform, sortBy],
  );

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageGames = filteredGames.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="mx-auto max-w-[1320px] space-y-7 px-4 py-6 sm:px-6 lg:px-8">
      {onNavigate && onQuickSearch && (
        <StoreSubNav
          onNavigate={onNavigate}
          onQuickSearch={onQuickSearch}
          wishlistCount={wishlistIds.length}
          libraryCount={libraryCount}
          theme={theme}
          onToggleTheme={onToggleTheme}
          initialSearch={search}
        />
      )}

      <div className="flex flex-col gap-4 border-b border-black/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between dark:border-white/[0.08]">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#1d1d1f] sm:text-4xl dark:text-white">
            Game Catalogue
          </h1>
          <p className="mt-1 text-sm text-[#6e6e73] dark:text-[#86868b]">
            Explore{' '}
            <span className="font-mono-tabular font-semibold text-[#1d1d1f] dark:text-white">
              {games.length}
            </span>{' '}
            verified titles across PC, PlayStation, Xbox, and Nintendo Switch
          </p>
        </div>

        <div
          role="group"
          aria-label="Catalogue pricing filter"
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-black/[0.07] bg-black/[0.04] p-1 dark:border-white/[0.08] dark:bg-white/[0.04]"
        >
          {(
            [
              { id: 'all', label: 'All Titles' },
              { id: 'specials', label: 'Specials' },
              { id: 'under-500', label: 'Under ₹500' },
              { id: 'under-250', label: 'Under ₹250' },
              { id: 'free', label: 'Free' },
              { id: 'open-source', label: 'Open Source' },
              { id: 'upcoming', label: 'Upcoming' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPriceFilter(tab.id)}
              className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                priceFilter === tab.id
                  ? 'bg-white text-[#1d1d1f] shadow-sm dark:bg-[#f5f5f7] dark:text-[#050507]'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ecosystem Switcher */}
      <div
        role="group"
        aria-label="Filter by gaming ecosystem"
        data-testid="store-ecosystem-tabs"
        className="flex flex-wrap items-center gap-2"
      >
        {[
          ...ECOSYSTEM_METADATA,
          {
            id: 'Mobile' as PlatformEcosystem,
            label: 'Mobile',
            shortLabel: 'Mobile',
            subtitle: 'Android · iOS',
            accentClass: 'text-[#0a84ff]',
            activeRingClass: '',
            dotColor: '#0a84ff',
          },
        ].map((eco) => {
          const active = platform.toLowerCase() === eco.id.toLowerCase();
          return (
            <button
              key={eco.id}
              type="button"
              onClick={() => setPlatform(eco.id)}
              aria-pressed={active}
              className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-xs font-semibold transition-all duration-150 ${
                active
                  ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white dark:border-white dark:bg-[#f5f5f7] dark:text-[#050507]'
                  : 'border-black/[0.08] bg-white text-[#424245] hover:border-black/25 hover:text-[#1d1d1f] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#c7c7cc] dark:hover:bg-white/[0.1] dark:hover:text-white'
              }`}
            >
              <span>{renderStorePlatformGlyph(eco.id)}</span>
              <span>{eco.label}</span>
              <span className="font-mono-tabular text-[11px] opacity-70">
                {platformCounts[eco.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#86868b]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title, studio, publisher, or tag..."
            aria-label="Filter store games"
            className="h-10 w-full rounded-xl border border-black/[0.09] bg-white pl-10 pr-4 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-[#111318] dark:text-white dark:focus:border-[#0a84ff]"
          />
        </div>

        <div className="md:col-span-3">
          <label htmlFor="store-genre-select" className="sr-only">
            Filter by Genre
          </label>
          <select
            id="store-genre-select"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="h-10 w-full rounded-xl border border-black/[0.09] bg-white px-3.5 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-[#111318] dark:text-[#f5f5f7] dark:focus:border-[#0a84ff]"
          >
            {ALL_GENRES.map((g) => (
              <option key={g} value={g}>
                {g === 'All' ? 'All Genres (17)' : g}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="store-sort-select" className="sr-only">
            Sort Games
          </label>
          <select
            id="store-sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CatalogueQuery['sortBy'])}
            className="h-10 w-full rounded-xl border border-black/[0.09] bg-white px-3.5 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-[#111318] dark:text-[#f5f5f7] dark:focus:border-[#0a84ff]"
          >
            <option value="popular">Most Popular</option>
            <option value="rating">Highest Rated</option>
            <option value="newest">Newest First</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="title">Title: A–Z</option>
          </select>
        </div>
      </div>

      {/* Results Summary */}
      <div className="flex items-center justify-between text-xs text-[#6e6e73] dark:text-[#86868b]">
        <span className="font-mono-tabular">
          Showing {filteredGames.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
          {Math.min(safePage * PAGE_SIZE, filteredGames.length)} of {filteredGames.length} matching titles
        </span>
        {(search || genre !== 'All' || priceFilter !== 'all' || platform !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setGenre('All');
              setPriceFilter('all');
              setPlatform('All');
            }}
            className="font-semibold text-[#0071e3] hover:underline dark:text-[#0a84ff]"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Catalogue Grid */}
      {pageGames.length === 0 ? (
        <div className="luxury-surface flex flex-col items-center justify-center rounded-[22px] border border-black/[0.06] bg-white py-16 text-center dark:border-white/[0.08] dark:bg-[#111318]">
          <SlidersHorizontal className="h-8 w-8 text-[#86868b]" />
          <h2 className="font-display mt-3 text-lg font-bold text-[#1d1d1f] dark:text-white">
            No matching games found
          </h2>
          <p className="mt-1 text-xs text-[#6e6e73] dark:text-[#86868b]">
            Try clearing your search term or switching filters.
          </p>
        </div>
      ) : (
        <div
          data-testid="store-game-grid"
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {pageGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              onSelect={onSelectGame}
              wishlisted={wishlistIds.includes(game.id)}
              onToggleWishlist={onToggleWishlist}
              usePhotographic={true}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-black/[0.08] pt-6 dark:border-white/[0.08]">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#1d1d1f] disabled:opacity-40 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#f5f5f7] dark:hover:bg-white/[0.1]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>
          <span className="font-mono-tabular text-xs text-[#6e6e73] dark:text-[#86868b]">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-semibold text-[#1d1d1f] disabled:opacity-40 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#f5f5f7] dark:hover:bg-white/[0.1]"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

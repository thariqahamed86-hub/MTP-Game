import { useState } from 'react';
import { Search, Heart, Library, Sun, Moon } from 'lucide-react';
import { CurrencySelector } from './CurrencySelector';
import type { AppRoute } from './TopNav';

interface StoreSubNavProps {
  onNavigate: (route: AppRoute, presetFilter?: string) => void;
  onQuickSearch: (query: string) => void;
  wishlistCount: number;
  libraryCount: number;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  initialSearch?: string;
}

export function StoreSubNav({
  onNavigate,
  onQuickSearch,
  wishlistCount,
  libraryCount,
  theme = 'dark',
  onToggleTheme,
  initialSearch = '',
}: StoreSubNavProps) {
  const [query, setQuery] = useState(initialSearch);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(query);
  };

  return (
    <div
      data-testid="store-sub-nav"
      className="luxury-glass luxury-surface rounded-2xl border border-black/[0.07] bg-white/85 px-3 py-2.5 dark:border-white/[0.09] dark:bg-[#111319]/80"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Refined Segmented Store Quick Navigation */}
        <div className="flex flex-wrap items-center gap-1 text-xs font-medium">
          {(
            [
              { filter: 'all', label: 'Browse All' },
              { filter: 'specials', label: 'Specials' },
              { filter: 'open-source', label: 'Open Source' },
              { filter: 'under-500', label: 'Under ₹500' },
              { filter: 'upcoming', label: 'Upcoming' },
            ] as const
          ).map((item, idx) => (
            <button
              key={item.filter}
              type="button"
              onClick={() => onNavigate('store', item.filter)}
              className={`${
                idx === 4 ? 'hidden sm:inline-flex' : 'inline-flex'
              } h-9 items-center whitespace-nowrap rounded-xl px-3 text-[#424245] transition-colors duration-150 hover:bg-black/[0.05] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:bg-white/[0.08] dark:hover:text-white`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Right: Spotlight Search + Wishlist + Library + Currency + Theme */}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-[260px]">
          <form
            onSubmit={handleSubmit}
            className="relative flex flex-1 max-w-xs items-center overflow-hidden rounded-xl border border-black/[0.09] bg-[#f5f5f7] transition-colors focus-within:border-[#0071e3] dark:border-white/[0.1] dark:bg-black/40 dark:focus-within:border-[#0a84ff]"
          >
            <Search className="pointer-events-none ml-3 h-3.5 w-3.5 shrink-0 text-[#6e6e73] dark:text-[#86868b]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, studios, genres..."
              aria-label="Search MTP Games store"
              className="h-9 w-full bg-transparent px-2.5 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:outline-none dark:text-[#f5f5f7] dark:placeholder:text-[#6e6e73]"
            />
            <button
              type="submit"
              aria-label="Submit store search"
              className="mr-1 flex h-7 shrink-0 items-center justify-center rounded-lg bg-[#0071e3] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0077ed] dark:bg-[#0a84ff] dark:hover:bg-[#339aff]"
            >
              Go
            </button>
          </form>

          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-black/[0.08] bg-white/80 px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:border-black/20 hover:bg-white dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.1]"
          >
            <Heart className="h-3.5 w-3.5 text-[#0071e3] dark:text-[#0a84ff]" />
            <span className="font-mono-tabular">Wishlist ({wishlistCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="hidden lg:inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-black/[0.08] bg-white/80 px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:border-black/20 hover:bg-white dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.1]"
          >
            <Library className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="font-mono-tabular">Library ({libraryCount})</span>
          </button>

          <CurrencySelector compact />

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.08] bg-white/80 text-[#424245] transition-colors hover:border-black/20 hover:text-[#1d1d1f] dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-[#a1a1a6] dark:hover:bg-white/[0.1] dark:hover:text-white"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

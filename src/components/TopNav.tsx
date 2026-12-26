import { useState, useRef, useEffect } from 'react';
import {
  Sun,
  Moon,
  LogOut,
  User as UserIcon,
  Download,
  Menu,
  X,
  Search,
  Sparkles,
  Library,
} from 'lucide-react';
import { MtpLogo } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import type { UserProfile } from '../types/mtp';

export type AppRoute =
  | 'home'
  | 'store'
  | 'game-detail'
  | 'library'
  | 'profile'
  | 'coplay'
  | 'comms'
  | 'hub'
  | 'admin';

interface TopNavProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: UserProfile | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onOpenSearch: () => void;
  onOpenAi: () => void;
}

export function TopNav({
  activeRoute,
  onNavigate,
  user,
  theme,
  onToggleTheme,
  onOpenAuth,
  onSignOut,
  onOpenSearch,
  onOpenAi,
}: TopNavProps) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: 'Store' },
    { id: 'store', label: 'Catalogue' },
    { id: 'library', label: 'Library' },
    { id: 'coplay', label: 'Co-Play' },
    { id: 'comms', label: 'Comms' },
    { id: 'hub', label: 'Community' },
  ];

  return (
    <header className="luxury-glass sticky top-0 z-40 border-b border-black/[0.06] bg-[#f5f5f7]/80 transition-colors dark:border-white/[0.08] dark:bg-[#050507]/75">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff]"
        >
          <MtpLogo className="h-7 w-7 shrink-0 transition-transform duration-200 ease-out group-hover:scale-105" />
          <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-[#1d1d1f] dark:text-[#f5f5f7]">
            MTP Games
          </span>
        </button>

        {/* Zone 2: Refined Apple-style single-line navigation typography */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-8 text-[13px] font-medium"
        >
          {navItems.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'home' && activeRoute === 'game-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded ${
                  isActive
                    ? 'font-semibold text-[#1d1d1f] dark:text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-[2px] rounded-full bg-[#1d1d1f] dark:bg-white" />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded ${
              activeRoute === 'admin'
                ? 'font-semibold text-[#1d1d1f] dark:text-white'
                : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white'
            }`}
          >
            Admin
            {activeRoute === 'admin' && (
              <span className="absolute inset-x-0 -bottom-[19px] h-[2px] rounded-full bg-[#1d1d1f] dark:bg-white" />
            )}
          </button>
        </nav>

        {/* Zone 3: Install App + AI Concierge + Account Menu */}
        <div className="flex shrink-0 items-center gap-2" ref={menuRef}>
          <PWAInstallButton variant="nav" />
          <button
            type="button"
            data-testid="open-ai-concierge-btn"
            onClick={onOpenAi}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-[#0071e3]/25 bg-[#0071e3]/10 px-3.5 text-xs font-semibold text-[#0071e3] transition-colors hover:bg-[#0071e3]/15 dark:border-[#0a84ff]/35 dark:bg-[#0a84ff]/15 dark:text-[#66b3ff] dark:hover:bg-[#0a84ff]/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask AI</span>
          </button>

          <div className="relative">
            {user ? (
              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                aria-expanded={accountOpen}
                aria-label="Open account menu"
                className="flex h-9 items-center gap-2.5 whitespace-nowrap shrink-0 rounded-full border border-black/[0.08] bg-white/90 px-1.5 sm:px-2.5 sm:pr-3.5 text-xs font-semibold text-[#1d1d1f] shadow-xs transition-all duration-150 hover:border-black/20 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#f5f5f7] dark:hover:border-white/25 dark:hover:bg-white/[0.1]"
              >
                <span
                  className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold text-white"
                  style={{ backgroundColor: user.avatarColor || '#0a84ff' }}
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    user.displayName.slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {user.displayName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-9 whitespace-nowrap shrink-0 rounded-full bg-[#1d1d1f] px-5 text-xs font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#323236] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] focus-visible:ring-offset-2 dark:bg-[#f5f5f7] dark:text-[#050507] dark:hover:bg-white dark:focus-visible:ring-offset-[#050507]"
              >
                Sign In
              </button>
            )}

            {accountOpen && user && (
              <div className="luxury-glass luxury-surface absolute right-0 mt-2.5 w-64 rounded-2xl border border-black/[0.08] bg-white/95 p-1.5 dark:border-white/[0.1] dark:bg-[#14161c]/95">
                <div className="border-b border-black/[0.06] px-3 py-2.5 dark:border-white/[0.08]">
                  <p className="truncate text-sm font-semibold text-[#1d1d1f] dark:text-white">
                    {user.displayName}
                  </p>
                  <p className="truncate text-xs text-[#6e6e73] dark:text-[#86868b]">
                    @{user.username} · Level {user.level} · {user.role}
                  </p>
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    data-testid="nav-my-profile-btn"
                    onClick={() => {
                      setAccountOpen(false);
                      onNavigate('profile');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.08]"
                  >
                    <UserIcon className="h-4 w-4 text-[#6e6e73] dark:text-[#a1a1a6]" />
                    <span>My Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onNavigate('library');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.08]"
                  >
                    <Library className="h-4 w-4 text-[#6e6e73] dark:text-[#a1a1a6]" />
                    <span>Dashboard &amp; Library</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onOpenSearch();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.08]"
                  >
                    <Search className="h-4 w-4 text-[#6e6e73] dark:text-[#a1a1a6]" />
                    <span>Search Catalogue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.08]"
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-4 w-4 text-[#a1a1a6]" />
                    ) : (
                      <Moon className="h-4 w-4 text-[#6e6e73]" />
                    )}
                    <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode</span>
                  </button>
                  <a
                    href="/api/deliverables/zip"
                    download="MTP-GAMES-COMPLETE-PROJECT.zip"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:text-[#e5e5ea] dark:hover:bg-white/[0.08]"
                  >
                    <Download className="h-4 w-4 text-[#6e6e73] dark:text-[#a1a1a6]" />
                    <span>Download Project ZIP</span>
                  </a>
                </div>
                <div className="border-t border-black/[0.06] pt-1 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] text-[#1d1d1f] md:hidden dark:border-white/[0.12] dark:text-[#f5f5f7]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-black/[0.06] bg-[#f5f5f7]/95 px-4 py-3 md:hidden dark:border-white/[0.08] dark:bg-[#090a0f]/95">
          <div className="flex flex-col gap-1">
            {[
              ...navItems,
              ...(user ? [{ id: 'profile' as AppRoute, label: 'My Profile' }] : []),
              { id: 'admin' as AppRoute, label: 'Admin Console' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                  activeRoute === item.id
                    ? 'bg-black/[0.06] font-semibold text-[#1d1d1f] dark:bg-white/[0.1] dark:text-white'
                    : 'text-[#6e6e73] dark:text-[#a1a1a6]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="mt-2 flex items-center gap-2 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  onOpenAi();
                  setMobileOpen(false);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#0071e3]/30 bg-[#0071e3]/10 py-2 text-xs font-semibold text-[#0071e3] dark:border-[#0a84ff]/35 dark:bg-[#0a84ff]/15 dark:text-[#66b3ff]"
              >
                <Sparkles className="h-4 w-4" />
                <span>Ask AI</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  setMobileOpen(false);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-black/[0.08] py-2 text-xs font-medium text-[#1d1d1f] dark:border-white/[0.1] dark:text-[#e5e5ea]"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSearch();
                  setMobileOpen(false);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-black/[0.08] py-2 text-xs font-medium text-[#1d1d1f] dark:border-white/[0.1] dark:text-[#e5e5ea]"
              >
                <Search className="h-4 w-4" />
                <span>Search</span>
              </button>
            </div>
            <div className="pt-1.5">
              <PWAInstallButton variant="drawer" onAction={() => setMobileOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  CheckCircle2,
  Download,
  FileText,
  Film,
  Gamepad2,
  LifeBuoy,
  Newspaper,
  Search,
  Shield,
  Sparkles,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch, setSessionToken } from '../lib/firebase';
import { AdminGameStudio, type AdminStudioEditTarget } from './AdminGameStudio';
import { ResilientImage } from './BrandMark';
import { PlatformBadgeRow } from './PlatformIcons';
import { FEATURED_HERO_LIMIT, rankFeaturedHeroGames } from '../utils/catalogueLogic';
import type { AuditLogItem, GameItem, SupportTicketItem, UserProfile } from '../types/mtp';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

interface AdminNewsItem {
  id: number;
  title: string;
  category: string;
  summary: string;
  author: string;
  publishedAt: string;
}

interface AdminAnalyticsPayload {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    totalGames: number;
    freeGames: number;
    paidGames: number;
    openSourceGames: number;
    totalDownloads: number;
    installedGames: number;
    totalCalls: number;
    totalCallMinutes: number;
    openTickets: number;
  };
  genreDistribution: Record<string, number>;
  callTypeBreakdown: Record<string, number>;
  popularGames: Array<{ title: string; downloads: number; genre: string }>;
  users: Array<{
    id: number;
    username: string;
    displayName: string;
    email: string;
    role: string;
    level: number;
    xp: number;
    status: string;
    createdAt: string;
  }>;
  tickets: SupportTicketItem[];
  reportedMessages: Array<{ id: number; senderName: string; content: string; createdAt: string }>;
  newsArticles?: AdminNewsItem[];
  auditLogs: AuditLogItem[];
}

interface AdminDashboardViewProps {
  user: UserProfile | null;
  games: GameItem[];
  onAuthenticated: (user: UserProfile) => void;
  onRefreshCatalogue: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type AdminSection =
  | 'analytics'
  | 'featured'
  | 'games'
  | 'users'
  | 'tickets'
  | 'news'
  | 'audit';

export function AdminDashboardView({
  user,
  games,
  onAuthenticated,
  onRefreshCatalogue,
  onNotify,
}: AdminDashboardViewProps) {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const [section, setSection] = useState<AdminSection>('analytics');
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [bootstrapStatus, setBootstrapStatus] = useState<{ claimed: boolean; hasEnvPasscode: boolean } | null>(null);
  const [setupEmail, setSetupEmail] = useState('');
  const [setupName, setSetupName] = useState('MTP Lead Administrator');
  const [setupPassword, setSetupPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Featured manager state
  const [featuredSearch, setFeaturedSearch] = useState('');
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<number | null>(null);
  const [studioJump, setStudioJump] = useState<AdminStudioEditTarget | null>(null);

  // Users filter state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'moderator' | 'user'>('all');

  // Tickets & Moderation filter state
  const [ticketFilter, setTicketFilter] = useState<'open' | 'all'>('open');
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  // News Form State
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState('Platform Update');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsBody, setNewsBody] = useState('');

  // Audit filter state
  const [auditSearch, setAuditSearch] = useState('');

  const isAdmin = user?.role === 'admin';

  const loadAnalytics = async () => {
    try {
      const res = await apiFetch('/api/admin/analytics');
      if (res.ok) {
        setAnalytics(await res.json());
      }
    } catch {
      // handled
    }
  };

  useEffect(() => {
    fetch('/api/admin/bootstrap-status')
      .then((r) => r.json())
      .then(setBootstrapStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadAnalytics();
    }
  }, [isAdmin]);

  const featuredGames = useMemo(
    () => rankFeaturedHeroGames(games.filter((g) => g.isFeatured)),
    [games],
  );
  const liveHeroCount = Math.min(featuredGames.length, FEATURED_HERO_LIMIT);
  const featuredSlotsFull = featuredGames.length >= FEATURED_HERO_LIMIT;

  const nonFeaturedCandidates = useMemo(() => {
    const q = featuredSearch.trim().toLowerCase();
    return games
      .filter((g) => !g.isFeatured)
      .filter((g) => {
        if (!q) return true;
        return (
          g.title.toLowerCase().includes(q) ||
          g.genre.toLowerCase().includes(q) ||
          g.developer.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.downloadCount - a.downloadCount)
      .slice(0, 18);
  }, [games, featuredSearch]);

  const filteredUsers = useMemo(() => {
    const list = analytics?.users || [];
    const q = userSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [analytics?.users, userSearch, roleFilter]);

  const filteredTickets = useMemo(() => {
    const list = analytics?.tickets || [];
    if (ticketFilter === 'open') return list.filter((t) => t.status !== 'resolved');
    return list;
  }, [analytics?.tickets, ticketFilter]);

  const filteredAuditLogs = useMemo(() => {
    const list = analytics?.auditLogs || [];
    const q = auditSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (l) =>
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q),
    );
  }, [analytics?.auditLogs, auditSearch]);

  const handleAdminSetupOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    try {
      const shouldBootstrap = !bootstrapStatus?.claimed || bootstrapStatus?.hasEnvPasscode;
      const endpoint = shouldBootstrap ? '/api/admin/bootstrap' : '/api/auth/login';
      const payload = shouldBootstrap
        ? { email: setupEmail, displayName: setupName, password: setupPassword }
        : { email: setupEmail, password: setupPassword };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Administrator authentication failed.');
        return;
      }
      if (data.user?.role !== 'admin') {
        setAuthError('This account does not have administrator privileges.');
        return;
      }
      setSessionToken(data.token);
      onAuthenticated(data.user);
      onNotify('Administrator session verified.');
    } catch {
      setAuthError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  if (!isAdmin) {
    const canBootstrap = bootstrapStatus ? !bootstrapStatus.claimed : true;
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-3xl border border-black/[0.08] bg-white p-7 shadow-xl dark:border-white/[0.09] dark:bg-[#111216]">
          <div className="flex items-center gap-2 text-[#0071e3] dark:text-[#66b3ff]">
            <Shield className="h-4 w-4" />
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Protected Admin Console
            </span>
          </div>
          <h1 className="font-display mt-2.5 text-2xl font-bold tracking-tight text-[#1d1d1f] dark:text-white">
            {canBootstrap ? 'Claim Admin Account' : 'Administrator Sign In'}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6e6e73] dark:text-[#a1a1a6]">
            {canBootstrap
              ? 'No administrator password is hardcoded. Create the first admin account with a strong password (8+ chars); setup locks automatically once claimed.'
              : 'Sign in with your administrator credentials to manage games, official stores, featured spotlights, users, and moderation.'}
          </p>

          <form onSubmit={handleAdminSetupOrLogin} className="mt-5 space-y-3.5">
            {canBootstrap && (
              <div>
                <label htmlFor="adm-name" className="mb-1 block text-xs font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                  Admin Display Name
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-black/[0.12] bg-black/[0.02] px-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.14] dark:bg-white/[0.04] dark:text-white"
                />
              </div>
            )}
            <div>
              <label htmlFor="adm-email" className="mb-1 block text-xs font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                Administrator Email
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                placeholder="admin@mtp.games"
                className="h-10 w-full rounded-xl border border-black/[0.12] bg-black/[0.02] px-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.14] dark:bg-white/[0.04] dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="adm-pass" className="mb-1 block text-xs font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                {canBootstrap ? 'Create Admin Password (8+ chars)' : 'Admin Password'}
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                placeholder="Enter strong password"
                className="h-10 w-full rounded-xl border border-black/[0.12] bg-black/[0.02] px-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.14] dark:bg-white/[0.04] dark:text-white"
              />
            </div>
            {authError && (
              <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-500">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-full bg-[#1d1d1f] text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 dark:bg-white dark:text-[#0b0c10]"
            >
              {busy
                ? 'Verifying...'
                : canBootstrap
                  ? 'Claim Admin & Lock Setup'
                  : 'Sign In to Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const handleToggleFeatured = async (game: GameItem, nextFeatured: boolean) => {
    if (nextFeatured && featuredSlotsFull) {
      onNotify(
        `All ${FEATURED_HERO_LIMIT} live Featured slots are full. Remove one first to pin "${game.title}".`,
      );
      return;
    }
    setTogglingFeaturedId(game.id);
    try {
      const res = await apiFetch(`/api/admin/games/${game.id}/featured`, {
        method: 'PATCH',
        body: JSON.stringify({ isFeatured: nextFeatured }),
      });
      if (res.ok) {
        await Promise.all([onRefreshCatalogue(), loadAnalytics()]);
        onNotify(
          nextFeatured
            ? `Pinned "${game.title}" to Featured & Recommended.`
            : `Removed "${game.title}" from Featured Spotlight.`,
        );
      } else {
        const data = await res.json().catch(() => ({}));
        onNotify(data.error || 'Could not update featured status.');
      }
    } finally {
      setTogglingFeaturedId(null);
    }
  };

  const handleRoleChange = async (userId: number, role: string) => {
    const res = await apiFetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      await loadAnalytics();
      onNotify('User role updated.');
    } else {
      const data = await res.json().catch(() => ({}));
      onNotify(data.error || 'Could not update role.');
    }
  };

  const handleResolveTicket = async (ticketId: number) => {
    const res = await apiFetch(`/api/admin/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'resolved',
        adminReply: replyDrafts[ticketId] || 'Resolved by MTP Support.',
      }),
    });
    if (res.ok) {
      await loadAnalytics();
      onNotify(`Ticket #${ticketId} marked resolved.`);
    }
  };

  const handleDismissMessageReport = async (messageId: number) => {
    const res = await apiFetch(`/api/admin/messages/${messageId}/dismiss`, {
      method: 'PATCH',
    });
    if (res.ok) {
      await loadAnalytics();
      onNotify('Report dismissed.');
    }
  };

  const handleRemoveReportedMessage = async (messageId: number) => {
    const res = await apiFetch(`/api/admin/messages/${messageId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadAnalytics();
      onNotify('Reported message removed.');
    }
  };

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/news', {
      method: 'POST',
      body: JSON.stringify({
        title: newsTitle,
        category: newsCategory,
        summary: newsSummary,
        body: newsBody,
      }),
    });
    if (res.ok) {
      setNewsTitle('');
      setNewsSummary('');
      setNewsBody('');
      await loadAnalytics();
      onNotify('News article published.');
    }
  };

  const handleDeleteNews = async (id: number, title: string) => {
    const res = await apiFetch(`/api/admin/news/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadAnalytics();
      onNotify(`Deleted "${title}".`);
    }
  };

  const genreLabels = analytics ? Object.keys(analytics.genreDistribution) : [];
  const genreValues = analytics ? Object.values(analytics.genreDistribution) : [];
  const openTicketCount = analytics?.kpis.openTickets ?? 0;
  const reportedCount = analytics?.reportedMessages.length ?? 0;

  const surfaceClass =
    'rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#111216]';
  const chartTextColor = isDark ? '#a1a1a6' : '#6e6e73';
  const chartGridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

  const tabs: Array<{ id: AdminSection; label: string; icon: typeof Shield; badge?: number | string }> = [
    { id: 'analytics', label: 'Overview', icon: Shield },
    { id: 'featured', label: 'Featured', icon: Star, badge: `${liveHeroCount}/${FEATURED_HERO_LIMIT}` },
    { id: 'games', label: 'Games Studio', icon: Gamepad2, badge: games.length },
    { id: 'users', label: 'Users & Roles', icon: Users, badge: analytics?.users.length },
    { id: 'tickets', label: 'Moderation', icon: LifeBuoy, badge: openTicketCount + reportedCount },
    { id: 'news', label: 'News', icon: Newspaper, badge: analytics?.newsArticles?.length },
    { id: 'audit', label: 'Audit Logs', icon: FileText },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/[0.08] pb-5 dark:border-white/[0.08]">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#0071e3] dark:text-[#66b3ff]">
            Administration
          </p>
          <h1 className="font-display mt-1 text-3xl font-extrabold tracking-tight text-[#1d1d1f] dark:text-white">
            MTP Admin Console
          </h1>
          <p className="mt-1 text-sm text-[#6e6e73] dark:text-[#a1a1a6]">
            Manage games, official store links, featured spotlights, players, moderation, and news.
          </p>
        </div>
        <a
          href="/api/deliverables/zip"
          download="MTP-GAMES-COMPLETE-PROJECT.zip"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#1d1d1f] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-[#0b0c10]"
        >
          <Download className="h-4 w-4" />
          <span>Export Project &amp; SQL ZIP</span>
        </a>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1d1d1f] text-white dark:bg-white dark:text-[#0b0c10]'
                  : 'border border-black/[0.08] bg-white text-[#6e6e73] hover:text-[#1d1d1f] dark:border-white/[0.1] dark:bg-[#111216] dark:text-[#a1a1a6] dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              {(typeof t.badge === 'string' || (typeof t.badge === 'number' && t.badge > 0)) && (
                <span
                  className={`font-mono-tabular rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    active
                      ? 'bg-white/20 text-white dark:bg-black/15 dark:text-[#0b0c10]'
                      : 'bg-black/[0.06] text-[#1d1d1f] dark:bg-white/[0.1] dark:text-white'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. OVERVIEW / ANALYTICS */}
      {section === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total Games', val: analytics.kpis.totalGames, go: 'games' as AdminSection },
              { label: 'Featured', val: `${liveHeroCount}/${FEATURED_HERO_LIMIT}`, go: 'featured' as AdminSection },
              { label: 'Registered Users', val: analytics.kpis.totalUsers, go: 'users' as AdminSection },
              { label: 'Active Players', val: analytics.kpis.activeUsers, go: 'users' as AdminSection },
              { label: 'Open Tickets', val: analytics.kpis.openTickets, go: 'tickets' as AdminSection },
              { label: 'Flagged Msgs', val: reportedCount, go: 'tickets' as AdminSection },
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => setSection(k.go)}
                className={`${surfaceClass} p-4 text-left transition-colors hover:border-black/20 dark:hover:border-white/20`}
              >
                <p className="text-[11px] font-medium text-[#6e6e73] dark:text-[#86868b]">
                  {k.label}
                </p>
                <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-[#1d1d1f] dark:text-white">
                  {k.val}
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className={`${surfaceClass} p-6 lg:col-span-8`}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#1d1d1f] dark:text-white">
                  Catalogue by Genre
                </h2>
                <span className="font-mono-tabular text-[11px] text-[#86868b]">
                  {analytics.kpis.totalGames} titles
                </span>
              </div>
              <div className="h-72">
                <Bar
                  data={{
                    labels: genreLabels,
                    datasets: [
                      {
                        label: 'Titles',
                        data: genreValues,
                        backgroundColor: isDark ? '#66b3ff' : '#0071e3',
                        borderRadius: 6,
                      },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                      x: {
                        ticks: { color: chartTextColor, font: { size: 11 } },
                        grid: { display: false },
                      },
                      y: {
                        ticks: { color: chartTextColor, font: { size: 11 } },
                        grid: { color: chartGridColor },
                      },
                    },
                  }}
                />
              </div>
            </div>

            <div className={`${surfaceClass} p-6 lg:col-span-4`}>
              <h2 className="font-display mb-4 text-base font-bold text-[#1d1d1f] dark:text-white">
                Licensing Breakdown
              </h2>
              <div className="flex h-72 items-center justify-center">
                <Doughnut
                  data={{
                    labels: ['Paid Commercial', 'Free Commercial', 'Open-Source'],
                    datasets: [
                      {
                        data: [
                          analytics.kpis.paidGames,
                          Math.max(0, analytics.kpis.freeGames - analytics.kpis.openSourceGames),
                          analytics.kpis.openSourceGames,
                        ],
                        backgroundColor: ['#0071e3', '#34d399', '#a78bfa'],
                        borderWidth: 0,
                      },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'bottom',
                        labels: { color: chartTextColor, boxWidth: 12, padding: 14, font: { size: 11 } },
                      },
                    },
                  }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className={`${surfaceClass} p-6 lg:col-span-7`}>
              <h2 className="font-display mb-3 text-base font-bold text-[#1d1d1f] dark:text-white">
                Most Popular Titles
              </h2>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {analytics.popularGames.map((g, idx) => (
                  <div key={g.title} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular w-5 text-[#86868b]">{idx + 1}.</span>
                      <span className="truncate font-semibold text-[#1d1d1f] dark:text-white">
                        {g.title}
                      </span>
                      <span className="hidden text-[11px] text-[#86868b] sm:inline">{g.genre}</span>
                    </div>
                    <span className="font-mono-tabular font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {g.downloads.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className={`${surfaceClass} flex flex-col justify-between p-6 lg:col-span-5`}>
              <div>
                <h2 className="font-display text-base font-bold text-[#1d1d1f] dark:text-white">
                  Quick Actions
                </h2>
                <p className="mt-1 text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
                  Jump straight into frequent management workflows.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSection('games')}
                    className="flex items-center justify-between rounded-xl border border-black/[0.08] bg-black/[0.02] px-4 py-3 text-left text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:hover:bg-white/[0.07]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Gamepad2 className="h-4 w-4 text-[#0071e3] dark:text-[#66b3ff]" />
                      Add or edit games &amp; official store links
                    </span>
                    <span className="text-[#86868b]">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('featured')}
                    className="flex items-center justify-between rounded-xl border border-black/[0.08] bg-black/[0.02] px-4 py-3 text-left text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:hover:bg-white/[0.07]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Star className="h-4 w-4 text-amber-400" />
                      Curate Featured &amp; Recommended ({liveHeroCount}/{FEATURED_HERO_LIMIT})
                    </span>
                    <span className="text-[#86868b]">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('tickets')}
                    className="flex items-center justify-between rounded-xl border border-black/[0.08] bg-black/[0.02] px-4 py-3 text-left text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.05] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:hover:bg-white/[0.07]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <LifeBuoy className="h-4 w-4 text-emerald-500" />
                      Review tickets &amp; flagged chat ({openTicketCount + reportedCount})
                    </span>
                    <span className="text-[#86868b]">→</span>
                  </button>
                </div>
              </div>
              <p className="mt-4 text-[11px] text-[#86868b]">
                {analytics.kpis.installedGames} installed library entries · {analytics.kpis.totalCallMinutes} total call minutes
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2. FEATURED & RECOMMENDED MANAGER */}
      {section === 'featured' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={`${surfaceClass} p-6 lg:col-span-7`}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
                  Featured Spotlight ({liveHeroCount} / {FEATURED_HERO_LIMIT} live)
                </h2>
                <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
                  Only the {FEATURED_HERO_LIMIT} live titles you choose appear in the Store &ldquo;Featured &amp; Recommended&rdquo; hero carousel. Remove one to pin another.
                </p>
              </div>
              <Sparkles className="h-5 w-5 shrink-0 text-amber-400" />
            </div>

            {featuredGames.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#86868b]">
                No titles are currently pinned. Add games from the right panel.
              </p>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {featuredGames.map((g, idx) => {
                  const busyRow = togglingFeaturedId === g.id;
                  const isLiveInHero = idx < FEATURED_HERO_LIMIT;
                  const autoplayTrailer = (g.trailers || []).find(
                    (tr) => tr.kind === 'hls' || tr.kind === 'mp4' || tr.kind === 'youtube',
                  );
                  return (
                    <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black">
                          <ResilientImage
                            src={g.coverArt}
                            fallbackSrc={g.heroBanner}
                            alt={g.title}
                            variant="card"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-[#1d1d1f] dark:text-white">
                              {g.title}
                            </p>
                            <span
                              className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider ${
                                isLiveInHero
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[#86868b]'
                              }`}
                            >
                              {isLiveInHero ? `Live #${idx + 1}` : 'Reserve'}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#86868b]">
                            <span>{g.genre}</span>
                            <PlatformBadgeRow platforms={g.platforms} compact />
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                autoplayTrailer
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              <Film className="h-3 w-3" />
                              {autoplayTrailer
                                ? `Autoplay: ${autoplayTrailer.kind.toUpperCase()}`
                                : 'No autoplay video'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStudioJump({
                              gameId: g.id,
                              tab: 'media',
                              scrollToTrailers: true,
                              nonce: Date.now(),
                            });
                            setSection('games');
                          }}
                          className="rounded-full border border-[#0071e3]/35 bg-[#0071e3]/10 px-3 py-1.5 text-xs font-semibold text-[#0071e3] transition-colors hover:bg-[#0071e3]/20 dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/15 dark:text-[#0a84ff]"
                        >
                          {autoplayTrailer ? 'Edit Autoplay' : 'Add Autoplay'}
                        </button>
                        <button
                          type="button"
                          disabled={busyRow}
                          onClick={() => void handleToggleFeatured(g, false)}
                          className="rounded-full border border-black/[0.1] px-3 py-1.5 text-xs font-semibold text-[#6e6e73] transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50 dark:border-white/[0.14] dark:text-[#a1a1a6]"
                        >
                          {busyRow ? 'Updating...' : 'Remove'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className={`${surfaceClass} p-6 lg:col-span-5`}>
            <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
              Add to Featured
            </h2>
            <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
              Search any catalogue title to pin it to one of the {FEATURED_HERO_LIMIT} live hero slots.
            </p>
            {featuredSlotsFull && (
              <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                All {FEATURED_HERO_LIMIT} live slots are full. Remove a game on the left before pinning another.
              </div>
            )}
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
              <input
                type="search"
                value={featuredSearch}
                onChange={(e) => setFeaturedSearch(e.target.value)}
                placeholder="Search games to feature..."
                className="h-9 w-full rounded-xl border border-black/[0.1] bg-black/[0.02] pl-9 pr-3 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
              />
            </div>

            <div className="mt-3 max-h-[520px] divide-y divide-black/[0.06] overflow-y-auto pr-1 dark:divide-white/[0.07]">
              {nonFeaturedCandidates.map((g) => {
                const busyRow = togglingFeaturedId === g.id;
                return (
                  <div key={g.id} className="flex items-center justify-between gap-2.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                        {g.title}
                      </p>
                      <p className="truncate text-[11px] text-[#86868b]">
                        {g.genre} · {g.developer}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyRow || featuredSlotsFull}
                      onClick={() => void handleToggleFeatured(g, true)}
                      title={
                        featuredSlotsFull
                          ? `Remove one of the ${FEATURED_HERO_LIMIT} live games first`
                          : `Pin "${g.title}" to Featured`
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0071e3] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:bg-black/15 disabled:text-[#6e6e73] dark:disabled:bg-white/10 dark:disabled:text-[#86868b]"
                    >
                      <Star className="h-3 w-3" />
                      <span>{busyRow ? '...' : featuredSlotsFull ? 'Full' : 'Pin'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. GAMES STUDIO */}
      {section === 'games' && (
        <AdminGameStudio
          games={games}
          onRefreshCatalogue={onRefreshCatalogue}
          onReloadAnalytics={loadAnalytics}
          onNotify={onNotify}
          initialEditTarget={studioJump}
        />
      )}

      {/* 4. USERS & ROLES */}
      {section === 'users' && analytics && (
        <div className={`${surfaceClass} p-6`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
                Users &amp; Roles ({filteredUsers.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
                Manage member permissions. Your own administrator role is protected from accidental removal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search player or email..."
                  className="h-9 rounded-full border border-black/[0.1] bg-black/[0.02] pl-9 pr-3 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
                />
              </div>
              {(['all', 'admin', 'moderator', 'user'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold capitalize transition-colors ${
                    roleFilter === r
                      ? 'bg-[#1d1d1f] text-white dark:bg-white dark:text-[#0b0c10]'
                      : 'bg-black/[0.04] text-[#6e6e73] hover:text-[#1d1d1f] dark:bg-white/[0.06] dark:text-[#a1a1a6] dark:hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/[0.08] text-[#86868b] dark:border-white/[0.08]">
                <tr>
                  <th className="py-2.5">Player</th>
                  <th className="py-2.5">Email</th>
                  <th className="py-2.5">Level / XP</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5 text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === user.id;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 font-semibold text-[#1d1d1f] dark:text-white">
                        {u.displayName}{' '}
                        <span className="font-normal text-[#86868b]">@{u.username}</span>
                        {isSelf && (
                          <span className="ml-2 rounded bg-[#0071e3]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0071e3] dark:text-[#66b3ff]">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-[#6e6e73] dark:text-[#a1a1a6]">{u.email}</td>
                      <td className="font-mono-tabular py-3 text-[#1d1d1f] dark:text-[#f5f5f7]">
                        Lvl {u.level} · {u.xp} XP
                      </td>
                      <td className="py-3 capitalize text-[#6e6e73] dark:text-[#a1a1a6]">
                        {u.status}
                      </td>
                      <td className="py-3 text-right">
                        <select
                          aria-label={`Role for ${u.username}`}
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => void handleRoleChange(u.id, e.target.value)}
                          className="h-8 rounded-lg border border-black/[0.12] bg-white px-2.5 text-xs text-[#1d1d1f] disabled:opacity-60 dark:border-white/[0.14] dark:bg-[#0b0c10] dark:text-white"
                        >
                          <option value="user">user</option>
                          <option value="moderator">moderator</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. SUPPORT & MODERATION */}
      {section === 'tickets' && analytics && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={`${surfaceClass} p-6 lg:col-span-7`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
                Support Tickets ({filteredTickets.length})
              </h2>
              <div className="flex gap-1.5">
                {(['open', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTicketFilter(f)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
                      ticketFilter === f
                        ? 'bg-[#1d1d1f] text-white dark:bg-white dark:text-[#0b0c10]'
                        : 'bg-black/[0.04] text-[#6e6e73] dark:bg-white/[0.06] dark:text-[#a1a1a6]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#86868b]">
                {ticketFilter === 'open' ? 'No open support tickets right now.' : 'No support tickets yet.'}
              </p>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {filteredTickets.map((t) => (
                  <div key={t.id} className="space-y-2 py-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1d1d1f] dark:text-white">
                        #{t.id} · {t.subject}{' '}
                        <span className="font-normal text-[#86868b]">({t.category})</span>
                      </span>
                      <span
                        className={`font-mono-tabular rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          t.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="text-[#86868b]">From: {t.userEmail}</p>
                    <p className="leading-relaxed text-[#1d1d1f]/85 dark:text-[#d1d1d6]">{t.message}</p>
                    {t.status !== 'resolved' ? (
                      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                        <input
                          type="text"
                          value={replyDrafts[t.id] || ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                          placeholder="Write admin resolution reply..."
                          className="h-9 flex-1 rounded-lg border border-black/[0.12] bg-black/[0.02] px-3 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleResolveTicket(t.id)}
                          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Resolve</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-emerald-600 dark:text-emerald-400">
                        Resolved: {t.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`${surfaceClass} p-6 lg:col-span-5`}>
            <h2 className="font-display mb-1 text-lg font-bold text-[#1d1d1f] dark:text-white">
              Reported Chat Messages ({analytics.reportedMessages.length})
            </h2>
            <p className="mb-4 text-xs text-[#6e6e73] dark:text-[#a1a1a6]">
              Review messages flagged by players in Comms.
            </p>
            {analytics.reportedMessages.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#86868b]">
                Moderation queue is clear.
              </p>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {analytics.reportedMessages.map((m) => (
                  <div key={m.id} className="space-y-2 py-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#1d1d1f] dark:text-white">
                        {m.senderName}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#86868b]">
                        {m.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="rounded-lg bg-black/[0.03] px-3 py-2 text-[#1d1d1f] dark:bg-white/[0.04] dark:text-[#e5e5ea]">
                      {m.content}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDismissMessageReport(m.id)}
                        className="rounded-lg border border-black/[0.1] px-2.5 py-1 text-[11px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f] dark:border-white/[0.14] dark:text-[#a1a1a6] dark:hover:text-white"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveReportedMessage(m.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. NEWS PUBLISHER */}
      {section === 'news' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handlePublishNews} className={`${surfaceClass} space-y-4 p-6 lg:col-span-6`}>
            <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
              Publish News Article
            </h2>
            <input
              type="text"
              required
              minLength={5}
              value={newsTitle}
              onChange={(e) => setNewsTitle(e.target.value)}
              placeholder="Article Headline"
              className="h-10 w-full rounded-xl border border-black/[0.12] bg-black/[0.02] px-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
            />
            <select
              value={newsCategory}
              onChange={(e) => setNewsCategory(e.target.value)}
              aria-label="News category"
              className="h-10 w-full rounded-xl border border-black/[0.12] bg-white px-3 text-sm text-[#1d1d1f] dark:border-white/[0.12] dark:bg-[#0b0c10] dark:text-white"
            >
              <option value="Platform Update">Platform Update</option>
              <option value="Tournaments">Tournaments</option>
              <option value="Patch Notes">Patch Notes</option>
              <option value="Editorial">Editorial</option>
            </select>
            <input
              type="text"
              required
              value={newsSummary}
              onChange={(e) => setNewsSummary(e.target.value)}
              placeholder="Short summary..."
              className="h-10 w-full rounded-xl border border-black/[0.12] bg-black/[0.02] px-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
            />
            <textarea
              rows={5}
              required
              value={newsBody}
              onChange={(e) => setNewsBody(e.target.value)}
              placeholder="Full article body..."
              className="w-full rounded-xl border border-black/[0.12] bg-black/[0.02] p-3 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
            />
            <button
              type="submit"
              className="h-10 rounded-full bg-[#0071e3] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0077ed]"
            >
              Publish Article
            </button>
          </form>

          <div className={`${surfaceClass} p-6 lg:col-span-6`}>
            <h2 className="font-display mb-4 text-lg font-bold text-[#1d1d1f] dark:text-white">
              Published Articles ({analytics?.newsArticles?.length ?? 0})
            </h2>
            {!analytics?.newsArticles?.length ? (
              <p className="py-10 text-center text-xs text-[#86868b]">No articles published yet.</p>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {analytics.newsArticles.map((art) => (
                  <div key={art.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1d1d1f] dark:text-white">{art.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#86868b]">
                        {art.category} · {art.publishedAt} · {art.author}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[#6e6e73] dark:text-[#a1a1a6]">
                        {art.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteNews(art.id, art.title)}
                      aria-label={`Delete ${art.title}`}
                      className="shrink-0 rounded-lg p-1.5 text-[#86868b] hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. AUDIT LOGS */}
      {section === 'audit' && analytics && (
        <div className={`${surfaceClass} p-6`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#1d1d1f] dark:text-white">
              Security &amp; Platform Audit Logs
            </h2>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter by actor, action, or details..."
                className="h-9 w-64 rounded-full border border-black/[0.1] bg-black/[0.02] pl-9 pr-3 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/[0.08] text-[#86868b] dark:border-white/[0.08]">
                <tr>
                  <th className="py-2">Timestamp</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Action</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {filteredAuditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="font-mono-tabular whitespace-nowrap py-2.5 pr-4 text-[#86868b]">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-medium text-[#1d1d1f] dark:text-white">
                      {log.actorName}
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap py-2.5 pr-4 text-[#0071e3] dark:text-[#66b3ff]">
                      {log.action}
                    </td>
                    <td className="py-2.5 text-[#6e6e73] dark:text-[#a1a1a6]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

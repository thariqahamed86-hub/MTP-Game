import { useState } from 'react';
import {
  Calendar,
  HelpCircle,
  Trophy,
  Monitor,
  CheckCircle2,
  Send,
  FileArchive,
} from 'lucide-react';
import { ResilientImage } from './BrandMark';
import { apiFetch } from '../lib/firebase';
import { useCurrency } from '../context/CurrencyContext';
import { localizeCurrencyText } from '../utils/catalogueLogic';
import type { GamingEventItem, NewsArticleItem, UserProfile } from '../types/mtp';

interface CommunityNewsSupportViewProps {
  news: NewsArticleItem[];
  events: GamingEventItem[];
  leaderboard: Array<{ id: number; username: string; displayName: string; avatarColor: string; xp: number; level: number }>;
  user: UserProfile | null;
  onNotify: (msg: string) => void;
}

const FAQS = [
  {
    q: 'Why do commercial games open an Official Store link instead of a direct ZIP download?',
    a: 'MTP Games strictly respects software copyright. Commercial titles link to verified official publisher stores, while open-source GPL/MIT games include SHA-256 verified packages for direct installation through the MTP Desktop Launcher.',
  },
  {
    q: 'How are voice and video calls secured?',
    a: 'Calls use genuine WebRTC peer-to-peer / SFU media encrypted with DTLS-SRTP. Camera and microphone access requires explicit browser permission, and MTP Games never records or stores call audio/video.',
  },
  {
    q: 'What is included in MTP-GAMES-COMPLETE-PROJECT.zip?',
    a: 'The complete full-stack web source, MySQL 8+ database dump (mtp_games_db.sql with 205+ games), Electron desktop launcher source, Python recommendation service, coturn STUN/TURN configuration, XAMPP setup guide, and 23-section final-year academic documentation.',
  },
];

export function CommunityNewsSupportView({
  news,
  events,
  leaderboard,
  user,
  onNotify,
}: CommunityNewsSupportViewProps) {
  const { currency } = useCurrency();
  const [ticketEmail, setTicketEmail] = useState(user?.email || '');
  const [ticketCategory, setTicketCategory] = useState('Desktop Launcher');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketStatus, setTicketStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setTicketStatus(null);
    try {
      const res = await apiFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          userEmail: user?.email || ticketEmail,
          category: ticketCategory,
          subject: ticketSubject,
          message: ticketMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTicketStatus(data.error || 'Could not submit ticket.');
        return;
      }
      setTicketSubject('');
      setTicketMessage('');
      setTicketStatus(`Ticket #${data.ticket.id} created and queued for support review.`);
      onNotify(`Support ticket #${data.ticket.id} submitted.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-12 px-4 py-8 sm:px-6 lg:px-8">
      {/* Desktop Launcher & Complete Project ZIP Banner */}
      <section className="grid grid-cols-1 gap-6 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 lg:grid-cols-12 dark:border-zinc-800 dark:bg-[#10101A]">
        <div className="space-y-3 lg:col-span-8">
          <p className="text-xs font-semibold text-violet-500">
            MTP ECOSYSTEM DELIVERABLES · DESKTOP LAUNCHER & SOURCE ARCHIVE
          </p>
          <h1 className="font-display text-3xl font-extrabold text-zinc-950 dark:text-white">
            Community, News, Support & Desktop Companion
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Download the complete packaged MTP Games ecosystem archive—including the Electron Windows/Linux Desktop Launcher, MySQL 8+ schema & 288-game SQL seed, Python recommendation engine, coturn TURN server configuration, and 23-section project documentation.
          </p>
        </div>
        <div className="flex flex-col justify-center gap-3 lg:col-span-4">
          <a
            href="/api/deliverables/zip"
            download="MTP-GAMES-COMPLETE-PROJECT.zip"
            className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
          >
            <FileArchive className="h-5 w-5" />
            <span>Download MTP-GAMES-COMPLETE-PROJECT.zip</span>
          </a>
          <p className="flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Monitor className="h-3.5 w-3.5" />
            <span>Includes Electron Launcher v2.4 + XAMPP SQL + Docs</span>
          </p>
        </div>
      </section>

      {/* Gaming News & Dispatches */}
      <section className="space-y-5">
        <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          Gaming News & Release Notes
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {news.map((article) => (
            <article
              key={article.id}
              className="overflow-hidden rounded-2xl border border-zinc-200/85 bg-white shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] dark:border-white/[0.08] dark:bg-[#10101A]"
            >
              <ResilientImage
                src={article.coverArt}
                alt={article.title}
                variant="hero"
                className="aspect-[16/9] w-full object-cover contrast-[1.02] saturate-[1.04]"
              />
              <div className="p-6">
                <p className="text-xs text-zinc-500">
                  {article.category} · {article.author} · {article.publishedAt}
                </p>
                <h3 className="font-display mt-2 text-xl font-bold text-zinc-950 dark:text-white">
                  {localizeCurrencyText(article.title, currency)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {localizeCurrencyText(article.body, currency)}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Tournaments / Events + Global XP Leaderboard */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
            Active Tournaments & Community Events
          </h2>
          <div className="space-y-3">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl border border-zinc-200/85 bg-white p-5 dark:border-white/[0.08] dark:bg-[#10101A]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="font-semibold text-violet-500">
                    {ev.eventType} · {ev.gameTitle}
                  </span>
                  <span className="font-mono-tabular flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {ev.startDate} to {ev.endDate}
                  </span>
                </div>
                <h3 className="font-display mt-1.5 text-lg font-bold text-zinc-950 dark:text-white">
                  {localizeCurrencyText(ev.title, currency)}
                </h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  {localizeCurrencyText(ev.description, currency)}
                </p>
                <p className="font-mono-tabular mt-3 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Prize Pool: {localizeCurrencyText(ev.prizePool, currency)} · {ev.participantsCount.toLocaleString()} players registered
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-zinc-950 dark:text-white">
            <Trophy className="h-5 w-5 text-violet-500" />
            <span>Global XP Leaderboard</span>
          </h2>
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#10101A]">
            {leaderboard.map((player, idx) => (
              <div key={player.id} className="flex items-center justify-between px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular w-5 text-xs font-bold text-zinc-400">
                    #{idx + 1}
                  </span>
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                    style={{ backgroundColor: player.avatarColor }}
                  >
                    {player.displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      {player.displayName}
                    </p>
                    <p className="text-xs text-zinc-500">@{player.username}</p>
                  </div>
                </div>
                <div className="font-mono-tabular text-right text-xs">
                  <p className="font-bold text-violet-500">{player.xp.toLocaleString()} XP</p>
                  <p className="text-zinc-500">Level {player.level}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Help Center, FAQ & Support Ticket Submission */}
      <section className="grid grid-cols-1 gap-8 border-t border-zinc-200 pt-10 lg:grid-cols-12 dark:border-zinc-800">
        <div className="space-y-4 lg:col-span-6">
          <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-zinc-950 dark:text-white">
            <HelpCircle className="h-5 w-5 text-violet-500" />
            <span>Help Centre & FAQ</span>
          </h2>
          <div className="space-y-3">
            {FAQS.map((item) => (
              <div
                key={item.q}
                className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#10101A]"
              >
                <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                  {item.q}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6">
          <form
            onSubmit={handleTicketSubmit}
            className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#10101A]"
          >
            <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-white">
              Submit a Support Ticket
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ticket-email" className="mb-1 block text-xs font-medium text-zinc-500">
                  Contact Email
                </label>
                <input
                  id="ticket-email"
                  type="email"
                  required
                  value={user?.email || ticketEmail}
                  onChange={(e) => setTicketEmail(e.target.value)}
                  disabled={Boolean(user?.email)}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm disabled:opacity-70 dark:border-zinc-700 dark:bg-[#07070B]"
                />
              </div>
              <div>
                <label htmlFor="ticket-cat" className="mb-1 block text-xs font-medium text-zinc-500">
                  Category
                </label>
                <select
                  id="ticket-cat"
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value)}
                  className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                >
                  <option value="Desktop Launcher">Desktop Launcher</option>
                  <option value="Voice & Video Calls">Voice & Video Calls</option>
                  <option value="Account & Security">Account & Security</option>
                  <option value="Game Licensing">Game Licensing</option>
                  <option value="General Support">General Support</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="ticket-subj" className="mb-1 block text-xs font-medium text-zinc-500">
                Subject
              </label>
              <input
                id="ticket-subj"
                type="text"
                required
                minLength={4}
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="Briefly describe your issue..."
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
              />
            </div>

            <div>
              <label htmlFor="ticket-msg" className="mb-1 block text-xs font-medium text-zinc-500">
                Message
              </label>
              <textarea
                id="ticket-msg"
                rows={4}
                required
                minLength={10}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Include operating system, game title, or steps to reproduce..."
                className="w-full rounded-lg border border-zinc-300 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
              />
            </div>

            {ticketStatus && (
              <p className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{ticketStatus}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Submitting...' : 'Create Support Ticket'}</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

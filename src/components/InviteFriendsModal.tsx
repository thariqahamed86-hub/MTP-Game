import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Search, Send, UserPlus, Users, X } from 'lucide-react';
import { mergeInvitableRoster, type FriendRosterInput, type InvitablePlayer, type OnlinePresencePeer } from '../utils/coplayRoom';
import type { UserProfile } from '../types/mtp';

interface InviteFriendsModalProps {
  open: boolean;
  roomCode: string;
  inviteUrl: string;
  activeGameTitle?: string | null;
  user: UserProfile | null;
  selfSocketId?: string;
  friends: FriendRosterInput[];
  onlinePresence: OnlinePresencePeer[];
  invitedKeys: string[];
  onSendInvite: (player: InvitablePlayer) => void;
  onAddFriend: (friendUserId: number) => Promise<void>;
  onCopyInviteUrl: () => Promise<void>;
  onCopyRoomCode: () => Promise<void>;
  onClose: () => void;
}

export function InviteFriendsModal({
  open,
  roomCode,
  inviteUrl,
  activeGameTitle,
  user,
  selfSocketId,
  friends,
  onlinePresence,
  invitedKeys,
  onSendInvite,
  onAddFriend,
  onCopyInviteUrl,
  onCopyRoomCode,
  onClose,
}: InviteFriendsModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOnline, setOnlyOnline] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const allRoster = useMemo(
    () =>
      mergeInvitableRoster({
        friends,
        onlinePresence,
        selfUserId: user?.id ?? null,
        selfSocketId: selfSocketId || null,
        searchQuery,
        onlyOnline: false,
      }),
    [friends, onlinePresence, user?.id, selfSocketId, searchQuery],
  );

  const onlineCount = useMemo(
    () => allRoster.filter((entry) => entry.isOnline).length,
    [allRoster],
  );

  const visibleRoster = useMemo(
    () => (onlyOnline ? allRoster.filter((entry) => entry.isOnline) : allRoster),
    [allRoster, onlyOnline],
  );

  if (!open) return null;

  const handleCopyUrlClick = async () => {
    await onCopyInviteUrl();
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleCopyCodeClick = async () => {
    await onCopyRoomCode();
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2200);
  };

  const handleAddFriendClick = async (friendUserId: number) => {
    setAddingId(friendUserId);
    try {
      await onAddFriend(friendUserId);
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Invite friends to Co-Play"
      data-testid="invite-friends-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-black/[0.1] bg-white text-[#1d1d1f] shadow-2xl dark:border-white/[0.12] dark:bg-[#10131c] dark:text-white"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.08] px-5 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-lg font-bold">
              Invite Friends to Play
            </h2>
            <p className="mt-0.5 text-xs text-[#6e6e73] dark:text-slate-400">
              {activeGameTitle
                ? `Room ${roomCode} · ${activeGameTitle}`
                : `Room ${roomCode} · Share link or send a direct live invite`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite friends dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.08] text-[#6e6e73] hover:bg-black/[0.05] dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Shareable Room Link & Code */}
        <div className="space-y-2.5 border-b border-black/[0.06] bg-[#f5f5f7] px-5 py-3.5 dark:border-white/[0.08] dark:bg-[#0b0e15]">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              aria-label="Co-Play invite link"
              onClick={(e) => e.currentTarget.select()}
              className="font-mono-tabular h-9 min-w-0 flex-1 rounded-xl border border-black/[0.1] bg-white px-3 text-xs text-[#1d1d1f] focus:outline-none dark:border-white/[0.12] dark:bg-[#111520] dark:text-slate-200"
            />
            <button
              type="button"
              onClick={handleCopyUrlClick}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#0071e3] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed]"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-[#6e6e73] dark:text-slate-400">
            <span>
              Room code:{' '}
              <strong className="font-mono-tabular text-[#1d1d1f] dark:text-white">
                {roomCode}
              </strong>
            </span>
            <button
              type="button"
              onClick={handleCopyCodeClick}
              className="inline-flex items-center gap-1 font-semibold text-[#0071e3] hover:underline dark:text-[#66b3ff]"
            >
              {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedCode ? 'Code Copied' : 'Copy Code'}</span>
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] px-5 py-3 dark:border-white/[0.08]">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search friends or live players..."
              aria-label="Search invitable friends"
              className="h-9 w-full rounded-xl border border-black/[0.1] bg-[#f5f5f7] pl-8 pr-3 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-[#090c12] dark:text-white"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-black/[0.08] bg-[#f5f5f7] p-1 dark:border-white/[0.1] dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setOnlyOnline(false)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                !onlyOnline
                  ? 'bg-[#0071e3] text-white'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              All ({allRoster.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyOnline(true)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                onlyOnline
                  ? 'bg-[#0071e3] text-white'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Online ({onlineCount})
            </button>
          </div>
        </div>

        {/* Friends & Live Players List */}
        <div className="mtp-scroll-thin flex-1 space-y-2 overflow-y-auto px-5 py-3.5">
          {visibleRoster.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-black/[0.12] py-10 text-center dark:border-white/[0.12]">
              <Users className="h-7 w-7 text-[#86868b]" />
              <p className="mt-2 text-xs font-semibold text-[#1d1d1f] dark:text-white">
                {onlyOnline ? 'No friends currently online' : 'No matching friends found'}
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-[#6e6e73] dark:text-slate-400">
                Copy the invite link above and send it to any friend to play together immediately.
              </p>
            </div>
          ) : (
            visibleRoster.map((player) => {
              const invited = invitedKeys.includes(player.key);
              return (
                <div
                  key={player.key}
                  data-testid="invite-roster-row"
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#f8f9fb] px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative shrink-0">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-full font-display text-sm font-bold text-white"
                        style={{ backgroundColor: player.avatarColor }}
                      >
                        {player.displayName.slice(0, 1).toUpperCase()}
                      </div>
                      <span
                        aria-hidden="true"
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#10131c] ${
                          player.isOnline ? 'bg-emerald-500' : 'bg-zinc-400'
                        }`}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-[#1d1d1f] dark:text-white">
                          {player.displayName}
                        </p>
                        {player.isFriend && (
                          <span className="text-[10px] font-semibold text-[#0071e3] dark:text-[#66b3ff]">
                            · Friend
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[#6e6e73] dark:text-slate-400">
                        {player.statusLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {user && player.canAddFriend && player.userId && (
                      <button
                        type="button"
                        disabled={addingId === player.userId}
                        onClick={() => handleAddFriendClick(player.userId!)}
                        aria-label={`Add ${player.displayName} as friend`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[11px] font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.04] disabled:opacity-60 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSendInvite(player)}
                      aria-label={`Invite ${player.displayName} to play`}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        invited
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0071e3] text-white hover:bg-[#0077ed]'
                      }`}
                    >
                      {invited ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                      <span>{invited ? 'Invited' : 'Invite'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

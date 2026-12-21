import { useEffect, useRef, useState } from 'react';
import {
  Film,
  ImagePlus,
  Loader2,
  Send,
  Smile,
  Sticker,
  X,
} from 'lucide-react';
import {
  EMOJI_GROUPS,
  STICKER_CATALOG,
  type StickerDefinition,
} from '../utils/chatRichMedia';
import { ChatStickerArt } from './ChatStickerArt';

export interface StagedChatAttachment {
  url: string;
  kind: 'image' | 'video';
  mimeType: string;
  fileName: string;
}

interface RichMessageComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSend: (payload: {
    text: string;
    attachment?: StagedChatAttachment | null;
    sticker?: StickerDefinition | null;
  }) => Promise<void> | void;
  placeholder: string;
  compact?: boolean;
  onNotify?: (msg: string) => void;
  onTyping?: (isTyping: boolean) => void;
}

export function RichMessageComposer({
  value,
  onChange,
  onSend,
  placeholder,
  compact = false,
  onNotify,
  onTyping,
}: RichMessageComposerProps) {
  const [openPopover, setOpenPopover] = useState<'emoji' | 'sticker' | null>(null);
  const [emojiGroupId, setEmojiGroupId] = useState(EMOJI_GROUPS[0].id);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [stickerFilter, setStickerFilter] = useState<'all' | 'gaming' | 'hype' | 'vibes'>('all');
  const [uploading, setUploading] = useState(false);
  const [attachment, setAttachment] = useState<StagedChatAttachment | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const uploadMediaFile = async (file: File) => {
    const validTypes = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'video/mp4',
      'video/webm',
    ];
    if (!validTypes.includes(file.type)) {
      onNotify?.('Choose a PNG, JPEG, WebP, GIF image or MP4/WebM video.');
      return;
    }

    setUploading(true);
    try {
      const res = await fetch('/api/chat/upload', {
        method: 'POST',
        headers: {
          'Content-Type': file.type,
          'x-filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify?.(data.error || 'Could not upload file.');
        return;
      }
      setAttachment({
        url: data.url,
        kind: data.kind,
        mimeType: data.mimeType,
        fileName: file.name,
      });
      setOpenPopover(null);
      inputRef.current?.focus();
    } catch {
      onNotify?.('Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current;
    if (!el) {
      onChange(`${value}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${emoji}${value.slice(end)}`;
    onChange(next);
    onTyping?.(next.length > 0);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSelectSticker = async (sticker: StickerDefinition) => {
    setOpenPopover(null);
    await onSend({ text: '', sticker });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() && !attachment) return;
    const pendingAttachment = attachment;
    setAttachment(null);
    setOpenPopover(null);
    await onSend({ text: value.trim(), attachment: pendingAttachment });
  };

  const filteredEmojis = emojiSearch.trim()
    ? EMOJI_GROUPS.flatMap((g) => g.emojis).filter((item) =>
        item.name.toLowerCase().includes(emojiSearch.trim().toLowerCase()),
      )
    : (EMOJI_GROUPS.find((g) => g.id === emojiGroupId) ?? EMOJI_GROUPS[0]).emojis;

  const filteredStickers =
    stickerFilter === 'all'
      ? STICKER_CATALOG
      : STICKER_CATALOG.filter((s) => s.category === stickerFilter);

  return (
    <div ref={rootRef} className="relative">
      {/* Emoji Picker Popover */}
      {openPopover === 'emoji' && (
        <div
          role="dialog"
          aria-label="Emoji picker"
          className={`absolute bottom-full z-40 mb-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-black/[0.08] bg-white p-3 shadow-2xl dark:border-white/[0.12] dark:bg-[#14161c] ${
            compact ? 'right-2' : 'left-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <input
              type="text"
              value={emojiSearch}
              onChange={(e) => setEmojiSearch(e.target.value)}
              placeholder="Search emoji..."
              aria-label="Search emojis"
              className="h-8 flex-1 rounded-lg border border-black/[0.08] bg-zinc-50 px-2.5 text-xs text-zinc-900 focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-[#0b0c10] dark:text-white"
            />
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close emoji picker"
              className="rounded-lg p-1 text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {!emojiSearch.trim() && (
            <div className="mb-2 flex items-center gap-1 overflow-x-auto pb-1">
              {EMOJI_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setEmojiGroupId(g.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    emojiGroupId === g.id
                      ? 'bg-[#0071e3] text-white'
                      : 'text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
          <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto pt-1">
            {filteredEmojis.map((item, idx) => (
              <button
                key={`${item.char}-${idx}`}
                type="button"
                onClick={() => insertEmoji(item.char)}
                aria-label={`Insert emoji ${item.name}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-110 hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
              >
                {item.char}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sticker Picker Popover */}
      {openPopover === 'sticker' && (
        <div
          role="dialog"
          aria-label="Sticker picker"
          className={`absolute bottom-full z-40 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-black/[0.08] bg-white p-3 shadow-2xl dark:border-white/[0.12] dark:bg-[#14161c] ${
            compact ? 'right-2' : 'left-2'
          }`}
        >
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-white">
              MTP Squad Stickers
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close sticker picker"
              className="rounded-lg p-1 text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mb-2.5 flex items-center gap-1">
            {(['all', 'gaming', 'hype', 'vibes'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setStickerFilter(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  stickerFilter === cat
                    ? 'bg-[#0071e3] text-white'
                    : 'text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.08]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid max-h-60 grid-cols-3 gap-2 overflow-y-auto pr-1">
            {filteredStickers.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                onClick={() => handleSelectSticker(sticker)}
                aria-label={`Send sticker ${sticker.label}`}
                className="flex flex-col items-center rounded-xl p-1 transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <ChatStickerArt stickerId={sticker.id} size="sm" />
                <span className="mt-1 max-w-full truncate text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                  {sticker.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Staged Media Attachment Preview */}
      {attachment && (
        <div
          data-testid="staged-chat-attachment"
          className="flex items-center justify-between gap-3 border-t border-black/[0.06] bg-zinc-50/90 px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#0b0c10]"
        >
          <div className="flex min-w-0 items-center gap-3">
            {attachment.kind === 'image' ? (
              <img
                src={attachment.url}
                alt={attachment.fileName}
                referrerPolicy="no-referrer"
                className="h-12 w-16 rounded-lg object-cover border border-black/10 dark:border-white/10"
              />
            ) : (
              <video
                src={attachment.url}
                muted
                playsInline
                className="h-12 w-16 rounded-lg bg-black object-cover border border-black/10 dark:border-white/10"
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                {attachment.fileName}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Ready to send {attachment.kind === 'video' ? 'video' : 'image'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAttachment(null)}
            aria-label="Remove attached media"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-black/[0.06] hover:text-zinc-700 dark:hover:bg-white/[0.1] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Composer Bar */}
      <form
        onSubmit={handleSubmit}
        className={`border-t ${
          compact
            ? 'space-y-2 border-white/[0.08] p-2.5'
            : 'flex items-center gap-1.5 border-black/[0.06] p-3.5 dark:border-white/[0.08]'
        }`}
      >
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          aria-label="Upload image file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadMediaFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm"
          className="hidden"
          aria-label="Upload video file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadMediaFile(f);
            e.target.value = '';
          }}
        />

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setOpenPopover((p) => (p === 'emoji' ? null : 'emoji'))}
            aria-label="Open emoji picker"
            aria-expanded={openPopover === 'emoji'}
            className={`flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-lg transition-colors ${
              openPopover === 'emoji'
                ? 'bg-[#0071e3]/15 text-[#0071e3] dark:text-[#0a84ff]'
                : compact
                  ? 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                  : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white'
            }`}
          >
            <Smile className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setOpenPopover((p) => (p === 'sticker' ? null : 'sticker'))}
            aria-label="Open sticker picker"
            aria-expanded={openPopover === 'sticker'}
            className={`flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-lg transition-colors ${
              openPopover === 'sticker'
                ? 'bg-[#0071e3]/15 text-[#0071e3] dark:text-[#0a84ff]'
                : compact
                  ? 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                  : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white'
            }`}
          >
            <Sticker className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => imageInputRef.current?.click()}
            aria-label="Attach image"
            className={`flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${
              compact
                ? 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white'
            }`}
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => videoInputRef.current?.click()}
            aria-label="Attach video"
            className={`flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${
              compact
                ? 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white'
            }`}
          >
            <Film className="h-4 w-4" />
          </button>
        </div>

        <div className={compact ? 'flex items-center gap-1.5' : 'flex min-w-0 flex-1 items-center gap-1.5'}>
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              onTyping?.(e.target.value.length > 0);
            }}
            onPaste={(e) => {
              const items = e.clipboardData?.items;
              if (!items) return;
              for (const item of items) {
                if (item.type.startsWith('image/') || item.type.startsWith('video/')) {
                  const file = item.getAsFile();
                  if (file) {
                    e.preventDefault();
                    uploadMediaFile(file);
                    break;
                  }
                }
              }
            }}
            placeholder={placeholder}
            aria-label={compact ? 'In-call message' : 'Type chat message'}
            className={`h-10 min-w-0 flex-1 rounded-xl border px-3.5 text-sm focus:border-[#0071e3] focus:outline-none ${
              compact
                ? 'h-9 border-zinc-800 bg-zinc-900 text-xs text-white'
                : 'border-black/[0.08] bg-zinc-50 text-zinc-950 dark:border-white/[0.1] dark:bg-[#090a0f] dark:text-white'
            }`}
          />

          <button
            type="submit"
            disabled={uploading || (!value.trim() && !attachment)}
            aria-label={compact ? 'Send in-call message' : 'Send message'}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0071e3] font-semibold text-white transition-colors hover:bg-[#0077ed] disabled:opacity-45 ${
              compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-sm'
            }`}
          >
            <Send className="h-4 w-4" />
            {!compact && <span className="hidden sm:inline">Send</span>}
          </button>
        </div>
      </form>
    </div>
  );
}

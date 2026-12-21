import { findStickerById } from '../utils/chatRichMedia';

interface ChatStickerArtProps {
  stickerId: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ChatStickerArt({ stickerId, size = 'md' }: ChatStickerArtProps) {
  const sticker = findStickerById(stickerId);
  if (!sticker) return null;

  const sizeClass =
    size === 'sm' ? 'h-16 w-16' : size === 'lg' ? 'h-32 w-32' : 'h-24 w-24';

  const renderGlyph = () => {
    switch (sticker.id) {
      case 'gg-crown':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path
              d="M10 44 L16 20 L27 32 L32 14 L37 32 L48 20 L54 44 Z"
              fill={sticker.accentColor}
              stroke="#FEF3C7"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <rect x="12" y="46" width="40" height="6" rx="3" fill="#FDE68A" />
            <circle cx="32" cy="12" r="3" fill="#FEF08A" />
          </svg>
        );
      case 'hype-fire':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path
              d="M34 8 C38 20 48 24 48 38 C48 49 40 56 31 56 C21 56 15 48 15 39 C15 30 22 25 25 19 C26 24 29 25 30 22 C31 16 32 12 34 8 Z"
              fill="#F97316"
              stroke="#FED7AA"
              strokeWidth="2"
            />
            <path
              d="M32 30 C37 34 39 39 39 44 C39 49 35 52 31 52 C26 52 24 48 24 43 C24 38 29 35 32 30 Z"
              fill="#FACC15"
            />
          </svg>
        );
      case 'heart-burst':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path
              d="M32 52 C32 52 10 38 10 23 C10 15 16 10 23 10 C27.5 10 30.5 12.5 32 16 C33.5 12.5 36.5 10 41 10 C48 10 54 15 54 23 C54 38 32 52 32 52 Z"
              fill="#EC4899"
              stroke="#FBCFE8"
              strokeWidth="2.5"
            />
            <path d="M18 20 Q20 16 24 16" stroke="#FDF2F8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          </svg>
        );
      case 'lol-tears':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <circle cx="32" cy="32" r="22" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="2" />
            <path d="M19 25 L26 22 M45 25 L38 22" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
            <path d="M21 36 Q32 48 43 36 Z" fill="#1E293B" />
            <path d="M15 28 Q10 34 15 38 Q19 34 15 28 Z" fill="#38BDF8" />
            <path d="M49 28 Q54 34 49 38 Q45 34 49 28 Z" fill="#38BDF8" />
          </svg>
        );
      case 'squad-up':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <rect x="10" y="20" width="44" height="24" rx="12" fill="#10B981" stroke="#A7F3D0" strokeWidth="2.5" />
            <path d="M20 27 V37 M15 32 H25" stroke="#064E3B" strokeWidth="3" strokeLinecap="round" />
            <circle cx="42" cy="29" r="2.6" fill="#064E3B" />
            <circle cx="47" cy="34" r="2.6" fill="#064E3B" />
          </svg>
        );
      case 'clutch-aim':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <circle cx="32" cy="32" r="20" fill="none" stroke="#FCA5A5" strokeWidth="3" />
            <circle cx="32" cy="32" r="10" fill="none" stroke="#EF4444" strokeWidth="3" />
            <circle cx="32" cy="32" r="4" fill="#FECACA" />
            <path d="M32 6 V16 M32 48 V58 M6 32 H16 M48 32 H58" stroke="#FCA5A5" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );
      case 'confetti-win':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path d="M20 14 H44 V28 C44 36 38 41 32 41 C26 41 20 36 20 28 Z" fill="#FACC15" stroke="#FEF9C3" strokeWidth="2" />
            <path d="M20 18 H13 C13 26 16 30 20 30 M44 18 H51 C51 26 48 30 44 30" fill="none" stroke="#FDE047" strokeWidth="2.5" />
            <rect x="28" y="41" width="8" height="8" fill="#EAB308" />
            <rect x="20" y="49" width="24" height="5" rx="2" fill="#FEF08A" />
          </svg>
        );
      case 'anime-star':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path
              d="M32 8 L38 24 L56 26 L42 37 L46 54 L32 45 L18 54 L22 37 L8 26 L26 24 Z"
              fill="#C084FC"
              stroke="#F3E8FF"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="27" cy="31" r="2.2" fill="#1E1B4B" />
            <circle cx="37" cy="31" r="2.2" fill="#1E1B4B" />
            <path d="M29 36 Q32 39 35 36" stroke="#1E1B4B" strokeWidth="2" fill="none" strokeLinecap="round" />
          </svg>
        );
      case 'chill-coffee':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path d="M16 26 H44 V42 C44 48 38 52 30 52 C22 52 16 48 16 42 Z" fill="#FDE68A" stroke="#FEF3C7" strokeWidth="2" />
            <path d="M44 30 H49 C52 30 53 33 53 36 C53 39 51 41 44 41" fill="none" stroke="#FEF3C7" strokeWidth="2.5" />
            <path d="M24 14 Q26 18 24 22 M32 12 Q34 16 32 20 M40 14 Q42 18 40 22" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </svg>
        );
      case 'mic-drop':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <rect x="24" y="10" width="16" height="26" rx="8" fill="#60A5FA" stroke="#DBEAFE" strokeWidth="2.5" />
            <path d="M16 28 C16 37 23 44 32 44 C41 44 48 37 48 28" fill="none" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" />
            <path d="M32 44 V54 M22 54 H42" stroke="#DBEAFE" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );
      case 'pizza-break':
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path d="M12 16 L52 24 L26 54 Z" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M12 16 Q34 14 52 24" stroke="#F97316" strokeWidth="6" strokeLinecap="round" fill="none" />
            <circle cx="28" cy="30" r="3.5" fill="#EF4444" />
            <circle cx="37" cy="33" r="3" fill="#EF4444" />
            <circle cx="27" cy="41" r="2.8" fill="#EF4444" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 64 64" className="h-1/2 w-1/2" aria-hidden="true">
            <path
              d="M36 8 L16 35 H30 L26 56 L48 28 H34 Z"
              fill="#22D3EE"
              stroke="#ECFEFF"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        );
    }
  };

  return (
    <div
      className={`${sizeClass} relative flex shrink-0 select-none flex-col items-center justify-between overflow-hidden rounded-2xl border border-white/15 p-2 shadow-md transition-transform duration-150 hover:scale-[1.04]`}
      style={{
        background: `linear-gradient(145deg, ${sticker.bgFrom}, ${sticker.bgTo})`,
      }}
      title={sticker.label}
    >
      <div className="flex flex-1 w-full items-center justify-center">
        {renderGlyph()}
      </div>
      <span
        className={`w-full truncate text-center font-display font-extrabold tracking-wide text-white ${
          size === 'sm' ? 'text-[9px]' : 'text-[10px]'
        }`}
        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.65)' }}
      >
        {sticker.caption}
      </span>
    </div>
  );
}

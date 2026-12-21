import { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Play, AlertCircle, Film, Maximize2, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { ResilientImage } from './BrandMark';
import {
  formatResolutionTier,
  getPrimaryHighResUrl,
  isSubHdPoster,
} from '../utils/mediaHelpers';
import type { TrailerItem } from '../types/mtp';

interface HlsQualityLevel {
  index: number;
  height: number;
  width: number;
  bitrate: number;
}

interface GameTrailerPlayerProps {
  trailer: TrailerItem;
  fallbackPoster?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
}

export function GameTrailerPlayer({
  trailer,
  fallbackPoster,
  autoPlay = false,
  onEnded,
}: GameTrailerPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const [ytActive, setYtActive] = useState(autoPlay);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [qualityLevels, setQualityLevels] = useState<HlsQualityLevel[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);
  const [activeResolution, setActiveResolution] = useState<string>('');
  const [isAutoMuted, setIsAutoMuted] = useState(false);

  const resolvedPoster = useMemo(() => {
    if (trailer.poster && !isSubHdPoster(trailer.poster)) {
      return trailer.poster;
    }
    return fallbackPoster || trailer.poster || '';
  }, [trailer.poster, fallbackPoster]);

  const highResVideoPoster = useMemo(() => {
    if (!resolvedPoster) return undefined;
    return getPrimaryHighResUrl(resolvedPoster, 'hero');
  }, [resolvedPoster]);

  useEffect(() => {
    setYtActive(autoPlay);
    setStreamError(null);
    setQualityLevels([]);
    setSelectedLevel(-1);
    setActiveResolution('');
    setIsAutoMuted(false);
  }, [trailer.url, autoPlay]);

  useEffect(() => {
    if (trailer.kind !== 'hls' && trailer.kind !== 'mp4') return;
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;
    let cancelled = false;
    hlsRef.current = null;
    setStreamError(null);
    setIsAutoMuted(false);

    const startAutoPlayback = () => {
      if (cancelled || !autoPlay) return;
      video.muted = false;
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => {
          if (cancelled) return;
          // Modern browsers block unmuted autoplay; fall back to muted so trailer plays immediately
          video.muted = true;
          setIsAutoMuted(true);
          video.play().catch(() => {});
        });
      }
    };

    if (trailer.kind === 'hls') {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          capLevelToPlayerSize: false,
          abrEwmaDefaultEstimate: 25_000_000,
          maxBufferLength: 30,
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          if (cancelled) return;
          const parsedLevels: HlsQualityLevel[] = (data.levels || [])
            .map((lvl, idx) => ({
              index: idx,
              height: lvl.height || 0,
              width: lvl.width || 0,
              bitrate: lvl.bitrate || 0,
            }))
            .filter((lvl) => lvl.height > 0)
            .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);

          setQualityLevels(parsedLevels);
          if (parsedLevels.length > 0 && hls) {
            const top = parsedLevels[0];
            hls.startLevel = top.index;
            hls.currentLevel = top.index;
            hls.loadLevel = top.index;
            setSelectedLevel(-1);
            setActiveResolution(formatResolutionTier(top.width, top.height) || `${top.height}p`);
          }
          startAutoPlayback();
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
          const lvl = hls?.levels?.[data.level];
          if (lvl?.height) {
            const tier = formatResolutionTier(lvl.width || 0, lvl.height);
            setActiveResolution(tier || `${lvl.height}p`);
          }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            setStreamError('Trailer stream could not be loaded in this network environment.');
          }
        });

        hls.attachMedia(video);
        hls.loadSource(trailer.url);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = trailer.url;
        startAutoPlayback();
      } else {
        setStreamError('HLS video playback is not supported in this browser.');
      }
    } else {
      video.src = trailer.url;
      startAutoPlayback();
    }

    const handleLoadedMetadata = () => {
      if (!hlsRef.current && video.videoWidth && video.videoHeight) {
        const tier = formatResolutionTier(video.videoWidth, video.videoHeight);
        if (tier) setActiveResolution(tier);
      }
    };
    const handleVolumeChange = () => {
      if (!video.muted && video.volume > 0) {
        setIsAutoMuted(false);
      }
    };
    const handleEnded = () => {
      if (!cancelled) onEndedRef.current?.();
    };
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('volumechange', handleVolumeChange);
    video.addEventListener('ended', handleEnded);

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('volumechange', handleVolumeChange);
      video.removeEventListener('ended', handleEnded);
      if (hls) {
        hls.destroy();
      }
      hlsRef.current = null;
    };
  }, [trailer.url, trailer.kind, autoPlay]);

  const handleQualityChange = (levelIdx: number) => {
    setSelectedLevel(levelIdx);
    const hls = hlsRef.current;
    if (!hls) return;
    if (levelIdx === -1 && qualityLevels[0]) {
      const top = qualityLevels[0];
      hls.currentLevel = -1;
      hls.nextLevel = top.index;
      setActiveResolution(formatResolutionTier(top.width, top.height) || `${top.height}p`);
    } else {
      hls.currentLevel = levelIdx;
      const chosen = qualityLevels.find((q) => q.index === levelIdx);
      if (chosen) {
        setActiveResolution(
          formatResolutionTier(chosen.width, chosen.height) || `${chosen.height}p`,
        );
      }
    }
  };

  const handleCinemaFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  if (trailer.kind === 'youtube') {
    if (!ytActive) {
      return (
        <div
          ref={containerRef}
          className="relative aspect-[16/9] w-full overflow-hidden bg-black"
        >
          {resolvedPoster && (
            <ResilientImage
              src={resolvedPoster}
              fallbackSrc={fallbackPoster}
              alt={trailer.title}
              variant="poster"
              loading="eager"
              fetchPriority="high"
              className="h-full w-full object-cover opacity-90 contrast-[1.03] saturate-[1.06] transition-transform duration-700 hover:scale-[1.015]"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/30" />
          <div className="luxury-glass pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[11px] font-medium text-white/95">
            <Sparkles className="h-3 w-3 text-[#0a84ff]" />
            <span>Cinema Stream · HD / 4K</span>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <button
              type="button"
              onClick={() => setYtActive(true)}
              aria-label={`Play ${trailer.title}`}
              className="luxury-glass flex h-16 w-16 items-center justify-center rounded-full border border-white/40 bg-white/95 text-[#050507] shadow-[0_20px_50px_-8px_rgba(0,0,0,0.9)] transition-transform duration-200 hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Play className="ml-1 h-7 w-7 fill-current" />
            </button>
            <p className="font-display mt-3.5 text-base font-bold text-white drop-shadow">
              {trailer.title}
            </p>
            <p className="mt-1 text-xs text-zinc-300">Click to play high-definition trailer</p>
          </div>
        </div>
      );
    }

    const embedSrc = trailer.url.includes('?')
      ? `${trailer.url}&autoplay=1&mute=1&playsinline=1&vq=hd2160`
      : `${trailer.url}?autoplay=1&mute=1&playsinline=1&rel=0&vq=hd2160`;

    return (
      <div ref={containerRef} className="relative aspect-[16/9] w-full overflow-hidden bg-black">
        <iframe
          src={embedSrc}
          title={trailer.title}
          className="h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="group relative aspect-[16/9] w-full overflow-hidden bg-black">
      {streamError ? (
        <div className="flex h-full flex-col items-center justify-center p-6 text-center text-zinc-300">
          <AlertCircle className="h-8 w-8 text-[#66c0f4]" />
          <p className="mt-2 text-sm font-semibold text-white">{trailer.title}</p>
          <p className="mt-1 max-w-md text-xs text-zinc-400">{streamError}</p>
        </div>
      ) : (
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          poster={highResVideoPoster}
          aria-label={trailer.title}
          className="h-full w-full bg-black object-contain"
        />
      )}

      {/* Cinema Top HUD: Stream Title + Active Resolution + Quality Selector */}
      <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between gap-2">
        <div className="luxury-glass flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1 text-xs font-medium text-white">
          <Film className="h-3.5 w-3.5 text-[#0a84ff]" />
          <span className="max-w-[240px] truncate">{trailer.title}</span>
          {activeResolution && (
            <span className="font-mono-tabular border-l border-white/20 pl-2 text-[10px] font-semibold tracking-wide text-zinc-200">
              {activeResolution}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {isAutoMuted && (
            <button
              type="button"
              onClick={() => {
                const video = videoRef.current;
                if (video) {
                  video.muted = false;
                  if (video.volume === 0) video.volume = 0.8;
                  video.play().catch(() => {});
                }
                setIsAutoMuted(false);
              }}
              aria-label="Unmute auto-playing trailer"
              data-testid="trailer-unmute-btn"
              className="luxury-glass inline-flex h-7 items-center gap-1.5 rounded-full border border-white/25 bg-[#0071e3]/90 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0077ed]"
            >
              <VolumeX className="h-3.5 w-3.5" />
              <span>Unmute</span>
            </button>
          )}
          {!isAutoMuted && autoPlay && (
            <button
              type="button"
              onClick={() => {
                const video = videoRef.current;
                if (video) {
                  video.muted = true;
                  setIsAutoMuted(true);
                }
              }}
              aria-label="Mute trailer"
              className="luxury-glass flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white transition-colors hover:bg-black/90"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          )}
          {qualityLevels.length > 1 && (
            <select
              aria-label="Video stream quality"
              value={selectedLevel}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              className="luxury-glass h-7 rounded-full border border-white/20 bg-black/65 px-2.5 text-[11px] font-semibold text-white focus:border-[#0a84ff] focus:outline-none"
            >
              <option value={-1} className="bg-[#0b0d12] text-white">
                Auto Max ({qualityLevels[0].height}p)
              </option>
              {qualityLevels.map((lvl) => (
                <option key={lvl.index} value={lvl.index} className="bg-[#0b0d12] text-white">
                  {lvl.height}p {lvl.height >= 2160 ? '4K' : lvl.height >= 1080 ? 'FHD' : 'HD'}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleCinemaFullscreen}
            aria-label="Fullscreen cinema trailer"
            className="luxury-glass flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white transition-colors hover:bg-black/90"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

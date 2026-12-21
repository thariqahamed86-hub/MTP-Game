import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { buildAutoplayEmbedUrl } from '../utils/mediaHelpers';
import type { TrailerItem } from '../types/mtp';

interface HeroTrailerBackdropProps {
  trailer: TrailerItem;
  active: boolean;
  muted: boolean;
  paused: boolean;
  suppressed?: boolean;
  onVideoReadyChange?: (ready: boolean) => void;
  onEnded?: () => void;
}

export function HeroTrailerBackdrop({
  trailer,
  active,
  muted,
  paused,
  suppressed = false,
  onVideoReadyChange,
  onEnded,
}: HeroTrailerBackdropProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [mountDelayed, setMountDelayed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ytInitialMuted] = useState(muted);

  const onVideoReadyChangeRef = useRef(onVideoReadyChange);
  onVideoReadyChangeRef.current = onVideoReadyChange;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // Brief settle delay so rapid arrow clicking doesn't thrash HLS manifests
  useEffect(() => {
    setMountDelayed(false);
    setVideoReady(false);
    setFailed(false);
    onVideoReadyChangeRef.current?.(false);

    if (!active) return;
    const t = window.setTimeout(() => setMountDelayed(true), 350);
    return () => window.clearTimeout(t);
  }, [trailer.url, active]);

  // Attach HLS / MP4 stream cleanly when active and settled
  useEffect(() => {
    if (!mountDelayed || !active || failed) return;
    if (trailer.kind !== 'hls' && trailer.kind !== 'mp4') return;

    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;
    hlsRef.current = null;
    let cancelled = false;

    const handlePlaying = () => {
      if (cancelled) return;
      setVideoReady(true);
      onVideoReadyChangeRef.current?.(true);
    };

    const handleError = () => {
      if (cancelled) return;
      setFailed(true);
      setVideoReady(false);
      onVideoReadyChangeRef.current?.(false);
    };

    const handleEnded = () => {
      if (!cancelled) onEndedRef.current?.();
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('error', handleError);
    video.addEventListener('ended', handleEnded);

    video.muted = mutedRef.current;

    if (trailer.kind === 'hls') {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          capLevelToPlayerSize: false,
          abrEwmaDefaultEstimate: 12_000_000,
          maxBufferLength: 18,
          startLevel: -1,
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
          if (cancelled) return;
          const levels = (data.levels || [])
            .map((lvl, index) => ({ index, height: lvl.height || 0, bitrate: lvl.bitrate || 0 }))
            .filter((lvl) => lvl.height > 0)
            .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
          const preferred = levels.find((l) => l.height <= 1080) || levels[0];
          if (preferred && hls) {
            hls.startLevel = preferred.index;
            hls.currentLevel = preferred.index;
            hls.loadLevel = preferred.index;
          }
          if (pausedRef.current) return;
          video.play().catch(() => {
            if (!video.muted) {
              video.muted = true;
              video.play().catch(() => handleError());
            } else {
              handleError();
            }
          });
        });

        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) handleError();
        });

        hls.attachMedia(video);
        hls.loadSource(trailer.url);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = trailer.url;
        if (!pausedRef.current) {
          video.play().catch(() => handleError());
        }
      } else {
        handleError();
      }
    } else {
      video.src = trailer.url;
      if (!pausedRef.current) {
        video.play().catch(() => handleError());
      }
    }

    return () => {
      cancelled = true;
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('error', handleError);
      video.removeEventListener('ended', handleEnded);
      if (hls) hls.destroy();
      hlsRef.current = null;
    };
  }, [mountDelayed, active, trailer.url, trailer.kind, failed]);

  // Live mute / unmute sync without tearing down the HLS stream or YouTube iframe
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = muted;
    }
    const iframe = iframeRef.current;
    if (iframe && trailer.kind === 'youtube') {
      iframe.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: muted ? 'mute' : 'unMute', args: [] }),
        '*',
      );
    }
  }, [muted, trailer.kind]);

  // Live play / pause sync (also pauses while user previews screenshot thumbs)
  useEffect(() => {
    const video = videoRef.current;
    if (video && mountDelayed && active && !failed) {
      if (paused || suppressed) {
        video.pause();
      } else {
        video.play().catch(() => {});
      }
    }
    const iframe = iframeRef.current;
    if (iframe && trailer.kind === 'youtube' && mountDelayed && active) {
      iframe.contentWindow?.postMessage(
        JSON.stringify({
          event: 'command',
          func: paused || suppressed ? 'pauseVideo' : 'playVideo',
          args: [],
        }),
        '*',
      );
    }
  }, [paused, suppressed, mountDelayed, active, failed, trailer.kind]);

  if (!active || !mountDelayed || failed) return null;

  if (trailer.kind === 'youtube') {
    const embedSrc = buildAutoplayEmbedUrl(trailer.url, ytInitialMuted);
    return (
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${
          videoReady && !suppressed ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <iframe
          ref={iframeRef}
          src={embedSrc}
          title={`${trailer.title} auto-playing preview`}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => {
            setVideoReady(true);
            onVideoReadyChangeRef.current?.(true);
            const iframe = iframeRef.current;
            if (!iframe) return;
            iframe.contentWindow?.postMessage(
              JSON.stringify({ event: 'command', func: mutedRef.current ? 'mute' : 'unMute', args: [] }),
              '*',
            );
            if (pausedRef.current) {
              iframe.contentWindow?.postMessage(
                JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
                '*',
              );
            }
          }}
          className="pointer-events-none absolute left-1/2 top-1/2 h-[122%] w-[122%] -translate-x-1/2 -translate-y-1/2 border-0"
        />
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      data-testid="hero-autoplay-video"
      muted={muted}
      playsInline
      autoPlay
      preload="auto"
      aria-label={`${trailer.title} auto-playing preview`}
      className={`pointer-events-none absolute inset-0 h-full w-full object-cover contrast-[1.02] saturate-[1.06] transition-opacity duration-700 ${
        videoReady && !suppressed ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

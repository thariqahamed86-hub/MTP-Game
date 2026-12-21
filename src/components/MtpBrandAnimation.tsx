import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Maximize2, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import { MTP_LOGO_SRC } from './BrandMark';

export type BrandAnimationPreset = 'levitation' | 'kinetic-pulse' | 'holo-sweep' | 'stinger';

interface MtpBrandAnimationProps {
  totalGames: number;
  onExploreStore: () => void;
  onWatchFeaturedTrailer?: () => void;
  preset?: BrandAnimationPreset;
  speedMultiplier?: number;
}

const LOOP_DURATION_SEC = 12;

interface Spark {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  hue: 'violet' | 'silver';
}

export function MtpBrandAnimation({
  totalGames,
  onExploreStore,
  onWatchFeaturedTrailer,
  preset = 'levitation',
  speedMultiplier = 1,
}: MtpBrandAnimationProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(true);
  const presetRef = useRef<BrandAnimationPreset>(preset);
  const speedRef = useRef<number>(speedMultiplier);
  const elapsedRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [displaySec, setDisplaySec] = useState(0);
  const [progressPct, setProgressPct] = useState(0);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    speedRef.current = speedMultiplier;
  }, [speedMultiplier]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const logoImg = new Image();
    logoImg.src = MTP_LOGO_SRC;
    let logoLoaded = false;
    logoImg.onload = () => {
      logoLoaded = true;
    };

    // Deterministic seeded sparks so visual layout is crisp and rich
    const sparks: Spark[] = Array.from({ length: 56 }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const n1 = seed / 233280;
      const n2 = ((seed * 7 + 13) % 233280) / 233280;
      return {
        x: n1,
        y: n2,
        r: 1.1 + (i % 4) * 0.65,
        vy: -(0.018 + (i % 5) * 0.008),
        vx: ((i % 7) - 3) * 0.0035,
        alpha: 0.25 + (i % 5) * 0.14,
        hue: i % 3 === 0 ? 'silver' : 'violet',
      };
    });

    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(640, Math.round(rect.width * dpr));
      const h = Math.max(360, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(canvas);

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const activePreset = presetRef.current;
      const spd = speedRef.current;
      if (playingRef.current && !prefersReduced) {
        elapsedRef.current = (elapsedRef.current + dt * spd) % LOOP_DURATION_SEC;
      }

      const t = elapsedRef.current;
      const w = canvas.width;
      const h = canvas.height;

      // Sync UI timecode ~5 times/sec without heavy React churn
      if (now - lastUiSync > 200) {
        lastUiSync = now;
        setDisplaySec(Math.floor(t));
        setProgressPct((t / LOOP_DURATION_SEC) * 100);
      }

      // 1. Deep Obsidian Cinema Base
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, '#050508');
      bgGrad.addColorStop(0.5, activePreset === 'holo-sweep' ? '#081020' : '#090714');
      bgGrad.addColorStop(1, '#040407');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Focal center shifted slightly right on wide desktop so left typography reads effortlessly
      const cx = w > h * 1.35 ? w * 0.68 : w * 0.5;
      const cy = h * 0.48;
      const baseRadius = Math.min(w, h) * 0.36;

      // 2. Pulsing Royal Violet Nebula Aura
      const pulseFreq = activePreset === 'kinetic-pulse' ? 1.85 : 0.85;
      const pulse = 0.88 + Math.sin(t * Math.PI * pulseFreq) * (activePreset === 'kinetic-pulse' ? 0.2 : 0.12);
      const aura = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius * 1.85 * pulse,
      );
      aura.addColorStop(
        0,
        activePreset === 'holo-sweep' ? 'rgba(10, 132, 255, 0.46)' : 'rgba(124, 58, 237, 0.52)',
      );
      aura.addColorStop(0.4, 'rgba(109, 40, 217, 0.22)');
      aura.addColorStop(0.72, 'rgba(76, 29, 149, 0.07)');
      aura.addColorStop(1, 'rgba(5, 5, 8, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // 3. Subtle Geometric Perspective Horizon Grid
      ctx.save();
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.09)';
      ctx.lineWidth = Math.max(1, w * 0.0008);
      const horizonY = h * 0.72;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * (w * 0.045), horizonY);
        ctx.lineTo(cx + i * (w * 0.14), h);
        ctx.stroke();
      }
      const gridScroll = (t * 0.35) % 1;
      for (let row = 0; row < 6; row++) {
        const p = (row + gridScroll) / 6;
        const y = horizonY + p * p * (h - horizonY);
        ctx.globalAlpha = 0.05 + p * 0.14;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Expanding Electric Shockwave Ring(s)
      const wavePeriod = activePreset === 'kinetic-pulse' ? 1.6 : 3;
      const wavePhase = (t % wavePeriod) / wavePeriod;
      const waveR = baseRadius * (0.45 + wavePhase * 1.35);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
      ctx.strokeStyle =
        activePreset === 'holo-sweep'
          ? `rgba(96, 165, 250, ${(1 - wavePhase) * 0.48})`
          : `rgba(167, 139, 250, ${(1 - wavePhase) * 0.42})`;
      ctx.lineWidth = Math.max(1.5, w * 0.0018) * (1 - wavePhase * 0.5);
      ctx.stroke();
      ctx.restore();

      // 5. Rotating Precision Metallic & Violet Orbital Arcs
      ctx.save();
      ctx.translate(cx, cy);

      const spinRate = activePreset === 'stinger' ? 0.95 : 0.32;
      ctx.rotate(t * spinRate);
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius * 1.08, 0, Math.PI * 1.35);
      ctx.strokeStyle = 'rgba(228, 228, 231, 0.24)';
      ctx.lineWidth = Math.max(1.5, w * 0.0014);
      ctx.stroke();

      ctx.rotate(-t * (spinRate * 2.6));
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius * 0.9, 0.3, Math.PI * 1.15);
      ctx.strokeStyle = activePreset === 'holo-sweep' ? 'rgba(10, 132, 255, 0.72)' : 'rgba(139, 92, 246, 0.65)';
      ctx.lineWidth = Math.max(2, w * 0.0022);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, baseRadius * 0.9, Math.PI * 1.32, Math.PI * 1.9);
      ctx.strokeStyle = 'rgba(228, 228, 231, 0.35)';
      ctx.lineWidth = Math.max(1.5, w * 0.0014);
      ctx.stroke();
      ctx.restore();

      // 6. Floating Violet & Silver Embers
      ctx.save();
      for (const s of sparks) {
        if (playingRef.current && !prefersReduced) {
          s.y += s.vy * dt * spd;
          s.x += s.vx * dt * spd;
          if (s.y < -0.05) s.y = 1.05;
          if (s.x < -0.05) s.x = 1.05;
          if (s.x > 1.05) s.x = -0.05;
        }
        const twinkle = 0.55 + 0.45 * Math.sin(t * 2.5 + s.x * 14);
        ctx.fillStyle =
          s.hue === 'silver'
            ? `rgba(228, 228, 231, ${s.alpha * twinkle})`
            : `rgba(167, 139, 250, ${s.alpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r * (w / 1100), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 7. Animated Uploaded MTP GAMES Emblem with Levitation & Specular Sweep
      if (logoLoaded) {
        const floatY = prefersReduced
          ? 0
          : Math.sin(t * (activePreset === 'kinetic-pulse' ? 3.2 : 1.9)) * (baseRadius * 0.045);
        const stingerCycle = (t % 3) / 3;
        const stingerScale =
          activePreset === 'stinger' && !prefersReduced
            ? stingerCycle < 0.25
              ? 0.82 + (stingerCycle / 0.25) * 0.24
              : 1.06 - ((stingerCycle - 0.25) / 0.75) * 0.06
            : 1 + Math.sin(t * 1.4) * 0.028;
        const breathe = prefersReduced ? 1 : stingerScale;
        const size = baseRadius * 1.62 * breathe;

        ctx.save();
        ctx.translate(cx, cy + floatY);

        ctx.globalCompositeOperation = 'screen';
        ctx.shadowColor =
          activePreset === 'holo-sweep' ? 'rgba(10, 132, 255, 0.72)' : 'rgba(124, 58, 237, 0.72)';
        ctx.shadowBlur = baseRadius * 0.24;
        ctx.drawImage(logoImg, -size / 2, -size / 2, size, size);
        ctx.shadowBlur = 0;

        const sweepPeriod = activePreset === 'holo-sweep' ? 2.2 : 4;
        const sweepCycle = (t % sweepPeriod) / sweepPeriod;
        if (sweepCycle < 0.5 && !prefersReduced) {
          const p = sweepCycle / 0.5;
          const beamX = -size * 0.75 + p * size * 1.5;
          const sheen = ctx.createLinearGradient(beamX - 45, -size / 2, beamX + 45, size / 2);
          sheen.addColorStop(0, 'rgba(255,255,255,0)');
          sheen.addColorStop(0.5, activePreset === 'holo-sweep' ? 'rgba(147,197,253,0.34)' : 'rgba(228,228,231,0.22)');
          sheen.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = sheen;
          ctx.beginPath();
          ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8. Left-side dark gradient scrim for crisp editorial text legibility
      const textScrim = ctx.createLinearGradient(0, 0, w * 0.65, 0);
      textScrim.addColorStop(0, 'rgba(5, 5, 9, 0.92)');
      textScrim.addColorStop(0.6, 'rgba(7, 7, 13, 0.56)');
      textScrim.addColorStop(1, 'rgba(7, 7, 13, 0)');
      ctx.fillStyle = textScrim;
      ctx.fillRect(0, 0, w, h);

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handleReplay = () => {
    elapsedRef.current = 0;
    setDisplaySec(0);
    setProgressPct(0);
    setPlaying(true);
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="mtp-brand-animation"
      data-playing={playing ? 'true' : 'false'}
      className="relative h-full w-full overflow-hidden bg-[#050508] min-h-[430px] lg:min-h-[515px]"
    >
      <canvas
        ref={canvasRef}
        aria-label="MTP Games official animated brand showcase"
        className="absolute inset-0 h-full w-full block"
      />

      {/* Top Subtle Brand Reel Caption */}
      <div className="pointer-events-none absolute left-6 top-6 z-10 flex items-center gap-2 text-xs font-medium text-zinc-300/90 sm:left-10 lg:left-12">
        <Sparkles className="h-3.5 w-3.5 text-violet-400" />
        <span>MTP Games Official Brand Motion Reel</span>
      </div>

      {/* Main Editorial Hero Overlay */}
      <div className="relative z-10 flex h-full flex-col justify-end p-6 pb-16 sm:p-10 sm:pb-16 lg:p-12 lg:pb-16 max-w-xl">
        <p className="text-xs font-semibold tracking-wide text-violet-400">
          MTP Games Global Ecosystem · {totalGames}+ Titles
        </p>
        <h1 className="font-display mt-2.5 text-3xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl">
          Discover. Connect. Play Without Limits.
        </h1>
        <p className="mt-3.5 text-sm leading-relaxed text-zinc-300 sm:text-base">
          Explore official game trailers, high-resolution screenshots, Indian Rupee & global regional pricing, authorized open-source installs, and encrypted WebRTC squad comms.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExploreStore}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-[0_12px_30px_-8px_rgba(124,58,237,0.9)] transition-all duration-200 hover:bg-violet-500"
          >
            <span>Explore Game Store</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          {onWatchFeaturedTrailer && (
            <button
              type="button"
              onClick={onWatchFeaturedTrailer}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-200/20 bg-white/10 px-5 text-sm font-semibold text-zinc-100 backdrop-blur-md transition-colors hover:border-violet-400/70 hover:bg-white/15"
            >
              <Play className="h-4 w-4 fill-violet-400 text-violet-400" />
              <span>Watch Game Trailers</span>
            </button>
          )}
        </div>
      </div>

      {/* Cinema Motion Control Bar */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-white/[0.08] bg-black/65 px-5 py-2.5 backdrop-blur-md sm:px-8">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? 'Pause MTP brand animation' : 'Play MTP brand animation'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600/90 text-white transition-colors hover:bg-violet-500"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
        </button>

        <button
          type="button"
          onClick={handleReplay}
          aria-label="Replay MTP brand animation"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 text-zinc-200 transition-colors hover:border-violet-400 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 via-purple-400 to-zinc-200 transition-[width] duration-200"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>

        <span className="font-mono-tabular shrink-0 text-[11px] font-medium text-zinc-300">
          0:{String(displaySec).padStart(2, '0')} / 0:{LOOP_DURATION_SEC}
        </span>

        <button
          type="button"
          onClick={handleFullscreen}
          aria-label="Toggle fullscreen brand animation"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

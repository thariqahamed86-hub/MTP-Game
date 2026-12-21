import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FIGHTERS,
  GROUND_Y,
  createInitialArenaState,
  evaluateMatchEnding,
  getStoryNode,
  resetForNextRound,
  stepArenaFrame,
  type ArenaState,
  type FighterCombatState,
  type FighterId,
  type MatchEnding,
  type PlayerInputState,
  type StoryChoice,
} from '../utils/animeGameEngine';

interface AnimeGamePlayerModalProps {
  open: boolean;
  gameTitle: string;
  embedded?: boolean;
  onClose: () => void;
  onSessionComplete?: (summary: { victory: boolean; endingTitle: string; affection: number }) => void;
}

type ShellPhase = 'title' | 'story' | 'playing' | 'paused' | 'gameover';

interface PoolParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'petal' | 'spark' | 'ring';
}

interface FloatingCallout {
  active: boolean;
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

const PARTICLE_POOL_SIZE = 120;
const CALLOUT_POOL_SIZE = 8;
const ROSTER_IDS: FighterId[] = ['hana', 'ren', 'sora'];

function playSynthFx(
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  kind: 'hit' | 'guard' | 'special' | 'jump' | 'ko' | 'heart' | 'start',
) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'hit') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.11);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'guard') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (kind === 'special') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'jump') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === 'heart' || kind === 'start') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.07);
      osc.frequency.setValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'ko') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.38);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.41);
    }
  } catch {
    // ignore Web Audio blocks in headless mode
  }
}

function drawAnimeFighter(
  ctx: CanvasRenderingContext2D,
  f: FighterCombatState,
  timeSec: number,
  isPlayer: boolean,
) {
  ctx.save();
  ctx.translate(f.x, f.y);

  // Ground shadow
  const airRatio = Math.max(0.35, 1 - (GROUND_Y - f.y) / 260);
  ctx.fillStyle = 'rgba(12, 8, 22, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, GROUND_Y - f.y + 4, 34 * airRatio, 9 * airRatio, 0, 0, Math.PI * 2);
  ctx.fill();

  const walkBob = f.anim === 'move' ? Math.sin(f.strideDistance * 0.065) * 4 : Math.sin(timeSec * 3.6 + (isPlayer ? 0 : 1.5)) * 2;
  ctx.translate(0, walkBob);
  ctx.scale(f.facing * f.squashX, f.squashY);

  if (f.anim === 'ko') {
    ctx.translate(-12, -18);
    ctx.rotate(-Math.PI * 0.42);
  } else if (f.anim === 'hitstun') {
    ctx.rotate(-0.18);
  }

  const flashWhite = f.flashTimer > 0;
  const bodyPrimary = flashWhite ? '#ffffff' : f.profile.primaryColor;
  const accent = flashWhite ? '#ffe4e6' : f.profile.accentColor;
  const hair = flashWhite ? '#ffffff' : f.profile.hairColor;
  const skin = flashWhite ? '#ffffff' : '#fde2d2';
  const outline = '#110d1b';

  const stride = f.anim === 'move' ? Math.sin(f.strideDistance * 0.065) * 14 : 0;
  const isKicking = f.anim === 'active' && f.attackKind === 'kick';
  const isJabbing = f.anim === 'active' && f.attackKind === 'jab';
  const isSpecial = (f.anim === 'active' || f.anim === 'windup') && f.attackKind === 'special';

  // Special sakura aura ring behind character
  if (isSpecial) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -68, 58 + Math.sin(timeSec * 28) * 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Flowing ribbon / headband tails behind head
  const ribbonWave = Math.sin(timeSec * 9) * 8;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -108);
  ctx.quadraticCurveTo(-36, -112 + ribbonWave, -52, -96 - ribbonWave * 0.5);
  ctx.stroke();

  // Back leg
  ctx.lineWidth = 3;
  ctx.strokeStyle = outline;
  ctx.fillStyle = bodyPrimary;
  ctx.beginPath();
  ctx.roundRect(-14 - stride * 0.5, -48, 12, 46, 5);
  ctx.fill();
  ctx.stroke();

  // Front leg (extends cleanly forward on kick!)
  ctx.save();
  if (isKicking || isSpecial) {
    ctx.translate(6, -54);
    ctx.rotate(-Math.PI * 0.42);
    ctx.fillStyle = bodyPrimary;
    ctx.beginPath();
    ctx.roundRect(-6, 0, 14, 58, 6);
    ctx.fill();
    ctx.stroke();
    // Kick impact crescent arc
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(4, 34, 32, -0.7, 0.8);
    ctx.stroke();
  } else {
    ctx.fillStyle = bodyPrimary;
    ctx.beginPath();
    ctx.roundRect(2 + stride * 0.5, -48, 12, 46, 5);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Uniform Torso / Gi Jacket
  ctx.fillStyle = bodyPrimary;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-18, -94, 36, 50, 8);
  ctx.fill();
  ctx.stroke();

  // Crisp Sailor Collar / Martial Arts Belt Sash
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-19, -56, 38, 9, 3);
  ctx.fill();
  ctx.stroke();

  // School Tie / Ribbon Knot
  ctx.beginPath();
  ctx.moveTo(-5, -90);
  ctx.lineTo(5, -90);
  ctx.lineTo(8, -70);
  ctx.lineTo(0, -64);
  ctx.lineTo(-8, -70);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lead Arm (punches or blocks cleanly)
  ctx.save();
  if (f.anim === 'guard') {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(12, -88, 12, 32, 6);
    ctx.fill();
    ctx.stroke();
    // Guard barrier arc
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(18, -68, 42, -1.05, 1.05);
    ctx.stroke();
  } else if (isJabbing || isSpecial) {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(8, -86, 48, 12, 6);
    ctx.fill();
    ctx.stroke();
  } else if (f.anim === 'windup') {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(-22, -84, 24, 12, 6);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(8, -86, 12, 30, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Anime Head + Hair Silhouette
  ctx.fillStyle = skin;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -112, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair Bangs & Spiky Ponytail/Crown
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(0, -118, 21, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(14, -104);
  ctx.lineTo(6, -112);
  ctx.lineTo(-4, -103);
  ctx.lineTo(-14, -112);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ponytail / Back Hair Spike
  ctx.beginPath();
  ctx.moveTo(-18, -120);
  ctx.quadraticCurveTo(-34, -124, -30, -96);
  ctx.quadraticCurveTo(-18, -102, -16, -112);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Expressive Anime Eye + Blush Cheek
  if (f.anim === 'hitstun' || f.anim === 'ko') {
    // Comedic anime > < eyes when hit
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(5, -116);
    ctx.lineTo(12, -112);
    ctx.lineTo(5, -108);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(9, -112, 5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(10.5, -112, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute anime cheek blush lines
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(4, -103);
  ctx.lineTo(7, -100);
  ctx.moveTo(8, -103);
  ctx.lineTo(11, -100);
  ctx.stroke();

  // Headband Stripe
  ctx.fillStyle = accent;
  ctx.fillRect(-19, -124, 38, 5);

  ctx.restore();
}

export function AnimeGamePlayerModal({
  open,
  gameTitle,
  embedded = false,
  onClose,
  onSessionComplete,
}: AnimeGamePlayerModalProps) {
  const [phase, setPhase] = useState<ShellPhase>('title');
  const [playerId, setPlayerId] = useState<FighterId>('hana');
  const [rivalId, setRivalId] = useState<FighterId>('ren');
  const [storyChapter, setStoryChapter] = useState<'intro' | 'intermission'>('intro');
  const [selectedChoice, setSelectedChoice] = useState<StoryChoice | null>(null);
  const [affection, setAffection] = useState(20);
  const [roundNumber, setRoundNumber] = useState(1);
  const [playerRounds, setPlayerRounds] = useState(0);
  const [aiRounds, setAiRounds] = useState(0);
  const [ending, setEnding] = useState<MatchEnding | null>(null);
  const [matchStats, setMatchStats] = useState({ maxCombo: 0, totalDamage: 0 });
  const [muted, setMuted] = useState(false);
  const [finisherReady, setFinisherReady] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const arenaRef = useRef<ArenaState | null>(null);
  const phaseRef = useRef<ShellPhase>('title');
  const mutedRef = useRef(false);
  const buffsRef = useRef({ attackBonusPct: 0, guardBonusPct: 0, startMeter: 20, affection: 20 });

  // Direct DOM refs for zero-React-render 60Hz HUD updates
  const playerHpBarRef = useRef<HTMLDivElement | null>(null);
  const playerGhostBarRef = useRef<HTMLDivElement | null>(null);
  const playerMeterBarRef = useRef<HTMLDivElement | null>(null);
  const aiHpBarRef = useRef<HTMLDivElement | null>(null);
  const aiGhostBarRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<HTMLSpanElement | null>(null);

  const inputRef = useRef<PlayerInputState>({
    left: false,
    right: false,
    guard: false,
    jumpPressed: false,
    jabPressed: false,
    kickPressed: false,
    specialPressed: false,
  });

  // Zero-GC pre-allocated particle & callout pools
  const particlesRef = useRef<PoolParticle[]>(
    Array.from({ length: PARTICLE_POOL_SIZE }, (_, idx) => ({
      active: idx < 28,
      x: (idx * 73) % ARENA_WIDTH,
      y: (idx * 47) % ARENA_HEIGHT,
      vx: -35 - (idx % 20),
      vy: 28 + (idx % 25),
      size: 4 + (idx % 4),
      life: 4,
      maxLife: 4,
      color: idx % 2 === 0 ? '#fda4af' : '#fbcfe8',
      kind: 'petal' as const,
    })),
  );

  const calloutsRef = useRef<FloatingCallout[]>(
    Array.from({ length: CALLOUT_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      text: '',
      life: 0,
      color: '#ffffff',
    })),
  );

  useEffect(() => {
    phaseRef.current = phase;
    if (open) {
      const bodyState = phase === 'story' ? 'playing' : phase;
      document.body.dataset.state = bodyState;
    } else {
      delete document.body.dataset.state;
    }
  }, [phase, open]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Preload anime rooftop arena backdrop
  useEffect(() => {
    if (!open) return;
    const img = new Image();
    img.src = '/src/assets/images/anime_rooftop_hero_1797489184701.jpg';
    img.onload = () => {
      backdropImgRef.current = img;
    };
  }, [open]);

  // Pick a distinct rival automatically whenever player changes fighter
  const handleSelectPlayerFighter = (id: FighterId) => {
    setPlayerId(id);
    if (rivalId === id) {
      setRivalId(id === 'hana' ? 'ren' : 'hana');
    }
  };

  const spawnPoolBurst = useCallback(
    (x: number, y: number, count: number, color: string, kind: 'petal' | 'spark' | 'ring', speed = 260) => {
      const pool = particlesRef.current;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i += 1) {
        const p = pool[i];
        if (!p.active) {
          const angle = (Math.PI * 2 * spawned) / Math.max(1, count) + (i % 5) * 0.14;
          const mag = speed * (0.45 + ((i * 19) % 10) / 14);
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = Math.cos(angle) * mag;
          p.vy = Math.sin(angle) * mag - 40;
          p.size = kind === 'ring' ? 16 : 4 + (i % 5);
          p.life = 0.45;
          p.maxLife = 0.45;
          p.color = color;
          p.kind = kind;
          spawned += 1;
        }
      }
    },
    [],
  );

  const spawnCallout = useCallback((x: number, y: number, text: string, color: string) => {
    const pool = calloutsRef.current;
    for (let i = 0; i < pool.length; i += 1) {
      if (!pool[i].active) {
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].text = text;
        pool[i].life = 0.95;
        pool[i].color = color;
        return;
      }
    }
  }, []);

  const startStoryMode = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    playSynthFx(audioCtxRef, mutedRef.current, 'start');
    buffsRef.current = { attackBonusPct: 0, guardBonusPct: 0, startMeter: 20, affection: 20 };
    setAffection(20);
    setPlayerRounds(0);
    setAiRounds(0);
    setRoundNumber(1);
    setEnding(null);
    setSelectedChoice(null);
    setStoryChapter('intro');
    setPhase('story');
  }, []);

  const startQuickMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    playSynthFx(audioCtxRef, mutedRef.current, 'start');
    buffsRef.current = { attackBonusPct: 5, guardBonusPct: 5, startMeter: 35, affection: 25 };
    setAffection(25);
    setPlayerRounds(0);
    setAiRounds(0);
    setRoundNumber(1);
    setEnding(null);
    setFinisherReady(false);
    arenaRef.current = createInitialArenaState(playerId, rivalId, buffsRef.current);
    inputRef.current = {
      left: false,
      right: false,
      guard: false,
      jumpPressed: false,
      jabPressed: false,
      kickPressed: false,
      specialPressed: false,
    };
    setPhase('playing');
  }, [playerId, rivalId]);

  // Auto-start support if URL has ?autostart=1
  useEffect(() => {
    if (!open) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && phaseRef.current === 'title') {
        startQuickMatch();
      }
    } catch {
      // ignore invalid URL search
    }
  }, [open, startQuickMatch]);

  const handleChooseStoryOption = (choice: StoryChoice) => {
    playSynthFx(audioCtxRef, mutedRef.current, 'heart');
    setSelectedChoice(choice);
    const nextAffection = Math.min(100, affection + choice.affectionDelta);
    setAffection(nextAffection);
    buffsRef.current = {
      attackBonusPct: buffsRef.current.attackBonusPct + choice.attackBonusPct,
      guardBonusPct: buffsRef.current.guardBonusPct + choice.guardBonusPct,
      startMeter: Math.min(100, buffsRef.current.startMeter + choice.startMeterBonus),
      affection: nextAffection,
    };
  };

  const handleAdvanceFromStory = () => {
    playSynthFx(audioCtxRef, mutedRef.current, 'start');
    if (storyChapter === 'intro') {
      arenaRef.current = createInitialArenaState(playerId, rivalId, buffsRef.current);
      setRoundNumber(1);
    } else if (arenaRef.current) {
      arenaRef.current = resetForNextRound(arenaRef.current, arenaRef.current.roundNumber + 1, {
        attackBonusPct: selectedChoice?.attackBonusPct ?? 0,
        guardBonusPct: selectedChoice?.guardBonusPct ?? 0,
        meterBonus: selectedChoice?.startMeterBonus ?? 20,
        healHp: selectedChoice?.healHp ?? 0,
        affection: buffsRef.current.affection,
      });
      setRoundNumber(arenaRef.current.roundNumber);
    }
    setSelectedChoice(null);
    setFinisherReady(false);
    inputRef.current = {
      left: false,
      right: false,
      guard: false,
      jumpPressed: false,
      jabPressed: false,
      kickPressed: false,
      specialPressed: false,
    };
    setPhase('playing');
  };

  // Unified Keyboard Input & Shell Shortcuts (cleared cleanly on blur)
  useEffect(() => {
    if (!open) return;

    const clearHeld = () => {
      inputRef.current.left = false;
      inputRef.current.right = false;
      inputRef.current.guard = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      if (phaseRef.current === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startStoryMode();
        return;
      }

      if (key === 'm') {
        setMuted((prev) => !prev);
        return;
      }

      if (e.key === 'Escape' || key === 'p') {
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          clearHeld();
          setPhase('paused');
          return;
        }
        if (phaseRef.current === 'paused') {
          e.preventDefault();
          setPhase('playing');
          return;
        }
      }

      if (phaseRef.current !== 'playing') return;

      if (key === 'a' || e.key === 'ArrowLeft') {
        inputRef.current.left = true;
      } else if (key === 'd' || e.key === 'ArrowRight') {
        inputRef.current.right = true;
      } else if ((key === 'w' || e.key === 'ArrowUp') && !e.repeat) {
        inputRef.current.jumpPressed = true;
      } else if (key === 'j' && !e.repeat) {
        inputRef.current.jabPressed = true;
      } else if (key === 'k' && !e.repeat) {
        inputRef.current.kickPressed = true;
      } else if (key === 'l' && !e.repeat) {
        inputRef.current.specialPressed = true;
      } else if (e.key === ' ') {
        e.preventDefault();
        inputRef.current.guard = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'a' || e.key === 'ArrowLeft') inputRef.current.left = false;
      if (key === 'd' || e.key === 'ArrowRight') inputRef.current.right = false;
      if (e.key === ' ') inputRef.current.guard = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, [open, startStoryMode]);

  // 60FPS Canvas Game Loop (Zero React setState at 60Hz)
  useEffect(() => {
    if (!open || phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let prevFinisherReady = false;

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      const state = arenaRef.current;
      if (!state) return;

      // Step combat engine
      stepArenaFrame(state, dt, inputRef.current);
      // Clear single-frame edge triggers
      inputRef.current.jumpPressed = false;
      inputRef.current.jabPressed = false;
      inputRef.current.kickPressed = false;
      inputRef.current.specialPressed = false;

      // Process combat FX events into pooled zero-GC particle & sound FX
      for (const ev of state.events) {
        if (ev.type === 'hit') {
          playSynthFx(audioCtxRef, mutedRef.current, 'hit');
          spawnPoolBurst(ev.x, ev.y, 14, '#fde047', 'spark', 280);
          spawnPoolBurst(ev.x, ev.y, 6, '#fda4af', 'petal', 180);
          if (ev.callout) spawnCallout(ev.x, ev.y - 24, ev.callout, '#fde047');
        } else if (ev.type === 'special') {
          playSynthFx(audioCtxRef, mutedRef.current, 'special');
          spawnPoolBurst(ev.x, ev.y, 26, '#fb7185', 'petal', 390);
          spawnPoolBurst(ev.x, ev.y, 14, '#fef08a', 'spark', 320);
          if (ev.callout) spawnCallout(ev.x, ev.y - 34, ev.callout, '#fb7185');
        } else if (ev.type === 'guard') {
          playSynthFx(audioCtxRef, mutedRef.current, 'guard');
          spawnPoolBurst(ev.x, ev.y, 8, '#38bdf8', 'spark', 180);
          if (ev.callout) spawnCallout(ev.x, ev.y - 18, ev.callout, '#7dd3fc');
        } else if (ev.type === 'jump') {
          playSynthFx(audioCtxRef, mutedRef.current, 'jump');
          spawnPoolBurst(ev.x, ev.y, 5, '#fbcfe8', 'petal', 120);
        } else if (ev.type === 'ko') {
          playSynthFx(audioCtxRef, mutedRef.current, 'ko');
          spawnPoolBurst(ev.x, ev.y, 32, '#f43f5e', 'petal', 420);
          if (ev.callout) spawnCallout(ARENA_WIDTH / 2, 180, ev.callout, '#ffffff');
        }
      }

      // Update pooled particles in-place (zero allocations!)
      const pool = particlesRef.current;
      for (let i = 0; i < pool.length; i += 1) {
        const p = pool[i];
        if (!p.active) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'petal') {
          // Ambient drifting cherry blossom petals recycle across arena
          if (p.y > ARENA_HEIGHT + 20 || p.x < -20) {
            p.x = ARENA_WIDTH * (0.2 + ((i * 17) % 10) * 0.08);
            p.y = -12;
            p.vx = -35 - (i % 25);
            p.vy = 28 + (i % 22);
          }
        } else {
          p.vy += 420 * dt;
          p.life -= dt;
          if (p.life <= 0) {
            p.active = false;
          }
        }
      }

      // Update floating comic callouts
      const callouts = calloutsRef.current;
      for (let i = 0; i < callouts.length; i += 1) {
        const c = callouts[i];
        if (!c.active) continue;
        c.y -= 36 * dt;
        c.life -= dt;
        if (c.life <= 0) c.active = false;
      }

      // Update perimeter DOM bars directly without React re-render
      const pPct = Math.max(0, Math.min(100, (state.player.hp / state.player.maxHp) * 100));
      const pGhostPct = Math.max(0, Math.min(100, (state.player.ghostHp / state.player.maxHp) * 100));
      const aPct = Math.max(0, Math.min(100, (state.ai.hp / state.ai.maxHp) * 100));
      const aGhostPct = Math.max(0, Math.min(100, (state.ai.ghostHp / state.ai.maxHp) * 100));

      if (playerHpBarRef.current) playerHpBarRef.current.style.width = `${pPct.toFixed(1)}%`;
      if (playerGhostBarRef.current) playerGhostBarRef.current.style.width = `${pGhostPct.toFixed(1)}%`;
      if (playerMeterBarRef.current) playerMeterBarRef.current.style.width = `${Math.round(state.player.heartMeter)}%`;
      if (aiHpBarRef.current) aiHpBarRef.current.style.width = `${aPct.toFixed(1)}%`;
      if (aiGhostBarRef.current) aiGhostBarRef.current.style.width = `${aGhostPct.toFixed(1)}%`;
      if (timerRef.current) timerRef.current.textContent = String(Math.ceil(state.roundTimer));

      const isReady = state.player.heartMeter >= 100;
      if (isReady !== prevFinisherReady) {
        prevFinisherReady = isReady;
        setFinisherReady(isReady);
      }

      // Draw frame
      ctx.save();
      ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      // Camera trauma shake
      if (state.shakeTrauma > 0.01) {
        const shake = state.shakeTrauma * state.shakeTrauma * 14;
        ctx.translate(
          Math.sin(now * 0.09) * shake,
          Math.cos(now * 0.11) * shake,
        );
      }

      // 1. Anime Sunset Rooftop Backdrop
      const bg = backdropImgRef.current;
      if (bg && bg.complete && bg.naturalWidth > 0) {
        ctx.drawImage(bg, 0, 0, ARENA_WIDTH, ARENA_HEIGHT);
        // Subtle arena contrast glaze on wooden floor zone
        const grad = ctx.createLinearGradient(0, GROUND_Y - 120, 0, ARENA_HEIGHT);
        grad.addColorStop(0, 'rgba(13, 10, 18, 0)');
        grad.addColorStop(1, 'rgba(13, 10, 18, 0.45)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, GROUND_Y - 120, ARENA_WIDTH, ARENA_HEIGHT - (GROUND_Y - 120));
      } else {
        const sky = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
        sky.addColorStop(0, '#311042');
        sky.addColorStop(0.55, '#f97316');
        sky.addColorStop(1, '#1e1b2e');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      }

      // 2. Rooftop Tatami Mat Line
      ctx.fillStyle = 'rgba(26, 16, 28, 0.62)';
      ctx.fillRect(0, GROUND_Y, ARENA_WIDTH, ARENA_HEIGHT - GROUND_Y);
      ctx.strokeStyle = 'rgba(253, 164, 175, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(ARENA_WIDTH, GROUND_Y);
      ctx.stroke();

      // 3. Draw Fighters
      const timeSec = now / 1000;
      drawAnimeFighter(ctx, state.ai, timeSec, false);
      drawAnimeFighter(ctx, state.player, timeSec, true);

      // 4. Draw Particles
      for (let i = 0; i < pool.length; i += 1) {
        const p = pool[i];
        if (!p.active) continue;
        ctx.save();
        ctx.globalAlpha = p.kind === 'petal' ? 0.85 : Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        if (p.kind === 'petal') {
          ctx.rotate(timeSec * 2.2 + i);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillRect(-p.size, -1.5, p.size * 2.2, 3);
        }
        ctx.restore();
      }

      // 5. Floating Comic Callouts
      for (let i = 0; i < callouts.length; i += 1) {
        const c = callouts[i];
        if (!c.active) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.life * 1.6);
        ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#0d0a12';
        ctx.strokeText(c.text, c.x, c.y);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y);
        ctx.restore();
      }

      // 6. Round Announcement Banner
      if (state.bannerTimer > 0 && state.bannerText) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, state.bannerTimer * 1.4);
        ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#0d0a12';
        ctx.strokeText(state.bannerText, ARENA_WIDTH / 2, ARENA_HEIGHT * 0.34);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(state.bannerText, ARENA_WIDTH / 2, ARENA_HEIGHT * 0.34);
        ctx.restore();
      }

      ctx.restore();

      // Check round completion transition
      if (state.roundOver && state.roundEndDelay <= 0) {
        setAffection(state.affection);
        setPlayerRounds(state.playerRounds);
        setAiRounds(state.aiRounds);
        setMatchStats({ maxCombo: state.maxCombo, totalDamage: state.totalDamageDealt });

        const matchFinished = state.playerRounds >= 2 || state.aiRounds >= 2 || state.roundNumber >= 3;
        if (matchFinished) {
          const finalEnding = evaluateMatchEnding(
            state.playerRounds,
            state.aiRounds,
            state.affection,
            state.player.profile.name,
            state.ai.profile.name,
          );
          setEnding(finalEnding);
          setPhase('gameover');
          onSessionComplete?.({
            victory: finalEnding.victory,
            endingTitle: finalEnding.title,
            affection: state.affection,
          });
          return;
        }

        if (state.roundNumber === 1) {
          setStoryChapter('intermission');
          setSelectedChoice(null);
          setPhase('story');
          return;
        }

        // Round 2 -> Final Round 3
        arenaRef.current = resetForNextRound(state, state.roundNumber + 1);
        setRoundNumber(arenaRef.current.roundNumber);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase, spawnCallout, spawnPoolBurst, onSessionComplete]);

  if (!open) return null;

  const playerProfile = FIGHTERS[playerId];
  const rivalProfile = FIGHTERS[rivalId];
  const storyNode = getStoryNode(
    storyChapter,
    playerProfile.name,
    rivalProfile.name,
    arenaRef.current?.roundWinner,
  );

  return (
    <div
      role={embedded ? 'region' : 'dialog'}
      aria-modal={embedded ? undefined : 'true'}
      aria-label={`${gameTitle} Playable Arcade`}
      className={
        embedded
          ? 'relative flex h-full w-full flex-col overflow-hidden bg-[#0d0a12] text-white select-none'
          : 'fixed inset-0 z-50 flex flex-col bg-[#0d0a12] text-white select-none'
      }
    >
      {/* TITLE SCREEN STAGE (Illustrated Key-Art Backdrop + SVG Emblem + 30-40% Negative Space) */}
      {phase === 'title' && (
        <div className="relative flex flex-1 flex-col justify-between overflow-y-auto px-6 py-6 sm:px-10 sm:py-8">
          <img
            src="/src/assets/images/anime_rooftop_hero_1797489184701.jpg"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0d0a12]/80 via-[#0d0a12]/55 to-[#0d0a12]/95"
          />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-widest text-rose-200/90">
              MTP Original Arcade · Fight · Romance · Comedy
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/55 text-white hover:bg-black/80"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Exit game"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-black/55 px-3 text-xs font-semibold text-white hover:bg-black/80"
              >
                <X className="h-4 w-4" />
                <span>Store</span>
              </button>
            </div>
          </div>

          {/* Focal Emblem + Roster Selection */}
          <div className="relative z-10 mx-auto my-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 py-4 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              {/* Custom SVG Anime Title Lockup */}
              <svg
                viewBox="0 0 460 120"
                className="w-full max-w-[440px] drop-shadow-[0_8px_24px_rgba(225,29,72,0.35)]"
                aria-label="Sakura Clash: Heartbeat Academy"
              >
                <path
                  d="M28 24 C36 8, 52 8, 58 24 C74 18, 78 36, 60 44 C70 58, 52 68, 42 54 C30 68, 14 56, 26 42 C10 34, 14 16, 28 24 Z"
                  fill="#fb7185"
                  stroke="#fff1f2"
                  strokeWidth="2.5"
                />
                <circle cx="43" cy="37" r="6" fill="#fff1f2" />
                <text
                  x="92"
                  y="48"
                  fill="#ffffff"
                  fontSize="40"
                  fontWeight="900"
                  letterSpacing="-1.2"
                  fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                >
                  SAKURA CLASH
                </text>
                <text
                  x="94"
                  y="80"
                  fill="#fda4af"
                  fontSize="17"
                  fontWeight="700"
                  letterSpacing="3.4"
                  fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                >
                  HEARTBEAT ACADEMY
                </text>
                <path d="M94 94 H420" stroke="#fb7185" strokeWidth="2" strokeOpacity="0.65" />
              </svg>

              <p className="max-w-md text-sm leading-relaxed text-rose-100/90">
                Choose your martial-arts club ace, nail hilarious bento-box comedy choices to boost your Heart Meter, and clash across sunset rooftops!
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  data-start="true"
                  onClick={startStoryMode}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-rose-600 px-7 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-rose-500"
                >
                  <Heart className="h-4 w-4 fill-current" />
                  <span>Start Story &amp; Duel</span>
                </button>
                <button
                  type="button"
                  onClick={startQuickMatch}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-black/55 px-6 text-sm font-semibold text-white transition-colors hover:bg-black/80"
                >
                  <Swords className="h-4 w-4" />
                  <span>Quick Arena Match</span>
                </button>
              </div>
            </div>

            {/* Fighter Selection */}
            <div className="space-y-3 lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-200">
                Select Your Fighter
              </p>
              <div className="space-y-2.5">
                {ROSTER_IDS.map((id) => {
                  const f = FIGHTERS[id];
                  const selected = playerId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectPlayerFighter(id)}
                      className={`flex w-full items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition-all ${
                        selected
                          ? 'border-rose-400 bg-[#1f1224]/95 shadow-lg'
                          : 'border-white/15 bg-black/55 hover:border-white/35'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-block h-3 w-3 rounded-full"
                            style={{ backgroundColor: f.accentColor }}
                          />
                          <span className="font-display text-base font-bold text-white">
                            {f.name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-rose-100/80">
                          {f.role} · Finisher: {f.finisherName}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono-tabular text-xs font-bold uppercase text-rose-300">
                        {selected ? 'Selected' : 'Pick'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Flat Single-Line Control Hint */}
          <p className="relative z-10 text-center font-mono-tabular text-xs text-white/75">
            A/D Move · W Jump · J Jab · K Kick · L Heart Finisher · Space Guard · P Pause · Enter Start
          </p>
        </div>
      )}

      {/* COMEDY & ROMANCE VISUAL NOVEL CHAPTER STAGE */}
      {phase === 'story' && (
        <div className="relative flex flex-1 flex-col justify-between overflow-y-auto px-5 py-5 sm:px-10">
          <img
            src={storyNode.sceneBackdrop}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top opacity-80"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d0a12] via-[#0d0a12]/45 to-[#0d0a12]/35"
          />

          {/* Perimeter HUD */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="rounded-full border border-white/15 bg-black/70 px-3.5 py-1 font-mono-tabular text-xs font-bold uppercase tracking-wider text-rose-200">
              {storyNode.stageTitle}
            </span>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 rounded-full border border-rose-400/40 bg-black/75 px-3.5 py-1.5 font-mono-tabular text-xs font-bold text-rose-200">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                <span>Affection {affection}%</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Exit to store"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/70 text-white hover:bg-black/90"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Visual Novel Reading & Choice Panel (Bottom-Anchored so character faces stay visible) */}
          <div className="relative z-10 mx-auto mt-auto w-full max-w-3xl rounded-3xl border border-white/20 bg-[#120d19]/92 p-5 shadow-2xl sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <span className="font-display text-lg font-bold text-rose-300">
                {storyNode.speaker}
              </span>
              <span className="font-mono-tabular text-xs text-white/70">
                {playerProfile.name} vs {rivalProfile.name}
              </span>
            </div>

            {!selectedChoice ? (
              <>
                <p className="mt-4 max-w-[68ch] text-base leading-relaxed text-white">
                  {storyNode.prompt}
                </p>

                <div className="mt-6 space-y-3">
                  {storyNode.choices.map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => handleChooseStoryOption(choice)}
                      className="flex w-full flex-col justify-between gap-1.5 rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-left transition-colors hover:border-rose-400 hover:bg-rose-500/15 sm:flex-row sm:items-center"
                    >
                      <span className="text-sm font-semibold text-white">{choice.label}</span>
                      <span className="shrink-0 font-mono-tabular text-xs font-bold text-rose-300">
                        {choice.tone} · +{choice.affectionDelta} Heart
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-5 space-y-5">
                <div className="rounded-2xl border border-rose-400/35 bg-rose-950/35 p-4">
                  <p className="font-mono-tabular text-xs font-bold uppercase tracking-wider text-rose-300">
                    {selectedChoice.calloutBadge}
                  </p>
                  <p className="mt-1.5 text-base leading-relaxed text-white">
                    {selectedChoice.reactionLine}
                  </p>
                  <p className="mt-2 font-mono-tabular text-xs text-emerald-300">
                    Gained: +{selectedChoice.affectionDelta}% Heart
                    {selectedChoice.attackBonusPct > 0 ? ` · +${selectedChoice.attackBonusPct}% Attack` : ''}
                    {selectedChoice.guardBonusPct > 0 ? ` · +${selectedChoice.guardBonusPct}% Guard` : ''}
                    {selectedChoice.healHp > 0 ? ` · +${selectedChoice.healHp} Max HP` : ''}
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    data-start="true"
                    onClick={handleAdvanceFromStory}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-rose-600 px-7 text-sm font-bold text-white shadow-lg hover:bg-rose-500"
                  >
                    <Swords className="h-4 w-4" />
                    <span>
                      {storyChapter === 'intro' ? 'Start Round 1 Duel' : 'Continue to Round 2'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="h-4" />
        </div>
      )}

      {/* 60FPS CANVAS ARENA + PERIMETER HUD */}
      {(phase === 'playing' || phase === 'paused') && (
        <div className="relative flex flex-1 flex-col items-center justify-between px-3 py-3 sm:px-6 sm:py-4">
          {/* Top Fighting Game HUD Cluster (Zero Blur Over Canvas) */}
          <div className="grid w-full max-w-[1040px] grid-cols-[1fr_auto_1fr] items-start gap-3 sm:gap-5">
            {/* Player HP + Heart Meter */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-sm font-bold text-white sm:text-base">
                  {playerProfile.name}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-rose-300">
                  {Array.from({ length: 2 })
                    .map((_, i) => (i < playerRounds ? '★' : '☆'))
                    .join(' ')}
                </span>
              </div>
              <div className="relative h-4 overflow-hidden rounded-md border border-white/25 bg-[#1b1524]">
                <div
                  ref={playerGhostBarRef}
                  className="absolute inset-y-0 left-0 bg-amber-300/75"
                  style={{ width: '100%' }}
                />
                <div
                  ref={playerHpBarRef}
                  className="absolute inset-y-0 left-0 bg-rose-500"
                  style={{ width: '100%' }}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-[11px] font-bold uppercase text-pink-200">
                  HEART
                </span>
                <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                  <div
                    ref={playerMeterBarRef}
                    className="absolute inset-y-0 left-0 bg-pink-400"
                    style={{ width: '25%' }}
                  />
                </div>
              </div>
            </div>

            {/* Center Round Timer */}
            <div className="flex flex-col items-center px-2">
              <span className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-rose-200">
                ROUND {roundNumber}
              </span>
              <span
                ref={timerRef}
                className="font-mono-tabular text-2xl font-black leading-none text-white sm:text-3xl"
              >
                60
              </span>
            </div>

            {/* Rival HP + Utility Controls */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-bold text-sky-300">
                  {Array.from({ length: 2 })
                    .map((_, i) => (i < aiRounds ? '★' : '☆'))
                    .join(' ')}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-white sm:text-base">
                    {rivalProfile.name}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setMuted((m) => !m);
                    }}
                    aria-label="Toggle Mute [M]"
                    className="flex h-7 w-7 items-center justify-center rounded border border-white/20 bg-black/60 text-white hover:bg-white/15"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setPhase((p) => (p === 'paused' ? 'playing' : 'paused'));
                    }}
                    aria-label="Pause Match [P]"
                    className="flex h-7 w-7 items-center justify-center rounded border border-white/20 bg-black/60 text-white hover:bg-white/15"
                  >
                    <Pause className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={onClose}
                    aria-label="Close Game"
                    className="flex h-7 w-7 items-center justify-center rounded border border-white/20 bg-black/60 text-white hover:bg-white/15"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="relative h-4 overflow-hidden rounded-md border border-white/25 bg-[#1b1524]">
                <div
                  ref={aiGhostBarRef}
                  className="absolute inset-y-0 right-0 bg-amber-300/75"
                  style={{ width: '100%' }}
                />
                <div
                  ref={aiHpBarRef}
                  className="absolute inset-y-0 right-0 bg-sky-500"
                  style={{ width: '100%' }}
                />
              </div>
              <div className="flex items-center justify-end gap-2 font-mono-tabular text-[11px] font-semibold text-rose-200">
                <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                <span>Affection {affection}%</span>
              </div>
            </div>
          </div>

          {/* 16:9 HTML5 Canvas Playfield */}
          <div
            className={`relative my-2 mx-auto aspect-[16/9] w-full max-w-[1040px] overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl ${
              embedded ? 'min-h-0 flex-1' : 'max-h-[70vh]'
            }`}
          >
            <canvas
              ref={canvasRef}
              width={ARENA_WIDTH}
              height={ARENA_HEIGHT}
              data-testid="anime-fight-canvas"
              className="h-full w-full object-contain"
            />
          </div>

          {/* Unified Arcade Control Bar (Clickable + Keyboard Synced) */}
          <div className="flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={() => {
                  inputRef.current.left = true;
                }}
                onMouseUp={() => {
                  inputRef.current.left = false;
                }}
                onMouseLeave={() => {
                  inputRef.current.left = false;
                }}
                onTouchStart={() => {
                  inputRef.current.left = true;
                }}
                onTouchEnd={() => {
                  inputRef.current.left = false;
                }}
                className="h-10 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-bold hover:bg-white/20"
              >
                ← Left [A]
              </button>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={() => {
                  inputRef.current.right = true;
                }}
                onMouseUp={() => {
                  inputRef.current.right = false;
                }}
                onMouseLeave={() => {
                  inputRef.current.right = false;
                }}
                onTouchStart={() => {
                  inputRef.current.right = true;
                }}
                onTouchEnd={() => {
                  inputRef.current.right = false;
                }}
                className="h-10 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-bold hover:bg-white/20"
              >
                Right [D] →
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  inputRef.current.jumpPressed = true;
                }}
                className="h-10 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-bold hover:bg-white/20"
              >
                Jump [W]
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={() => {
                  inputRef.current.guard = true;
                }}
                onMouseUp={() => {
                  inputRef.current.guard = false;
                }}
                onMouseLeave={() => {
                  inputRef.current.guard = false;
                }}
                onTouchStart={() => {
                  inputRef.current.guard = true;
                }}
                onTouchEnd={() => {
                  inputRef.current.guard = false;
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3.5 text-xs font-bold text-sky-100 hover:bg-sky-500/35"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Guard [Space]</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  inputRef.current.jabPressed = true;
                }}
                className="h-10 rounded-xl border border-amber-400/40 bg-amber-500/20 px-4 text-xs font-bold text-amber-100 hover:bg-amber-500/35"
              >
                Jab [J]
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  inputRef.current.kickPressed = true;
                }}
                className="h-10 rounded-xl border border-rose-400/40 bg-rose-500/25 px-4 text-xs font-bold text-rose-100 hover:bg-rose-500/40"
              >
                Sakura Kick [K]
              </button>
              <button
                type="button"
                tabIndex={-1}
                disabled={!finisherReady}
                onClick={(e) => {
                  e.currentTarget.blur();
                  inputRef.current.specialPressed = true;
                }}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition-colors ${
                  finisherReady
                    ? 'bg-rose-600 text-white shadow-lg hover:bg-rose-500'
                    : 'cursor-not-allowed border border-white/10 bg-white/5 text-white/40'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Heart Finisher [L]</span>
              </button>
            </div>
          </div>

          {/* PAUSE MODAL */}
          {phase === 'paused' && (
            <div
              className={`${
                embedded ? 'absolute' : 'fixed'
              } inset-0 z-20 flex items-center justify-center bg-black/75 p-4`}
            >
              <div className="w-full max-w-sm space-y-4 rounded-3xl border border-white/15 bg-[#15101d] p-6 text-center shadow-2xl">
                <h2 className="font-display text-2xl font-bold text-white">Match Paused</h2>
                <p className="text-xs text-rose-100/75">
                  Round {roundNumber} · Affection {affection}%
                </p>
                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setPhase('playing')}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-rose-600 text-sm font-bold text-white hover:bg-rose-500"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Resume Duel</span>
                  </button>
                  <button
                    type="button"
                    onClick={startStoryMode}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/5 text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Restart Story</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhase('title')}
                    className="flex h-10 w-full items-center justify-center rounded-full text-xs font-semibold text-white/70 hover:text-white"
                  >
                    Back to Title Screen
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VICTORY / GAME OVER ENDING MODAL */}
      {phase === 'gameover' && ending && (
        <div className="relative flex flex-1 items-center justify-center overflow-y-auto p-6">
          <img
            src={ending.backdrop}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[#0d0a12]/80"
          />

          <div className="relative z-10 w-full max-w-xl space-y-5 rounded-3xl border border-rose-400/30 bg-[#150f1e]/95 p-7 shadow-2xl">
            <div className="space-y-1">
              <span className="font-mono-tabular text-xs font-bold uppercase tracking-widest text-rose-300">
                {ending.subtitle}
              </span>
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                {ending.title}
              </h2>
            </div>

            <p className="text-sm leading-relaxed text-rose-100/90">{ending.epilogue}</p>

            <div className="grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center">
              <div>
                <p className="text-[11px] uppercase text-white/60">Final Score</p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-white">
                  {playerRounds} - {aiRounds}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-white/60">Affection</p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-rose-300">
                  {affection}%
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-white/60">Max Combo</p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-amber-300">
                  {matchStats.maxCombo}x
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-full border border-white/20 px-6 text-xs font-semibold text-white hover:bg-white/10"
              >
                Back to MTP Store
              </button>
              <button
                type="button"
                data-start="true"
                onClick={startStoryMode}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-rose-600 px-7 text-xs font-bold text-white hover:bg-rose-500"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

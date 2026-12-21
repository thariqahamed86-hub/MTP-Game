import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BookOpen,
  Compass,
  Dna,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { SpliceArchitectPlan } from '../utils/aiHelpers';
import {
  BASE_CREATURES,
  ELEMENT_COLORS,
  buildHybridName,
  calculateCaptureChance,
  createCombatantRuntime,
  getCreatureMoves,
  loadSpliceSave,
  persistSpliceSave,
  pickWildEncounter,
  resolveBattleMove,
  spliceCreatures,
  type CombatantRuntime,
  type ElementType,
  type MoveSlot,
  type SpliceCreature,
  type SpliceSaveState,
} from '../utils/spliceGameEngine';
import {
  buildCreatureGroup,
  createCaptureCube,
  createSanctuaryWorld,
  type CreatureRig,
} from '../utils/spliceThreeBuilder';

interface Splice3DGameModalProps {
  open: boolean;
  gameTitle: string;
  embedded?: boolean;
  onClose: () => void;
  onSessionComplete?: (summary: { captures: number; wins: number }) => void;
}

type ModalScreen = 'title' | 'playing' | 'paused' | 'victory';
type DrawerTab = 'none' | 'dex' | 'lab';
type CameraPreset = 'duel' | 'showcase';

interface ProjectileVfx {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  duration: number;
  arcHeight: number;
  onImpact?: () => void;
}

interface CaptureCubeAnim {
  mesh: THREE.Group;
  phase: 'throw' | 'wobble' | 'done';
  t: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  success: boolean;
  onComplete: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) return true;
    const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const rendererStr = String(
      (gl as WebGLRenderingContext).getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '',
    );
    return /SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

function playSynthSfx(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  kind: 'attack' | 'heal' | 'shield' | 'capture' | 'splice' | 'ui',
) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'attack') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (kind === 'heal' || kind === 'shield') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'heal' ? 440 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'heal' ? 880 : 520, now + 0.24);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'splice' || kind === 'capture') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.setValueAtTime(540, now + 0.1);
      osc.frequency.setValueAtTime(720, now + 0.2);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  } catch {
    // ignore audio restrictions
  }
}

export function Splice3DGameModal({
  open,
  gameTitle,
  embedded = false,
  onClose,
  onSessionComplete,
}: Splice3DGameModalProps) {
  const [save, setSave] = useState<SpliceSaveState>(() => loadSpliceSave());
  const [screen, setScreen] = useState<ModalScreen>('title');
  const [drawer, setDrawer] = useState<DrawerTab>('none');
  const [dexFilter, setDexFilter] = useState<ElementType | 'All' | 'Hybrids'>('All');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('duel');
  const [muted, setMuted] = useState(false);

  // DNA Splicing Lab selections
  const [spliceSlotA, setSpliceSlotA] = useState<number>(1);
  const [spliceSlotB, setSpliceSlotB] = useState<number>(11);
  const [customHybridName, setCustomHybridName] = useState('');

  // Server-side Gemini AI DNA Architect & Battle Tactician state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTipLoading, setAiTipLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPlan, setAiPlan] = useState<SpliceArchitectPlan | null>(null);

  // Active Battle State
  const allOwnedCreatures = useMemo<SpliceCreature[]>(() => {
    const unlockedSet = new Set(save.unlockedIds);
    const unlockedBase = BASE_CREATURES.filter((c) => unlockedSet.has(c.baseId));
    return [...save.hybrids, ...unlockedBase];
  }, [save.unlockedIds, save.hybrids]);

  const activePlayerCreature = useMemo<SpliceCreature>(() => {
    return (
      allOwnedCreatures.find((c) => c.uid === save.activeUid) ||
      allOwnedCreatures[0] ||
      BASE_CREATURES[0]
    );
  }, [allOwnedCreatures, save.activeUid]);

  const [playerRt, setPlayerRt] = useState<CombatantRuntime>(() =>
    createCombatantRuntime(activePlayerCreature),
  );
  const [enemyRt, setEnemyRt] = useState<CombatantRuntime>(() =>
    createCombatantRuntime(pickWildEncounter(save.unlockedIds, activePlayerCreature.baseId)),
  );
  const [battleBusy, setBattleBusy] = useState(false);
  const [battleBanner, setBattleBanner] = useState(
    'Wild Chimera appeared! Strike, unleash Superpowers, or throw a Capture Cube.',
  );
  const [outcomeInfo, setOutcomeInfo] = useState<{
    title: string;
    subtitle: string;
    capturedCreature?: SpliceCreature;
  } | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // Mutable Three.js simulation state inside ref so React HUD updates never recreate WebGLRenderer
  const simRef = useRef<{
    scene: THREE.Scene | null;
    playerRig: CreatureRig | null;
    enemyRig: CreatureRig | null;
    playerDisposables: Array<{ dispose: () => void }>;
    enemyDisposables: Array<{ dispose: () => void }>;
    vfxDisposables: Array<{ dispose: () => void }>;
    projectiles: ProjectileVfx[];
    captureAnim: CaptureCubeAnim | null;
    playerLunge: number;
    enemyLunge: number;
    playerFlash: number;
    enemyFlash: number;
    trauma: number;
    orbitAngle: number;
    targetOrbitAngle: number;
    cameraZoom: number;
    targetZoom: number;
    preset: CameraPreset;
    keysHeld: Set<string>;
    dragging: boolean;
    lastPointerX: number;
  }>({
    scene: null,
    playerRig: null,
    enemyRig: null,
    playerDisposables: [],
    enemyDisposables: [],
    vfxDisposables: [],
    projectiles: [],
    captureAnim: null,
    playerLunge: 0,
    enemyLunge: 0,
    playerFlash: 0,
    enemyFlash: 0,
    trauma: 0,
    orbitAngle: 0.16,
    targetOrbitAngle: 0.16,
    cameraZoom: 1.0,
    targetZoom: 1.0,
    preset: 'duel',
    keysHeld: new Set(),
    dragging: false,
    lastPointerX: 0,
  });

  simRef.current.preset = cameraPreset;

  const swapCreatureRig = useCallback(
    (side: 'player' | 'enemy', creature: SpliceCreature) => {
      const sim = simRef.current;
      if (!sim.scene) return;
      const oldRig = side === 'player' ? sim.playerRig : sim.enemyRig;
      const oldBucket = side === 'player' ? sim.playerDisposables : sim.enemyDisposables;
      if (oldRig) {
        sim.scene.remove(oldRig.root);
      }
      oldBucket.forEach((d) => d.dispose());
      oldBucket.length = 0;

      const newRig = buildCreatureGroup(creature, oldBucket);
      if (side === 'player') {
        newRig.root.position.set(-2.25, 0, 0.45);
        newRig.root.rotation.y = Math.PI * 0.42;
        sim.playerRig = newRig;
      } else {
        newRig.root.position.set(2.25, 0, -0.45);
        newRig.root.rotation.y = -Math.PI * 0.58;
        sim.enemyRig = newRig;
      }
      sim.scene.add(newRig.root);
    },
    [],
  );

  // Sync player/enemy 3D rigs when selected creature or opponent changes
  useEffect(() => {
    if (!open) return;
    swapCreatureRig('player', playerRt.creature);
  }, [open, playerRt.creature, swapCreatureRig]);

  useEffect(() => {
    if (!open) return;
    swapCreatureRig('enemy', enemyRt.creature);
  }, [open, enemyRt.creature, swapCreatureRig]);

  // Sync shield visibility cleanly
  useEffect(() => {
    if (simRef.current.playerRig) {
      simRef.current.playerRig.shieldMesh.visible = playerRt.shield > 0;
    }
    if (simRef.current.enemyRig) {
      simRef.current.enemyRig.shieldMesh.visible = enemyRt.shield > 0;
    }
  }, [playerRt.shield, enemyRt.shield]);

  // Sync document.body.dataset.state cleanly
  useEffect(() => {
    if (!open) {
      delete document.body.dataset.state;
      return;
    }
    document.body.dataset.state = screen === 'victory' ? 'gameover' : screen;
    return () => {
      delete document.body.dataset.state;
    };
  }, [open, screen]);

  // Reset state whenever opened freshly + check URL autostart
  useEffect(() => {
    if (!open) return;
    const loaded = loadSpliceSave();
    setSave(loaded);
    const owned = [
      ...loaded.hybrids,
      ...BASE_CREATURES.filter((c) => loaded.unlockedIds.includes(c.baseId)),
    ];
    const starter = owned.find((c) => c.uid === loaded.activeUid) || owned[0] || BASE_CREATURES[0];
    setPlayerRt(createCombatantRuntime(starter));
    setEnemyRt(createCombatantRuntime(pickWildEncounter(loaded.unlockedIds, starter.baseId)));
    setOutcomeInfo(null);
    setDrawer('none');
    setBattleBusy(false);

    try {
      const auto = new URLSearchParams(window.location.search).get('autostart');
      setScreen(auto === '3d' ? 'playing' : 'title');
    } catch {
      setScreen('title');
    }
  }, [open]);

  const spawnProjectileVfx = useCallback(
    (
      fromSide: 'player' | 'enemy',
      colorHex: string,
      onImpact: () => void,
    ) => {
      const sim = simRef.current;
      if (!sim.scene) {
        onImpact();
        return;
      }
      const geo = new THREE.OctahedronGeometry(0.32, 1);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.25,
        roughness: 0.15,
      });
      sim.vfxDisposables.push(geo, mat);
      const orb = new THREE.Mesh(geo, mat);
      const start =
        fromSide === 'player'
          ? new THREE.Vector3(-1.7, 1.15, 0.3)
          : new THREE.Vector3(1.7, 1.15, -0.3);
      const end =
        fromSide === 'player'
          ? new THREE.Vector3(2.25, 1.0, -0.45)
          : new THREE.Vector3(-2.25, 1.0, 0.45);

      orb.position.copy(start);
      sim.scene.add(orb);
      if (fromSide === 'player') sim.playerLunge = 1.0;
      else sim.enemyLunge = 1.0;

      sim.projectiles.push({
        mesh: orb,
        start,
        end,
        progress: 0,
        duration: 0.25,
        arcHeight: 0.85,
        onImpact,
      });
    },
    [],
  );

  // Initialize Three.js WebGLRenderer once per open lifecycle
  useEffect(() => {
    if (!open || !canvasMountRef.current) return;
    const mount = canvasMountRef.current;
    const isSoftwareGl = detectSoftwareWebGL();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 960, mount.clientHeight || 540);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8bc6f7);
    scene.fog = new THREE.FogExp2(0x9fd4fa, 0.015);
    simRef.current.scene = scene;

    // PMREM Studio + Outdoor Environment Lighting
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3b6340, 0.85);
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.25);
    sun.position.set(10, 16, 11);
    sun.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 42;
      sun.shadow.camera.left = -14;
      sun.shadow.camera.right = 14;
      sun.shadow.camera.top = 14;
      sun.shadow.camera.bottom = -14;
      sun.shadow.bias = -0.0005;
    }
    scene.add(hemi, sun);

    const world = createSanctuaryWorld(scene);

    // Mount initial creatures immediately
    swapCreatureRig('player', playerRt.creature);
    swapCreatureRig('enemy', enemyRt.creature);

    const camera = new THREE.PerspectiveCamera(
      45,
      (mount.clientWidth || 960) / (mount.clientHeight || 540),
      0.1,
      120,
    );

    // Pre-allocated scratch vectors (Zero-GC render loop)
    const camTargetPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const tempVec = new THREE.Vector3();
    const startTimeMs = performance.now();
    let lastTimeMs = startTimeMs;

    const resizeObserver = new ResizeObserver(() => {
      const w = mount.clientWidth || 960;
      const h = mount.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mount);

    let disposed = false;
    let rafId = 0;
    let timerIds: number[] = [];

    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (typeof glCtx.fenceSync === 'function' && typeof glCtx.clientWaitSync === 'function') {
        const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        glCtx.flush();
        const poll = () => {
          if (disposed) {
            if (sync) glCtx.deleteSync(sync);
            return;
          }
          if (!sync) {
            const id = window.setTimeout(cb, 80);
            timerIds.push(id);
            return;
          }
          const status = glCtx.clientWaitSync(sync, 0, 0);
          if (status === glCtx.TIMEOUT_EXPIRED) {
            const id = window.setTimeout(poll, 5);
            timerIds.push(id);
          } else {
            glCtx.deleteSync(sync);
            const id = window.setTimeout(cb, 80);
            timerIds.push(id);
          }
        };
        const id = window.setTimeout(poll, 0);
        timerIds.push(id);
      } else {
        const id = window.setTimeout(cb, 120);
        timerIds.push(id);
      }
    };

    const animate = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      const elapsed = (nowMs - startTimeMs) / 1000;
      const sim = simRef.current;

      // Keyboard orbit adjustments
      if (sim.keysHeld.has('ArrowLeft') || sim.keysHeld.has('KeyA')) {
        sim.targetOrbitAngle -= dt * 1.6;
      }
      if (sim.keysHeld.has('ArrowRight') || sim.keysHeld.has('KeyD')) {
        sim.targetOrbitAngle += dt * 1.6;
      }
      if (sim.keysHeld.has('ArrowUp') || sim.keysHeld.has('KeyW')) {
        sim.targetZoom = Math.max(0.65, sim.targetZoom - dt * 0.9);
      }
      if (sim.keysHeld.has('ArrowDown') || sim.keysHeld.has('KeyS')) {
        sim.targetZoom = Math.min(1.45, sim.targetZoom + dt * 0.9);
      }

      sim.orbitAngle = THREE.MathUtils.damp(sim.orbitAngle, sim.targetOrbitAngle, 7, dt);
      sim.cameraZoom = THREE.MathUtils.damp(sim.cameraZoom, sim.targetZoom, 7, dt);

      // Animate world props
      world.pedestalRing.rotation.z = elapsed * 0.45;
      world.dnaHelixGroup.rotation.y = elapsed * 0.7;
      world.cloudRing.rotation.y = elapsed * 0.025;
      world.pylons.forEach((p, idx) => {
        p.position.y = 1.85 + Math.sin(elapsed * 2.1 + idx) * 0.14;
        p.rotation.y = elapsed * 0.8 + idx;
      });

      // Animate player rig
      if (sim.playerRig) {
        const rig = sim.playerRig;
        sim.playerLunge = Math.max(0, sim.playerLunge - dt * 2.6);
        sim.playerFlash = Math.max(0, sim.playerFlash - dt * 4.5);
        const targetX = sim.preset === 'showcase' ? -0.95 : -2.25 + Math.sin(sim.playerLunge * Math.PI) * 1.3;
        const targetZ = sim.preset === 'showcase' ? 0 : 0.45 - Math.sin(sim.playerLunge * Math.PI) * 0.3;
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, 10, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, targetZ, 10, dt);
        rig.bodyPivot.position.y = rig.baseY + Math.sin(elapsed * 3.1) * 0.045;
        rig.tailPivot.rotation.y = Math.sin(elapsed * 4.2) * 0.25;
        if (rig.haloPivot) rig.haloPivot.rotation.y = elapsed * 1.8;
        if (rig.leftWing && rig.rightWing) {
          const flap = Math.sin(elapsed * 5.2) * 0.28;
          rig.leftWing.rotation.z = flap;
          rig.rightWing.rotation.z = -flap;
        }
        rig.hitMaterials.forEach((m) => {
          m.emissiveIntensity = sim.playerFlash > 0 ? 0.9 : 0;
          m.emissive.setHex(sim.playerFlash > 0 ? 0xffffff : 0x000000);
        });
        rig.shieldMesh.rotation.y = elapsed * 0.9;
      }

      // Animate enemy rig
      if (sim.enemyRig) {
        const rig = sim.enemyRig;
        sim.enemyLunge = Math.max(0, sim.enemyLunge - dt * 2.6);
        sim.enemyFlash = Math.max(0, sim.enemyFlash - dt * 4.5);
        const targetX = sim.preset === 'showcase' ? 2.2 : 2.25 - Math.sin(sim.enemyLunge * Math.PI) * 1.3;
        const targetZ = sim.preset === 'showcase' ? -0.4 : -0.45 + Math.sin(sim.enemyLunge * Math.PI) * 0.3;
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, 10, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, targetZ, 10, dt);
        rig.bodyPivot.position.y = rig.baseY + Math.cos(elapsed * 2.9) * 0.045;
        rig.tailPivot.rotation.y = Math.cos(elapsed * 4.0) * 0.25;
        if (rig.haloPivot) rig.haloPivot.rotation.y = -elapsed * 1.8;
        if (rig.leftWing && rig.rightWing) {
          const flap = Math.cos(elapsed * 4.8) * 0.26;
          rig.leftWing.rotation.z = flap;
          rig.rightWing.rotation.z = -flap;
        }
        rig.hitMaterials.forEach((m) => {
          m.emissiveIntensity = sim.enemyFlash > 0 ? 0.9 : 0;
          m.emissive.setHex(sim.enemyFlash > 0 ? 0xffffff : 0x000000);
        });
        rig.shieldMesh.rotation.y = -elapsed * 0.9;
      }

      // Advance projectiles
      for (let i = sim.projectiles.length - 1; i >= 0; i -= 1) {
        const proj = sim.projectiles[i];
        proj.progress += dt / proj.duration;
        if (proj.progress >= 1) {
          scene.remove(proj.mesh);
          const impactCb = proj.onImpact;
          sim.projectiles.splice(i, 1);
          impactCb?.();
        } else {
          const t = proj.progress;
          tempVec.lerpVectors(proj.start, proj.end, t);
          tempVec.y += Math.sin(t * Math.PI) * proj.arcHeight;
          proj.mesh.position.copy(tempVec);
          proj.mesh.rotation.x += dt * 9;
          proj.mesh.rotation.y += dt * 11;
        }
      }

      // Advance Capture Cube throw/wobble animation
      if (sim.captureAnim) {
        const cap = sim.captureAnim;
        cap.t += dt;
        if (cap.phase === 'throw') {
          const u = Math.min(1, cap.t / 0.36);
          tempVec.lerpVectors(cap.start, cap.end, u);
          tempVec.y += Math.sin(u * Math.PI) * 2.2;
          cap.mesh.position.copy(tempVec);
          cap.mesh.rotation.x += dt * 12;
          if (u >= 1) {
            cap.phase = 'wobble';
            cap.t = 0;
            if (sim.enemyRig) sim.enemyRig.root.scale.setScalar(0.18);
          }
        } else if (cap.phase === 'wobble') {
          cap.mesh.position.set(cap.end.x, 0.34, cap.end.z);
          cap.mesh.rotation.set(0, 0, Math.sin(cap.t * 16) * 0.36);
          if (cap.t >= 0.85) {
            cap.phase = 'done';
            scene.remove(cap.mesh);
            if (!cap.success && sim.enemyRig) {
              sim.enemyRig.root.scale.setScalar(1);
            }
            const doneCb = cap.onComplete;
            sim.captureAnim = null;
            doneCb();
          }
        }
      }

      // Smooth damped camera + trauma shake (trauma^2) + responsive mobile framing
      sim.trauma = Math.max(0, sim.trauma - dt * 2.1);
      const shakeAmt = sim.trauma * sim.trauma * 0.28;
      const shakeX = Math.sin(elapsed * 47) * shakeAmt;
      const shakeY = Math.cos(elapsed * 53) * shakeAmt;

      const aspectPullback = camera.aspect < 1 ? Math.min(1.65, 1.05 / Math.max(0.62, camera.aspect)) : 1;
      const baseDist = (sim.preset === 'showcase' ? 6.6 : 11.4) * sim.cameraZoom * aspectPullback;
      const baseHeight = sim.preset === 'showcase' ? 2.75 : 4.55;
      const focusX = sim.preset === 'showcase' ? -0.95 : 0;

      camTargetPos.set(
        focusX + Math.sin(sim.orbitAngle) * baseDist + shakeX,
        baseHeight + shakeY,
        Math.cos(sim.orbitAngle) * baseDist,
      );
      camera.position.lerp(camTargetPos, 1 - Math.exp(-8 * dt));
      lookTarget.set(focusX, 1.05, 0);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    if (isSoftwareGl) {
      afterDraw(animate);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      timerIds.forEach((id) => window.clearTimeout(id));
      timerIds = [];
      resizeObserver.disconnect();
      world.dispose();
      simRef.current.playerDisposables.forEach((d) => d.dispose());
      simRef.current.enemyDisposables.forEach((d) => d.dispose());
      simRef.current.vfxDisposables.forEach((d) => d.dispose());
      simRef.current.playerDisposables = [];
      simRef.current.enemyDisposables = [];
      simRef.current.vfxDisposables = [];
      simRef.current.projectiles = [];
      simRef.current.captureAnim = null;
      simRef.current.playerRig = null;
      simRef.current.enemyRig = null;
      simRef.current.scene = null;
      envRT.dispose();
      renderer.dispose();
      mount.innerHTML = '';
    };
    // Intentionally initialize Three.js WebGL context once per open modal session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Global keyboard listeners (orbit keys, P/Esc pause, blur cleanup)
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (drawer !== 'none') {
          setDrawer('none');
          return;
        }
        setScreen((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
        return;
      }

      if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        setScreen('playing');
        return;
      }

      if (screen === 'playing') {
        simRef.current.keysHeld.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keysHeld.delete(e.code);
    };

    const clearHeld = () => {
      simRef.current.keysHeld.clear();
      simRef.current.dragging = false;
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
  }, [open, screen, drawer]);

  const filteredDex = useMemo(() => {
    if (dexFilter === 'Hybrids') return save.hybrids;
    if (dexFilter === 'All') return BASE_CREATURES;
    return BASE_CREATURES.filter((c) => c.element === dexFilter);
  }, [dexFilter, save.hybrids]);

  if (!open) return null;

  const updateSaveAndPersist = (updater: (prev: SpliceSaveState) => SpliceSaveState) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSpliceSave(next);
      return next;
    });
  };

  const handleStartArena = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    playSynthSfx(audioCtxRef, mutedRef.current, 'ui');
    setScreen('playing');
  };

  const startNewWildEncounter = (targetSpecies?: SpliceCreature) => {
    const chosenEnemy =
      targetSpecies || pickWildEncounter(save.unlockedIds, playerRt.creature.baseId);
    setPlayerRt(createCombatantRuntime(playerRt.creature));
    setEnemyRt(createCombatantRuntime(chosenEnemy));
    setOutcomeInfo(null);
    setBattleBusy(false);
    setScreen('playing');
    setDrawer('none');
    setCameraPreset('duel');
    if (simRef.current.enemyRig) simRef.current.enemyRig.root.scale.setScalar(1);
    setBattleBanner(
      `Wild ${chosenEnemy.dexNumber} ${chosenEnemy.name} (${chosenEnemy.element}) entered the ring!`,
    );
  };

  const runEnemyCounterTurn = (
    nextPlayer: CombatantRuntime,
    nextEnemy: CombatantRuntime,
  ) => {
    if (nextEnemy.hp <= 0) {
      setBattleBusy(false);
      setOutcomeInfo({
        title: `Defeated ${nextEnemy.creature.name}!`,
        subtitle: 'XP surged through the DNA Sanctuary. Summon another wild challenger or splice DNA!',
      });
      updateSaveAndPersist((s) => ({ ...s, wins: s.wins + 1 }));
      setScreen('victory');
      onSessionComplete?.({ captures: save.unlockedIds.length, wins: save.wins + 1 });
      return;
    }

    if (nextEnemy.stunned) {
      nextEnemy.stunned = false;
      setPlayerRt({ ...nextPlayer });
      setEnemyRt({ ...nextEnemy });
      setBattleBanner(`${nextEnemy.creature.name} is stunned by your superpower & skips its turn!`);
      setBattleBusy(false);
      return;
    }

    const usePower = nextEnemy.energy >= nextEnemy.creature.superpower.energyCost;
    const enemySlot: MoveSlot = usePower ? 'power1' : 'basic';
    const enemyVfxColor = usePower
      ? nextEnemy.creature.superpower.vfxColor
      : ELEMENT_COLORS[nextEnemy.creature.element].hex;

    spawnProjectileVfx('enemy', enemyVfxColor, () => {
      const updatedPlayer = { ...nextPlayer };
      const updatedEnemy = { ...nextEnemy };
      const enemyOutcome = resolveBattleMove(updatedEnemy, updatedPlayer, enemySlot);

      simRef.current.playerFlash = 1.0;
      simRef.current.trauma = Math.min(1, simRef.current.trauma + 0.48);
      playSynthSfx(audioCtxRef, mutedRef.current, 'attack');

      setPlayerRt(updatedPlayer);
      setEnemyRt(updatedEnemy);
      setBattleBanner(enemyOutcome.logText);
      setBattleBusy(false);

      if (updatedPlayer.hp <= 0) {
        setOutcomeInfo({
          title: `${updatedPlayer.creature.name} Retreated`,
          subtitle: 'Restore energy at the sanctuary pedestal or splice a stronger hybrid!',
        });
        setScreen('victory');
      }
    });
  };

  const handlePlayerMove = (slot: MoveSlot) => {
    if (battleBusy || screen !== 'playing') return;
    setBattleBusy(true);
    setCameraPreset('duel');

    const moves = getCreatureMoves(playerRt.creature);
    const selectedMove = moves.find((m) => m.slot === slot) || moves[0];

    playSynthSfx(
      audioCtxRef,
      mutedRef.current,
      selectedMove.spec.kind === 'heal'
        ? 'heal'
        : selectedMove.spec.kind === 'shield'
          ? 'shield'
          : 'attack',
    );

    spawnProjectileVfx('player', selectedMove.spec.vfxColor, () => {
      const nextPlayer = { ...playerRt };
      const nextEnemy = { ...enemyRt };
      const res = resolveBattleMove(nextPlayer, nextEnemy, slot);

      simRef.current.enemyFlash = 1.0;
      simRef.current.trauma = Math.min(
        1,
        simRef.current.trauma + (slot === 'ultimate' ? 0.85 : slot === 'basic' ? 0.35 : 0.58),
      );

      setPlayerRt(nextPlayer);
      setEnemyRt(nextEnemy);
      setBattleBanner(res.logText);

      window.setTimeout(() => {
        runEnemyCounterTurn(nextPlayer, nextEnemy);
      }, 520);
    });
  };

  const handleThrowCaptureCube = () => {
    if (battleBusy || screen !== 'playing' || !simRef.current.scene) return;
    setBattleBusy(true);
    setCameraPreset('duel');

    const chance = calculateCaptureChance(
      enemyRt.hp,
      enemyRt.maxHp,
      enemyRt.creature.rarity === 'Mythic',
    );
    const success = Math.random() <= chance;
    const cube = createCaptureCube(simRef.current.vfxDisposables);
    cube.position.set(-2.3, 1.3, 0.5);
    simRef.current.scene.add(cube);

    playSynthSfx(audioCtxRef, mutedRef.current, 'capture');
    setBattleBanner(
      `Threw DNA Capture Cube at ${enemyRt.creature.name} (${Math.round(chance * 100)}% catch odds)...`,
    );

    simRef.current.captureAnim = {
      mesh: cube,
      phase: 'throw',
      t: 0,
      start: new THREE.Vector3(-1.85, 1.3, 0.45),
      end: new THREE.Vector3(2.25, 0.36, -0.45),
      success,
      onComplete: () => {
        if (success) {
          playSynthSfx(audioCtxRef, mutedRef.current, 'splice');
          const captured = enemyRt.creature;
          const alreadyOwned = save.unlockedIds.includes(captured.baseId);
          const nextUnlocked = alreadyOwned
            ? save.unlockedIds
            : [...save.unlockedIds, captured.baseId].sort((a, b) => a - b);

          updateSaveAndPersist((s) => ({
            ...s,
            unlockedIds: nextUnlocked,
            captures: nextUnlocked.length,
            wins: s.wins + 1,
          }));

          setOutcomeInfo({
            title: `Captured ${captured.dexNumber} ${captured.name}!`,
            subtitle: alreadyOwned
              ? `Duplicate DNA crystallized! SpliceDex: ${nextUnlocked.length} / 30 species unlocked.`
              : `New species added to your 30-Character SpliceDex (${nextUnlocked.length} / 30)!`,
            capturedCreature: captured,
          });
          setScreen('victory');
          onSessionComplete?.({ captures: nextUnlocked.length, wins: save.wins + 1 });
          setBattleBusy(false);
        } else {
          setBattleBanner(`${enemyRt.creature.name} broke free from the Capture Cube!`);
          runEnemyCounterTurn({ ...playerRt }, { ...enemyRt });
        }
      },
    };
  };

  const handleSelectActiveCreature = (creature: SpliceCreature) => {
    playSynthSfx(audioCtxRef, mutedRef.current, 'ui');
    updateSaveAndPersist((s) => ({ ...s, activeUid: creature.uid }));
    setPlayerRt(createCombatantRuntime(creature));
    setCameraPreset('showcase');
    setBattleBanner(`Deployed ${creature.name} (${creature.superpower.name}) onto the 3D Pedestal!`);
  };

  const handleCreateHybrid = () => {
    const parentA = BASE_CREATURES.find((c) => c.baseId === spliceSlotA) || BASE_CREATURES[0];
    const parentB = BASE_CREATURES.find((c) => c.baseId === spliceSlotB) || BASE_CREATURES[10];
    const hybrid = spliceCreatures(parentA, parentB, customHybridName);

    playSynthSfx(audioCtxRef, mutedRef.current, 'splice');
    simRef.current.trauma = 0.55;

    updateSaveAndPersist((s) => ({
      ...s,
      hybrids: [hybrid, ...s.hybrids].slice(0, 20),
      activeUid: hybrid.uid,
    }));

    setCustomHybridName('');
    setAiPlan(null);
    setAiError(null);
    setPlayerRt(createCombatantRuntime(hybrid));
    setDrawer('none');
    setCameraPreset('showcase');
    setBattleBanner(
      `DNA SPLICED! ${hybrid.name} (${hybrid.element} + ${hybrid.secondaryElement}) created with 4 Powers!`,
    );
  };

  const requestAiArchitect = async (mode: 'splice' | 'tactic') => {
    if (mode === 'splice' && aiLoading) return;
    if (mode === 'tactic' && aiTipLoading) return;

    setAiError(null);
    if (mode === 'splice') setAiLoading(true);
    else setAiTipLoading(true);

    try {
      const unlockedRoster = BASE_CREATURES.filter((c) => save.unlockedIds.includes(c.baseId)).map(
        (c) => ({
          baseId: c.baseId,
          name: c.name,
          element: c.element,
          superpowerName: c.superpower.name,
          superpowerDesc: c.superpower.description,
        }),
      );

      const res = await fetch('/api/ai/splice-architect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          mode,
          prompt:
            mode === 'splice'
              ? aiPrompt.trim() || `Fuse my unlocked DNA strands to defeat ${enemyRt.creature.name} (${enemyRt.creature.element}).`
              : `Give the best next move tactic for ${playerRt.creature.name} vs ${enemyRt.creature.name}.`,
          unlockedCreatures: unlockedRoster,
          activePlayer: {
            name: playerRt.creature.name,
            element: playerRt.creature.element,
            hp: playerRt.hp,
            maxHp: playerRt.maxHp,
            energy: playerRt.energy,
          },
          activeEnemy: {
            name: enemyRt.creature.name,
            element: enemyRt.creature.element,
            hp: enemyRt.hp,
            maxHp: enemyRt.maxHp,
            superpowerName: enemyRt.creature.superpower.name,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `AI request failed (${res.status}).`);
      }

      const plan = data.plan as SpliceArchitectPlan;
      if (mode === 'splice') {
        playSynthSfx(audioCtxRef, mutedRef.current, 'ui');
        setSpliceSlotA(plan.parentAId);
        setSpliceSlotB(plan.parentBId);
        setCustomHybridName(plan.hybridName);
        setAiPlan(plan);
      } else {
        playSynthSfx(audioCtxRef, mutedRef.current, 'ui');
        setBattleBanner(`AI Coach: ${plan.recommendedMoveHint}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI DNA Architect.';
      if (mode === 'splice') {
        setAiError(msg);
      } else {
        setBattleBanner(`AI Coach unavailable: ${msg}`);
      }
    } finally {
      if (mode === 'splice') setAiLoading(false);
      else setAiTipLoading(false);
    }
  };

  const capturePct = Math.round(
    calculateCaptureChance(enemyRt.hp, enemyRt.maxHp, enemyRt.creature.rarity === 'Mythic') * 100,
  );
  const playerMoves = getCreatureMoves(playerRt.creature);

  const previewParentA =
    BASE_CREATURES.find((c) => c.baseId === spliceSlotA) || BASE_CREATURES[0];
  const previewParentB =
    BASE_CREATURES.find((c) => c.baseId === spliceSlotB) || BASE_CREATURES[10];

  return (
    <div
      role={embedded ? 'region' : 'dialog'}
      aria-modal={embedded ? undefined : 'true'}
      aria-label={`${gameTitle} 3D Arena`}
      className={
        embedded
          ? 'relative flex h-full w-full flex-col overflow-hidden bg-[#060913] text-white select-none'
          : 'fixed inset-0 z-50 flex flex-col bg-[#060913] text-white select-none'
      }
    >
      {/* Persistent Three.js Canvas Mount */}
      <div
        ref={canvasMountRef}
        data-testid="splice-3d-canvas"
        onPointerDown={(e) => {
          simRef.current.dragging = true;
          simRef.current.lastPointerX = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!simRef.current.dragging) return;
          const dx = e.clientX - simRef.current.lastPointerX;
          simRef.current.lastPointerX = e.clientX;
          simRef.current.targetOrbitAngle -= dx * 0.008;
        }}
        onPointerUp={() => {
          simRef.current.dragging = false;
        }}
        onPointerLeave={() => {
          simRef.current.dragging = false;
        }}
        onWheel={(e) => {
          simRef.current.targetZoom = Math.max(
            0.65,
            Math.min(1.45, simRef.current.targetZoom + e.deltaY * 0.001),
          );
        }}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* TITLE SCREEN OVERLAY */}
      {screen === 'title' && (
        <div className="relative z-20 flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
          <img
            src="/src/assets/images/splicedex_hero_cover_1797490713540.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/70 to-[#050814]/45" />

          <div className="relative z-10 flex max-w-2xl flex-col items-center text-center">
            {/* Custom SVG Emblem */}
            <svg
              width="68"
              height="68"
              viewBox="0 0 64 64"
              aria-hidden="true"
              className="mb-3 drop-shadow-lg"
            >
              <circle cx="32" cy="32" r="29" fill="#0f172a" stroke="#2dd4bf" strokeWidth="3" />
              <path
                d="M20 18 C36 22, 28 42, 44 46 M44 18 C28 22, 36 42, 20 46"
                stroke="#facc15"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="32" cy="32" r="6" fill="#38bdf8" />
            </svg>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
              SPLICEDEX 3D
            </h1>
            <p className="mt-2 max-w-lg text-sm font-medium text-sky-100/90 sm:text-base">
              Collect 30 Superpower Creatures, Fuse Dual-Element 3D Hybrids in the DNA Lab, and Battle Across the Sky Sanctuary.
            </p>

            <div className="mt-6 grid w-full max-w-xl grid-cols-3 gap-3 text-left">
              <div className="rounded-xl border border-white/15 bg-[#0b1020]/90 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                  30 Characters
                </p>
                <p className="mt-1 text-xs text-slate-200">
                  6 Elemental classes, each with unique 3D anatomy &amp; signature superpowers.
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#0b1020]/90 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  DNA Splicer
                </p>
                <p className="mt-1 text-xs text-slate-200">
                  Splice any 2 unlocked creatures to fuse wings, crests &amp; dual Overdrives.
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#0b1020]/90 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                  Capture Cubes
                </p>
                <p className="mt-1 text-xs text-slate-200">
                  Weaken wild chimeras in 3D combat and capture all 30 into your roster.
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={handleStartArena}
                className="inline-flex h-12 items-center gap-2.5 rounded-full bg-teal-400 px-8 text-sm font-extrabold text-slate-950 shadow-xl transition-transform hover:scale-105 hover:bg-teal-300"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Enter 3D Chimera Arena</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-[#0b1020]/90 px-6 text-xs font-bold text-white hover:bg-white/15"
              >
                <span>Back to MTP Store</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERIMETER HUD & BOTTOM CONTROL DOCK (No backdrop-blur over WebGL) */}
      {screen !== 'title' && (
        <>
          {/* TOP BAR HUD */}
          <div className="pointer-events-none relative z-10 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
            {/* Active Player Creature Card */}
            <div className="pointer-events-auto w-[46%] max-w-[270px] rounded-xl border border-white/15 bg-[#0b0e17]/90 p-2.5 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-display text-xs font-bold text-white sm:text-sm">
                  {playerRt.creature.name}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                  style={{ backgroundColor: ELEMENT_COLORS[playerRt.creature.element].glow }}
                >
                  {playerRt.creature.element}
                  {playerRt.creature.secondaryElement ? `+${playerRt.creature.secondaryElement}` : ''}
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>HP {playerRt.hp}/{playerRt.maxHp}</span>
                  {playerRt.shield > 0 && (
                    <span className="font-bold text-sky-300">+{playerRt.shield} Shield</span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.max(0, (playerRt.hp / playerRt.maxHp) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-amber-200">
                  <span>DNA Energy {playerRt.energy}/100</span>
                  <span>Dex {save.unlockedIds.length}/30</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${Math.min(100, playerRt.energy)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Center Compact Utility Buttons */}
            <div className="pointer-events-auto order-3 flex w-full items-center justify-center gap-1.5 sm:order-2 sm:w-auto">
              <button
                type="button"
                data-testid="open-dex-btn"
                onClick={() => setDrawer((d) => (d === 'dex' ? 'none' : 'dex'))}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                  drawer === 'dex'
                    ? 'border-teal-300 bg-teal-400 text-slate-950'
                    : 'border-white/20 bg-[#0b0e17]/90 text-white hover:bg-[#161c2e]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>30-Dex ({save.unlockedIds.length}/30)</span>
              </button>

              <button
                type="button"
                data-testid="open-lab-btn"
                onClick={() => setDrawer((d) => (d === 'lab' ? 'none' : 'lab'))}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                  drawer === 'lab'
                    ? 'border-amber-300 bg-amber-400 text-slate-950'
                    : 'border-white/20 bg-[#0b0e17]/90 text-white hover:bg-[#161c2e]'
                }`}
              >
                <Dna className="h-3.5 w-3.5" />
                <span>Splice DNA</span>
              </button>

              <button
                type="button"
                data-testid="ai-tactic-btn"
                disabled={aiTipLoading || screen !== 'playing'}
                onClick={() => requestAiArchitect('tactic')}
                aria-label="Get AI battle tip"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-400/40 bg-[#0c1d33]/95 px-2.5 text-xs font-bold text-sky-200 transition-colors hover:bg-[#153154] disabled:opacity-50"
              >
                {aiTipLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>AI Tip</span>
              </button>

              <button
                type="button"
                onClick={() => setCameraPreset((p) => (p === 'duel' ? 'showcase' : 'duel'))}
                aria-label="Toggle camera framing"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/20 bg-[#0b0e17]/90 px-2.5 text-xs font-semibold text-slate-200 hover:bg-[#161c2e]"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{cameraPreset === 'duel' ? 'Duel Cam' : '3D Pedestal'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-[#0b0e17]/90 text-slate-200 hover:bg-[#161c2e]"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setScreen((s) => (s === 'paused' ? 'playing' : 'paused'))}
                aria-label="Pause game"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-[#0b0e17]/90 text-slate-200 hover:bg-[#161c2e]"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Exit 3D Arena"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-950/90 text-rose-200 hover:bg-rose-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Wild Challenger Card */}
            <div className="pointer-events-auto order-2 w-[46%] max-w-[270px] rounded-xl border border-white/15 bg-[#0b0e17]/90 p-2.5 shadow-lg sm:order-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-display text-xs font-bold text-white sm:text-sm">
                  {enemyRt.creature.dexNumber} {enemyRt.creature.name}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                  style={{ backgroundColor: ELEMENT_COLORS[enemyRt.creature.element].glow }}
                >
                  {enemyRt.creature.element}
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>Wild HP {enemyRt.hp}/{enemyRt.maxHp}</span>
                  <span className="font-bold text-teal-300">Catch {capturePct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${Math.max(0, (enemyRt.hp / enemyRt.maxHp) * 100)}%` }}
                  />
                </div>
                <p className="truncate text-[10px] text-slate-400">
                  Power: {enemyRt.creature.superpower.name}
                  {enemyRt.stunned ? ' · STUNNED' : ''}
                </p>
              </div>
            </div>
          </div>

          {/* BOTTOM COMBAT & CAPTURE DOCK (Compact <= 15% height) */}
          <div className="pointer-events-none mt-auto relative z-10 flex flex-col items-center gap-1.5 px-3 pb-3 sm:px-6 sm:pb-4">
            <div className="rounded-lg border border-white/15 bg-[#0b0e17]/90 px-3 py-1 text-center text-[11px] font-medium text-sky-100 shadow-md max-w-2xl truncate">
              {battleBanner}
            </div>

            <div className="pointer-events-auto grid w-full max-w-4xl grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2">
              {playerMoves.map((move) => {
                const locked = playerRt.energy < move.spec.energyCost;
                const isUlt = move.slot === 'ultimate';
                return (
                  <button
                    key={move.slot}
                    type="button"
                    disabled={battleBusy || locked || screen !== 'playing'}
                    onClick={() => handlePlayerMove(move.slot)}
                    title={move.spec.description}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors disabled:opacity-45 sm:min-w-[155px] ${
                      isUlt
                        ? 'border-amber-300/70 bg-amber-500/90 text-slate-950 hover:bg-amber-400'
                        : move.slot === 'basic'
                          ? 'border-white/20 bg-[#141a2b]/95 text-white hover:bg-[#1e2740]'
                          : 'border-sky-400/50 bg-[#102136]/95 text-sky-100 hover:bg-[#163150]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {move.spec.kind === 'shield' ? (
                        <Shield className="h-3.5 w-3.5 shrink-0" />
                      ) : move.spec.kind === 'heal' ? (
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      ) : move.slot === 'basic' ? (
                        <Swords className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Zap className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate">{move.label}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] opacity-85">
                      {move.spec.energyCost === 0 ? '+30E' : `-${move.spec.energyCost}E`}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="throw-capture-cube"
                disabled={battleBusy || screen !== 'playing'}
                onClick={handleThrowCaptureCube}
                className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-rose-300/60 bg-rose-600/95 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-rose-500 disabled:opacity-45 sm:col-span-1"
              >
                <span>Capture Cube ({capturePct}%)</span>
              </button>

              <button
                type="button"
                disabled={battleBusy || screen !== 'playing'}
                onClick={() => startNewWildEncounter()}
                className="col-span-2 flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-[#0b0e17]/95 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1a2236] sm:col-span-1"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Next Wild</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* 30-CHARACTER SPLICEDEX & DNA FUSION LAB DRAWER */}
      {drawer !== 'none' && screen === 'playing' && (
        <div
          data-testid="splice-drawer"
          className="absolute inset-x-3 top-28 bottom-24 z-30 mx-auto flex max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#090d18]/95 shadow-2xl sm:inset-x-6 sm:top-28"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 px-4 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawer('dex')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  drawer === 'dex' ? 'bg-teal-400 text-slate-950' : 'bg-white/10 text-white'
                }`}
              >
                30-Character SpliceDex ({save.unlockedIds.length}/30)
              </button>
              <button
                type="button"
                onClick={() => setDrawer('lab')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  drawer === 'lab' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-white'
                }`}
              >
                DNA Fusion Lab ({save.hybrids.length} Hybrids)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDrawer('none')}
              className="rounded-lg border border-white/20 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Close
            </button>
          </div>

          {drawer === 'dex' ? (
            <div className="flex flex-1 flex-col overflow-hidden p-4">
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(['All', 'Hybrids', 'Pyro', 'Cryo', 'Volt', 'Terra', 'Void', 'Aero'] as const).map(
                  (f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setDexFilter(f)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        dexFilter === f
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {f === 'Hybrids' ? `Hybrids (${save.hybrids.length})` : f}
                    </button>
                  ),
                )}
              </div>

              <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredDex.map((c) => {
                  const unlocked = c.isSpliced || save.unlockedIds.includes(c.baseId);
                  const isActive = c.uid === playerRt.creature.uid;
                  return (
                    <div
                      key={c.uid}
                      className={`flex flex-col justify-between rounded-xl border p-3 ${
                        isActive
                          ? 'border-teal-400 bg-teal-950/50'
                          : unlocked
                            ? 'border-white/15 bg-[#101627]'
                            : 'border-white/10 bg-[#0b0f1b]/80 opacity-85'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-400">
                            {c.dexNumber} · {c.rarity}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                            style={{ backgroundColor: ELEMENT_COLORS[c.element].glow }}
                          >
                            {c.element}
                            {c.secondaryElement ? `/${c.secondaryElement}` : ''}
                          </span>
                        </div>
                        <p className="mt-1 font-display text-sm font-bold text-white">{c.name}</p>
                        <p className="text-[11px] text-slate-400">{c.title}</p>
                        <div className="mt-2 rounded-lg bg-black/35 p-2">
                          <p className="text-[11px] font-bold text-amber-300">
                            {c.superpower.name} ({c.superpower.kind.toUpperCase()})
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-300">
                            {c.superpower.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-slate-400">
                          HP {c.stats.maxHp} · ATK {c.stats.atk} · SPD {c.stats.spd}
                        </span>
                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => handleSelectActiveCreature(c)}
                            className="rounded-lg bg-teal-400 px-2.5 py-1 font-bold text-slate-950 hover:bg-teal-300"
                          >
                            {isActive ? 'Deployed' : 'Deploy 3D'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startNewWildEncounter(c)}
                            className="rounded-lg border border-rose-400/50 bg-rose-600/80 px-2.5 py-1 font-bold text-white hover:bg-rose-500"
                          >
                            Battle &amp; Catch
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
              {/* Parent A Selection */}
              <div className="space-y-2 lg:col-span-4">
                <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                  DNA Strand A · Body &amp; Power 1
                </p>
                <div className="max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
                  {BASE_CREATURES.filter((c) => save.unlockedIds.includes(c.baseId)).map((c) => (
                    <button
                      key={`a-${c.baseId}`}
                      type="button"
                      onClick={() => setSpliceSlotA(c.baseId)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                        spliceSlotA === c.baseId
                          ? 'border-teal-400 bg-teal-950/60 text-white'
                          : 'border-white/10 bg-[#101627] text-slate-300 hover:bg-[#161f38]'
                      }`}
                    >
                      <span className="font-bold">{c.dexNumber} {c.name}</span>
                      <span className="text-[10px] text-teal-300">{c.element} · {c.superpower.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Parent B Selection */}
              <div className="space-y-2 lg:col-span-4">
                <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  DNA Strand B · Wings, Crest &amp; Power 2
                </p>
                <div className="max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
                  {BASE_CREATURES.filter((c) => save.unlockedIds.includes(c.baseId)).map((c) => (
                    <button
                      key={`b-${c.baseId}`}
                      type="button"
                      onClick={() => setSpliceSlotB(c.baseId)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                        spliceSlotB === c.baseId
                          ? 'border-rose-400 bg-rose-950/60 text-white'
                          : 'border-white/10 bg-[#101627] text-slate-300 hover:bg-[#161f38]'
                      }`}
                    >
                      <span className="font-bold">{c.dexNumber} {c.name}</span>
                      <span className="text-[10px] text-rose-300">{c.element} · {c.superpower.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Fusion Blueprint Preview + AI DNA Architect */}
              <div className="flex flex-col justify-between rounded-xl border border-amber-300/35 bg-[#12182b] p-4 lg:col-span-4">
                <div className="space-y-3">
                  {/* AI DNA Architect Prompt Bar */}
                  <div className="rounded-lg border border-sky-400/30 bg-[#0b1326] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>AI DNA Architect</span>
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Counter {enemyRt.creature.name}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="e.g. Fast ice-fire counter or winged healer"
                        aria-label="AI fusion prompt"
                        disabled={aiLoading}
                        className="h-8 flex-1 rounded-md border border-white/15 bg-black/50 px-2.5 text-[11px] text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        data-testid="ai-splice-btn"
                        disabled={aiLoading}
                        onClick={() => requestAiArchitect('splice')}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-sky-400 px-2.5 text-[11px] font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-55"
                      >
                        {aiLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>Suggest</span>
                      </button>
                    </div>
                    {aiError && (
                      <p role="alert" className="text-[11px] text-rose-300">
                        {aiError}
                      </p>
                    )}
                    {aiPlan && (
                      <div className="space-y-1 border-t border-white/10 pt-1.5 text-[11px]">
                        <p className="text-sky-200">{aiPlan.lore}</p>
                        <p className="font-semibold text-amber-200">
                          Strategy: {aiPlan.battlePlan}
                        </p>
                      </div>
                    )}
                  </div>

                  <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Hybrid Chimera Blueprint
                  </p>
                  <p className="font-display text-xl font-extrabold text-white">
                    {customHybridName.trim() || buildHybridName(previewParentA.name, previewParentB.name)}
                  </p>
                  <p className="text-xs text-sky-200">
                    {previewParentA.element} Body + {previewParentB.element} Crest/Wings ({previewParentB.anatomy.wingStyle !== 'none' ? previewParentB.anatomy.wingStyle : 'Enhanced'} &amp; {previewParentB.anatomy.tailStyle} tail)
                  </p>

                  <div className="space-y-1.5 rounded-lg bg-black/40 p-2.5 text-xs">
                    <p className="text-teal-300">1. {previewParentA.superpower.name}</p>
                    <p className="text-rose-300">2. {previewParentB.superpower.name}</p>
                    <p className="font-bold text-amber-300">
                      3. {previewParentA.name.slice(0, 4)}-{previewParentB.name.slice(0, 4)} Overdrive
                    </p>
                  </div>

                  <input
                    type="text"
                    value={customHybridName}
                    onChange={(e) => setCustomHybridName(e.target.value)}
                    maxLength={22}
                    placeholder="Optional custom hybrid name..."
                    className="h-9 w-full rounded-lg border border-white/20 bg-black/40 px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  data-testid="splice-confirm-btn"
                  onClick={handleCreateHybrid}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
                >
                  <Dna className="h-4 w-4" />
                  <span>Splice Hybrid &amp; Deploy 3D</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-[#0b0e17] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Arena Paused</h2>
            <p className="mt-1 text-xs text-slate-400">
              Drag to orbit 360° camera · Capture wild species · Splice hybrids in DNA Lab
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => setScreen('playing')}
                className="h-10 w-full rounded-xl bg-teal-400 text-xs font-extrabold text-slate-950 hover:bg-teal-300"
              >
                Resume 3D Arena
              </button>
              <button
                type="button"
                onClick={() => {
                  startNewWildEncounter();
                }}
                className="h-10 w-full rounded-xl border border-white/20 bg-white/10 text-xs font-bold text-white hover:bg-white/15"
              >
                New Wild Encounter
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-10 w-full rounded-xl border border-rose-500/40 bg-rose-950/80 text-xs font-bold text-rose-200 hover:bg-rose-900"
              >
                Exit to MTP Store
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATTLE OUTCOME / CAPTURE CELEBRATION MODAL */}
      {screen === 'victory' && outcomeInfo && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-teal-400/40 bg-[#0b1020] p-6 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
              SpliceDex Progress: {save.unlockedIds.length} / 30 Characters
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold text-white">
              {outcomeInfo.title}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {outcomeInfo.subtitle}
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => startNewWildEncounter()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-400 px-5 text-xs font-extrabold text-slate-950 hover:bg-teal-300"
              >
                <Swords className="h-3.5 w-3.5" />
                <span>Next Wild Challenger</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  startNewWildEncounter();
                  setDrawer('lab');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Dna className="h-3.5 w-3.5" />
                <span>Splice in DNA Lab</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

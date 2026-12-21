import * as THREE from 'three';
import {
  ELEMENT_COLORS,
  type CreatureAnatomy,
  type SpliceCreature,
} from './spliceGameEngine';

export interface CreatureRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftWing: THREE.Group | null;
  rightWing: THREE.Group | null;
  tailPivot: THREE.Group;
  haloPivot: THREE.Group | null;
  shieldMesh: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  baseY: number;
}

export interface SanctuaryWorldHandles {
  islandGroup: THREE.Group;
  pylons: THREE.Mesh[];
  pedestalRing: THREE.Mesh;
  dnaHelixGroup: THREE.Group;
  cloudRing: THREE.Group;
  dispose: () => void;
}

function makeGrassGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b7346';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 4200; i += 1) {
      const x = (i * 73) % 512;
      const y = (i * 137) % 512;
      const shade = i % 3 === 0 ? '#4d8a55' : i % 3 === 1 ? '#2f5e39' : '#5b9c5f';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, 3, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRuneArenaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d3544';
    ctx.fillRect(0, 0, 512, 512);

    const cx = 256;
    const cy = 256;
    const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 248);
    grad.addColorStop(0, '#3a4659');
    grad.addColorStop(0.65, '#2b3445');
    grad.addColorStop(1, '#1e2431');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 252, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.stroke();

    // Radial rune spokes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 165, cy + Math.sin(a) * 165);
      ctx.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(8, 12, 20, 0.55)');
    grad.addColorStop(0.65, 'rgba(8, 12, 20, 0.22)');
    grad.addColorStop(1, 'rgba(8, 12, 20, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSanctuaryWorld(scene: THREE.Scene): SanctuaryWorldHandles {
  const islandGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const grassTex = makeGrassGroundTexture();
  const runeTex = makeRuneArenaTexture();
  disposables.push(grassTex, runeTex);

  // Expansive meadow terrace + natural slope skirt so horizon feels grounded, not a box
  const meadowGeo = new THREE.CylinderGeometry(36, 44, 2.2, 48);
  const meadowMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const meadow = new THREE.Mesh(meadowGeo, meadowMat);
  meadow.position.y = -1.12;
  meadow.receiveShadow = true;
  islandGroup.add(meadow);
  disposables.push(meadowGeo, meadowMat);

  // Outer stone rim bevel around battle ring
  const rimGeo = new THREE.CylinderGeometry(9.2, 9.8, 0.45, 48);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.82,
    metalness: 0.08,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = -0.18;
  rim.receiveShadow = true;
  islandGroup.add(rim);
  disposables.push(rimGeo, rimMat);

  // Inner carved rune combat stage
  const arenaGeo = new THREE.CylinderGeometry(8.6, 8.6, 0.16, 48);
  const arenaMat = new THREE.MeshStandardMaterial({
    map: runeTex,
    roughness: 0.65,
    metalness: 0.15,
  });
  const arenaDisc = new THREE.Mesh(arenaGeo, arenaMat);
  arenaDisc.position.y = 0.02;
  arenaDisc.receiveShadow = true;
  islandGroup.add(arenaDisc);
  disposables.push(arenaGeo, arenaMat);

  // Glowing center DNA Splice ring
  const pedRingGeo = new THREE.TorusGeometry(1.55, 0.07, 12, 48);
  const pedRingMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.5,
  });
  const pedestalRing = new THREE.Mesh(pedRingGeo, pedRingMat);
  pedestalRing.rotation.x = Math.PI / 2;
  pedestalRing.position.y = 0.12;
  islandGroup.add(pedestalRing);
  disposables.push(pedRingGeo, pedRingMat);

  // 6 Elemental Crystal Pylons framing the arena
  const pylons: THREE.Mesh[] = [];
  const pylonColors = [0xff5a2f, 0x38bdf8, 0xfacc15, 0x22c55e, 0xa855f7, 0x2dd4bf];
  const baseGeo = new THREE.CylinderGeometry(0.55, 0.72, 0.9, 6);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.1 });
  const crystalGeo = new THREE.OctahedronGeometry(0.45, 0);
  disposables.push(baseGeo, baseMat, crystalGeo);

  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const radius = 9.55;
    const px = Math.cos(angle) * radius;
    const pz = Math.sin(angle) * radius;

    const plinth = new THREE.Mesh(baseGeo, baseMat);
    plinth.position.set(px, 0.45, pz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    islandGroup.add(plinth);

    const cMat = new THREE.MeshStandardMaterial({
      color: pylonColors[i],
      emissive: pylonColors[i],
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.25,
    });
    const crystal = new THREE.Mesh(crystalGeo, cMat);
    crystal.scale.set(0.85, 1.85, 0.85);
    crystal.position.set(px, 1.85, pz);
    crystal.castShadow = true;
    islandGroup.add(crystal);
    pylons.push(crystal);
    disposables.push(cMat);
  }

  // Stylized instanced perimeter trees & boulders (with +-15% scale variation)
  const treeCount = 18;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.9, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
  const crownGeo = new THREE.DodecahedronGeometry(1.15, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.78 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < treeCount; i += 1) {
    const angle = (i / treeCount) * Math.PI * 2 + (i % 2) * 0.12;
    const dist = 15 + (i % 3) * 4.8;
    const sc = 0.88 + ((i * 37) % 30) / 100;
    dummy.position.set(Math.cos(angle) * dist, 0.9 * sc, Math.sin(angle) * dist);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.cos(angle) * dist, 2.25 * sc, Math.sin(angle) * dist);
    dummy.scale.set(sc * 1.05, sc * 1.2, sc * 1.05);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  islandGroup.add(trunks, crowns);
  disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

  // Instanced scenic rocks & distant mountain monoliths
  const rockCount = 16;
  const rockGeo = new THREE.DodecahedronGeometry(1.3, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.05 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.receiveShadow = true;
  for (let i = 0; i < rockCount; i += 1) {
    const angle = (i / rockCount) * Math.PI * 2 + 0.25;
    const dist = 13.5 + (i % 4) * 5.2;
    const sx = 0.75 + ((i * 29) % 45) / 100;
    const sy = 0.55 + ((i * 19) % 75) / 100;
    dummy.position.set(Math.cos(angle) * dist, 0.35 * sy, Math.sin(angle) * dist);
    dummy.rotation.set(0.2 * i, angle, 0.1 * i);
    dummy.scale.set(sx, sy, sx * 0.9);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  islandGroup.add(rocks);
  disposables.push(rockGeo, rockMat);

  // Floating DNA Helix Hologram behind the combat ring
  const dnaHelixGroup = new THREE.Group();
  dnaHelixGroup.position.set(0, 3.2, -9.8);
  const nodeGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const nodeMatA = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const nodeMatB = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const rungGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6);
  const rungMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.5,
    roughness: 0.3,
  });
  disposables.push(nodeGeo, nodeMatA, nodeMatB, rungGeo, rungMat);

  for (let i = 0; i < 10; i += 1) {
    const t = i / 9;
    const y = (t - 0.5) * 3.4;
    const theta = t * Math.PI * 2.4;
    const r = 0.75;
    const sA = new THREE.Mesh(nodeGeo, nodeMatA);
    sA.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    const sB = new THREE.Mesh(nodeGeo, nodeMatB);
    sB.position.set(-Math.cos(theta) * r, y, -Math.sin(theta) * r);
    const rung = new THREE.Mesh(rungGeo, rungMat);
    rung.position.set(0, y, 0);
    rung.rotation.z = Math.PI / 2;
    rung.rotation.y = -theta;
    dnaHelixGroup.add(sA, sB, rung);
  }
  islandGroup.add(dnaHelixGroup);

  // Soft stylized distant cloud puffs below horizon rim
  const cloudRing = new THREE.Group();
  const cloudGeo = new THREE.SphereGeometry(2.6, 12, 10);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.95,
    metalness: 0,
  });
  disposables.push(cloudGeo, cloudMat);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const puff = new THREE.Mesh(cloudGeo, cloudMat);
    puff.position.set(Math.cos(a) * 34, -2.5 + (i % 3) * 1.1, Math.sin(a) * 34);
    puff.scale.set(1.7, 0.55, 1.3);
    cloudRing.add(puff);
  }
  islandGroup.add(cloudRing);

  scene.add(islandGroup);

  return {
    islandGroup,
    pylons,
    pedestalRing,
    dnaHelixGroup,
    cloudRing,
    dispose: () => {
      scene.remove(islandGroup);
      disposables.forEach((d) => d.dispose());
    },
  };
}

function addSymmetricalEyes(
  headPivot: THREE.Group,
  eyeColor: string,
  zOffset: number,
  xSpread: number,
  yOffset: number,
  materials: THREE.MeshStandardMaterial[],
  geometries: THREE.BufferGeometry[],
) {
  const eyeGeo = new THREE.SphereGeometry(0.095, 12, 10);
  const pupilGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: eyeColor,
    emissive: eyeColor,
    emissiveIntensity: 0.78,
    roughness: 0.15,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.2,
  });
  geometries.push(eyeGeo, pupilGeo);
  materials.push(eyeMat, pupilMat);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * xSpread, yOffset, zOffset);
    eye.scale.set(1.0, 1.15, 0.75);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * xSpread, yOffset, zOffset + 0.045);
    headPivot.add(eye, pupil);
  });
}

function buildCrest(
  headPivot: THREE.Group,
  anatomy: CreatureAnatomy,
  accentMat: THREE.MeshStandardMaterial,
  secMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group | null {
  let haloPivot: THREE.Group | null = null;
  if (anatomy.crestStyle === 'horns') {
    const hornGeo = new THREE.ConeGeometry(0.1, 0.56, 8);
    geometries.push(hornGeo);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, accentMat);
      horn.position.set(side * 0.22, 0.42, -0.05);
      horn.rotation.z = -side * 0.42;
      horn.rotation.x = -0.25;
      horn.castShadow = true;
      headPivot.add(horn);
    });
  } else if (anatomy.crestStyle === 'ears') {
    const earGeo = new THREE.ConeGeometry(0.13, 0.52, 6);
    geometries.push(earGeo);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, secMat);
      ear.position.set(side * 0.26, 0.42, -0.06);
      ear.rotation.z = -side * 0.36;
      ear.castShadow = true;
      headPivot.add(ear);
    });
  } else if (anatomy.crestStyle === 'crown') {
    const spikeGeo = new THREE.ConeGeometry(0.08, 0.42, 6);
    geometries.push(spikeGeo);
    [-0.18, 0, 0.18].forEach((ox, idx) => {
      const spike = new THREE.Mesh(spikeGeo, accentMat);
      spike.position.set(ox, idx === 1 ? 0.48 : 0.4, 0.02);
      spike.rotation.z = -ox * 1.1;
      spike.castShadow = true;
      headPivot.add(spike);
    });
  } else if (anatomy.crestStyle === 'halo') {
    haloPivot = new THREE.Group();
    haloPivot.position.set(0, 0.58, -0.1);
    const haloGeo = new THREE.TorusGeometry(0.36, 0.045, 10, 28);
    geometries.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, accentMat);
    halo.rotation.x = Math.PI / 2 - 0.32;
    haloPivot.add(halo);
    headPivot.add(haloPivot);
  } else if (anatomy.crestStyle === 'antennae') {
    const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.48, 6);
    const tipGeo = new THREE.SphereGeometry(0.09, 10, 8);
    geometries.push(stemGeo, tipGeo);
    [-1, 1].forEach((side) => {
      const stem = new THREE.Mesh(stemGeo, secMat);
      stem.position.set(side * 0.18, 0.42, 0.06);
      stem.rotation.z = -side * 0.35;
      const tip = new THREE.Mesh(tipGeo, accentMat);
      tip.position.set(side * 0.28, 0.65, 0.06);
      headPivot.add(stem, tip);
    });
  } else if (anatomy.crestStyle === 'visor') {
    const visorGeo = new THREE.BoxGeometry(0.62, 0.18, 0.26);
    geometries.push(visorGeo);
    const visor = new THREE.Mesh(visorGeo, accentMat);
    visor.position.set(0, 0.08, 0.32);
    headPivot.add(visor);
  }
  return haloPivot;
}

function buildWingMesh(
  style: CreatureAnatomy['wingStyle'],
  secMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  if (style === 'crystal' || style === 'cyber') {
    shape.moveTo(0, 0);
    shape.lineTo(0.85, 0.55);
    shape.lineTo(1.15, 0.1);
    shape.lineTo(0.65, -0.35);
    shape.closePath();
  } else {
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.65, 0.72, 1.15, 0.25);
    shape.lineTo(0.88, -0.22);
    shape.lineTo(0.42, -0.3);
    shape.closePath();
  }

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  geometries.push(extrudeGeo);

  const mainBlade = new THREE.Mesh(extrudeGeo, style === 'crystal' ? accentMat : secMat);
  mainBlade.castShadow = true;
  g.add(mainBlade);

  const subGeo = new THREE.ConeGeometry(0.08, 0.75, 5);
  geometries.push(subGeo);
  const rib = new THREE.Mesh(subGeo, accentMat);
  rib.rotation.z = -Math.PI / 2 + 0.35;
  rib.position.set(0.42, 0.16, 0.04);
  g.add(rib);

  return g;
}

function buildTail(
  tailPivot: THREE.Group,
  anatomy: CreatureAnatomy,
  primMat: THREE.MeshStandardMaterial,
  secMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
) {
  const stalkGeo = new THREE.CylinderGeometry(0.07, 0.13, 0.72, 8);
  geometries.push(stalkGeo);
  const stalk = new THREE.Mesh(stalkGeo, primMat);
  stalk.rotation.x = -Math.PI / 3;
  stalk.position.set(0, 0.18, -0.34);
  stalk.castShadow = true;
  tailPivot.add(stalk);

  if (anatomy.tailStyle === 'blade') {
    const tipGeo = new THREE.ConeGeometry(0.16, 0.5, 4);
    geometries.push(tipGeo);
    const tip = new THREE.Mesh(tipGeo, accentMat);
    tip.rotation.x = -Math.PI / 2.2;
    tip.position.set(0, 0.36, -0.74);
    tailPivot.add(tip);
  } else if (anatomy.tailStyle === 'plume') {
    const tipGeo = new THREE.DodecahedronGeometry(0.26, 0);
    geometries.push(tipGeo);
    const tip = new THREE.Mesh(tipGeo, accentMat);
    tip.scale.set(0.9, 1.3, 1.1);
    tip.position.set(0, 0.4, -0.72);
    tailPivot.add(tip);
  } else if (anatomy.tailStyle === 'orb') {
    const tipGeo = new THREE.SphereGeometry(0.22, 12, 10);
    geometries.push(tipGeo);
    const tip = new THREE.Mesh(tipGeo, accentMat);
    tip.position.set(0, 0.38, -0.74);
    tailPivot.add(tip);
  } else if (anatomy.tailStyle === 'twin') {
    const tipGeo = new THREE.ConeGeometry(0.11, 0.48, 6);
    geometries.push(tipGeo);
    [-1, 1].forEach((side) => {
      const tip = new THREE.Mesh(tipGeo, secMat);
      tip.rotation.x = -Math.PI / 2.2;
      tip.rotation.z = -side * 0.35;
      tip.position.set(side * 0.2, 0.36, -0.74);
      tailPivot.add(tip);
    });
  } else {
    const clubGeo = new THREE.CylinderGeometry(0.24, 0.14, 0.42, 7);
    geometries.push(clubGeo);
    const club = new THREE.Mesh(clubGeo, secMat);
    club.rotation.x = -Math.PI / 2.3;
    club.position.set(0, 0.35, -0.72);
    tailPivot.add(club);
  }
}

export function buildCreatureGroup(
  creature: SpliceCreature,
  disposalBucket: Array<{ dispose: () => void }>,
): CreatureRig {
  const { anatomy } = creature;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  const tailPivot = new THREE.Group();

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];

  // Contrasting PBR roughness across parts (never all uniform)
  const primMat = new THREE.MeshStandardMaterial({
    color: anatomy.primaryColor,
    roughness: anatomy.bodyShape === 'armored' || anatomy.bodyShape === 'colossus' ? 0.38 : 0.68,
    metalness: creature.archetype === 'mech' ? 0.45 : 0.08,
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: anatomy.secondaryColor,
    roughness: 0.44,
    metalness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: anatomy.accentColor,
    emissive: anatomy.accentColor,
    emissiveIntensity: 0.42,
    roughness: 0.2,
    metalness: 0.35,
  });
  materials.push(primMat, secMat, accentMat);

  // Soft grounded contact shadow disc (bottom-center pivot y = 0)
  const shadowTex = makeContactShadowTexture();
  disposalBucket.push(shadowTex);
  const shadowGeo = new THREE.PlaneGeometry(2.1 * anatomy.scale, 2.1 * anatomy.scale);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  shadowDisc.renderOrder = -1;
  root.add(shadowDisc);
  disposalBucket.push(shadowGeo, shadowMat);

  let baseY = 0;

  if (anatomy.bodyShape === 'serpentine') {
    baseY = 0.1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, -0.75),
      new THREE.Vector3(0.32, 0.32, -0.25),
      new THREE.Vector3(-0.24, 0.56, 0.18),
      new THREE.Vector3(0, 1.05, 0.35),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.28, 10, false);
    const collarGeo = new THREE.TorusGeometry(0.36, 0.09, 8, 18);
    geometries.push(tubeGeo, collarGeo);

    const coilMesh = new THREE.Mesh(tubeGeo, primMat);
    coilMesh.castShadow = true;
    const collar = new THREE.Mesh(collarGeo, secMat);
    collar.position.set(0, 1.02, 0.36);
    collar.rotation.x = Math.PI / 2 - 0.3;
    bodyPivot.add(coilMesh, collar);
    headPivot.position.set(0, 1.38, 0.45);
    tailPivot.position.set(0, 0.26, -0.72);
  } else if (anatomy.bodyShape === 'avian') {
    baseY = 0.15;
    const chestGeo = new THREE.SphereGeometry(0.46, 16, 12);
    const legGeo = new THREE.CylinderGeometry(0.07, 0.05, 0.58, 7);
    const beakGeo = new THREE.ConeGeometry(0.14, 0.36, 6);
    geometries.push(chestGeo, legGeo, beakGeo);

    const chest = new THREE.Mesh(chestGeo, primMat);
    chest.scale.set(0.95, 1.25, 1.15);
    chest.position.set(0, 0.96, 0);
    chest.castShadow = true;
    bodyPivot.add(chest);

    const crestChest = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
    geometries.push(crestChest.geometry);
    crestChest.position.set(0, 1.0, 0.42);
    bodyPivot.add(crestChest);

    [-0.22, 0.22].forEach((xPos) => {
      const leg = new THREE.Mesh(legGeo, secMat);
      leg.position.set(xPos, 0.32, 0.02);
      leg.castShadow = true;
      bodyPivot.add(leg);
    });

    headPivot.position.set(0, 1.56, 0.28);
    const beak = new THREE.Mesh(beakGeo, accentMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.02, 0.42);
    headPivot.add(beak);
    tailPivot.position.set(0, 0.72, -0.45);
  } else if (anatomy.bodyShape === 'colossus' || anatomy.bodyShape === 'armored') {
    const isColossus = anatomy.bodyShape === 'colossus';
    const torsoGeo = new THREE.DodecahedronGeometry(isColossus ? 0.68 : 0.56, 1);
    const pauldronGeo = new THREE.OctahedronGeometry(isColossus ? 0.34 : 0.27, 0);
    const limbGeo = new THREE.CylinderGeometry(0.15, 0.13, 0.62, 8);
    const coreGeo = new THREE.OctahedronGeometry(0.2, 0);
    geometries.push(torsoGeo, pauldronGeo, limbGeo, coreGeo);

    const torso = new THREE.Mesh(torsoGeo, primMat);
    torso.scale.set(1.18, 1.15, 0.92);
    torso.position.set(0, 1.05, 0);
    torso.castShadow = true;
    bodyPivot.add(torso);

    const core = new THREE.Mesh(coreGeo, accentMat);
    core.position.set(0, 1.08, 0.54);
    bodyPivot.add(core);

    [-1, 1].forEach((side) => {
      const pauldron = new THREE.Mesh(pauldronGeo, secMat);
      pauldron.position.set(side * (isColossus ? 0.76 : 0.62), 1.32, 0);
      pauldron.castShadow = true;
      const leg = new THREE.Mesh(limbGeo, primMat);
      leg.position.set(side * 0.32, 0.34, 0);
      leg.castShadow = true;
      const arm = new THREE.Mesh(limbGeo, secMat);
      arm.position.set(side * (isColossus ? 0.82 : 0.68), 0.86, 0.12);
      arm.rotation.z = -side * 0.18;
      arm.castShadow = true;
      bodyPivot.add(pauldron, leg, arm);
    });

    headPivot.position.set(0, isColossus ? 1.82 : 1.66, 0.12);
    tailPivot.position.set(0, 0.72, -0.48);
  } else {
    // Sleek quadruped / agile biped silhouette
    const torsoGeo = new THREE.CapsuleGeometry(0.36, 0.58, 8, 14);
    const maneGeo = new THREE.ConeGeometry(0.34, 0.55, 7);
    const legGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.56, 8);
    geometries.push(torsoGeo, maneGeo, legGeo);

    const torso = new THREE.Mesh(torsoGeo, primMat);
    torso.rotation.x = Math.PI / 2 - 0.15;
    torso.position.set(0, 0.76, 0);
    torso.castShadow = true;
    bodyPivot.add(torso);

    const chestMane = new THREE.Mesh(maneGeo, secMat);
    chestMane.rotation.x = Math.PI + 0.3;
    chestMane.position.set(0, 0.86, 0.42);
    chestMane.castShadow = true;
    bodyPivot.add(chestMane);

    const legCoords: Array<[number, number]> = [
      [-0.24, 0.32],
      [0.24, 0.32],
      [-0.24, -0.32],
      [0.24, -0.32],
    ];
    legCoords.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, primMat);
      leg.position.set(lx, 0.3, lz);
      leg.castShadow = true;
      bodyPivot.add(leg);
    });

    headPivot.position.set(0, 1.24, 0.52);
    tailPivot.position.set(0, 0.78, -0.46);
  }

  // Sculpted head + snout
  const skullGeo = new THREE.DodecahedronGeometry(0.34, 1);
  const snoutGeo = new THREE.BoxGeometry(0.28, 0.2, 0.28);
  geometries.push(skullGeo, snoutGeo);
  const skull = new THREE.Mesh(skullGeo, primMat);
  skull.scale.set(1.05, 0.96, 1.12);
  skull.castShadow = true;
  const snout = new THREE.Mesh(snoutGeo, secMat);
  snout.position.set(0, -0.07, 0.3);
  snout.castShadow = true;
  headPivot.add(skull, snout);

  addSymmetricalEyes(headPivot, anatomy.eyeColor, 0.29, 0.16, 0.08, materials, geometries);
  const haloPivot = buildCrest(headPivot, anatomy, accentMat, secMat, geometries);

  // Wings (from creature or spliced secondary!)
  let leftWing: THREE.Group | null = null;
  let rightWing: THREE.Group | null = null;
  if (anatomy.wingStyle !== 'none') {
    leftWing = buildWingMesh(anatomy.wingStyle, secMat, accentMat, geometries);
    rightWing = buildWingMesh(anatomy.wingStyle, secMat, accentMat, geometries);
    const wingY = anatomy.bodyShape === 'sleek' ? 0.96 : 1.16;
    const wingZ = anatomy.bodyShape === 'sleek' ? 0.05 : -0.22;
    leftWing.position.set(-0.34, wingY, wingZ);
    leftWing.rotation.y = Math.PI - 0.35;
    rightWing.position.set(0.34, wingY, wingZ);
    rightWing.rotation.y = 0.35;
    bodyPivot.add(leftWing, rightWing);
  }

  // Tail
  buildTail(tailPivot, anatomy, primMat, secMat, accentMat, geometries);

  bodyPivot.add(headPivot, tailPivot);
  bodyPivot.scale.setScalar(anatomy.scale);
  bodyPivot.position.y = baseY;
  root.add(bodyPivot);

  // Energy Shield dome (hidden unless shield > 0)
  const shieldGeo = new THREE.SphereGeometry(1.45 * anatomy.scale, 18, 14);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: ELEMENT_COLORS[creature.element].hex,
    emissive: ELEMENT_COLORS[creature.element].hex,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.28,
    roughness: 0.15,
    wireframe: false,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 1.0 * anatomy.scale;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  disposalBucket.push(...geometries, ...materials, shieldGeo, shieldMat);

  return {
    root,
    bodyPivot,
    headPivot,
    leftWing,
    rightWing,
    tailPivot,
    haloPivot,
    shieldMesh,
    hitMaterials: [primMat, secMat],
    baseY,
  };
}

export function createCaptureCube(
  disposalBucket: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
  const bandGeo = new THREE.BoxGeometry(0.5, 0.09, 0.5);
  const coreGeo = new THREE.SphereGeometry(0.11, 12, 10);

  const topMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.25, metalness: 0.25 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.1,
    roughness: 0.15,
  });

  const cube = new THREE.Mesh(bodyGeo, topMat);
  const band = new THREE.Mesh(bandGeo, bandMat);
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.z = 0.23;

  g.add(cube, band, core);
  g.castShadow = true;

  disposalBucket.push(bodyGeo, bandGeo, coreGeo, topMat, bandMat, coreMat);
  return g;
}

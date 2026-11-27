import * as THREE from 'three';
import { rand, clamp } from './utils.js';
import { applyWaterVeil } from './water.js';

// ---------- Spécifications des espèces ----------
// Convention: t in [0,1] (0 = queue, 1 = tête), z = (t - 0.5) * length.
export const SPECIES = [
  {
    id: 'clownfish',
    name: 'Clownfish',
    length: 0.78,
    maxR: 0.32,
    heightScale: 1.35,
    widthScale: 0.55,
    tailTaper: 0.85,
    profilePow: 1.2,
    speed: 1.5,
    tailAmp: 0.42,
    tailFreq: 7.0,
    stripes: [
      [0.16, 0.30, 0xfff6ec, 0x1a1a22],
      [0.44, 0.58, 0xfff6ec, 0x1a1a22],
      [0.72, 0.84, 0xfff6ec, 0x1a1a22],
    ],
    baseColor: 0xff7a1f,
    topColor: 0xff8a2f,
    bottomColor: 0xffb35a,
    tailColor: 0xff7a1f,
    finColor: 0xff8a2f,
    finOpacity: 0.8,
  },
  {
    id: 'angelfish',
    name: 'Poisson-ange',
    length: 0.9,
    maxR: 0.34,
    heightScale: 1.5,
    widthScale: 0.42,
    tailTaper: 0.7,
    profilePow: 1.1,
    speed: 1.7,
    tailAmp: 0.38,
    tailFreq: 6.5,
    stripes: [],
    baseColor: 0xf4f7fa,
    topColor: 0x2a3550,
    bottomColor: 0xffffff,
    tailColor: 0x2a3550,
    finColor: 0x3a4a70,
    finOpacity: 0.85,
  },
  {
    id: 'bluetang',
    name: 'Poisson-cobalt',
    length: 0.72,
    maxR: 0.3,
    heightScale: 1.3,
    widthScale: 0.5,
    tailTaper: 0.85,
    profilePow: 1.25,
    speed: 1.8,
    tailAmp: 0.46,
    tailFreq: 7.5,
    stripes: [],
    baseColor: 0x1e7fe0,
    topColor: 0x0a3f8f,
    bottomColor: 0x35c4e8,
    tailColor: 0x1a4fd0,
    finColor: 0x1a4fd0,
    finOpacity: 0.78,
  },
  {
    id: 'needlefish',
    name: 'Poisson-aiguille',
    length: 1.65,
    maxR: 0.15,
    heightScale: 1.05,
    widthScale: 0.55,
    tailTaper: 0.5,
    profilePow: 1.35,
    speed: 2.1,
    tailAmp: 0.5,
    tailFreq: 9.0,
    stripes: [],
    baseColor: 0x2fd4c4,
    topColor: 0x1ea896,
    bottomColor: 0xff9ec4,
    tailColor: 0x3fe0c4,
    finColor: 0x26c4b4,
    finOpacity: 0.78,
  },
  {
    id: 'damselfish',
    name: 'Poisson-jaune',
    length: 0.64,
    maxR: 0.29,
    heightScale: 1.38,
    widthScale: 0.55,
    tailTaper: 0.9,
    profilePow: 1.25,
    speed: 1.6,
    tailAmp: 0.52,
    tailFreq: 8.0,
    stripes: [],
    baseColor: 0xffd23e,
    topColor: 0x1a4fd0,
    bottomColor: 0xff9a3a,
    tailColor: 0xff8a3c,
    finColor: 0xffd23e,
    finOpacity: 0.82,
  },
];

export function getSpecies(id) {
  return SPECIES.find((s) => s.id === id) || SPECIES[0];
}

// ---------- Géométrie du corps ----------
function radiusAt(t, maxR, tailTaper, profilePow) {
  let r = Math.sin(Math.PI * Math.pow(t, profilePow));
  if (t < 0.2) r *= 0.35 + (t / 0.2) * 0.65 * tailTaper;
  return Math.max(r, 0.001) * maxR;
}

function colorFor(species, t, y, maxR, heightScale) {
  if (species.stripes && species.stripes.length) {
    for (const [t0, t1, white, black] of species.stripes) {
      const bw = 0.022;
      if (t >= t0 - bw && t < t0) return new THREE.Color(black);
      if (t >= t1 && t <= t1 + bw) return new THREE.Color(black);
      if (t >= t0 && t <= t1) return new THREE.Color(white);
    }
    return new THREE.Color(species.baseColor);
  }
  const v = clamp((y / (maxR * heightScale) + 1) / 2, 0, 1);
  const top = new THREE.Color(species.topColor);
  const bottom = new THREE.Color(species.bottomColor);
  return bottom.clone().lerp(top, v);
}

function buildBodyGeometry(species) {
  const length = species.length;
  const maxR = species.maxR;
  const lengthSegs = 22;
  const radialSegs = 14;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const r = radiusAt(t, maxR, species.tailTaper, species.profilePow);
    const z = (t - 0.5) * length;
    for (let j = 0; j < radialSegs; j++) {
      const angle = (j / radialSegs) * Math.PI * 2;
      const x = Math.sin(angle) * r * species.widthScale;
      const y = Math.cos(angle) * r * species.heightScale;
      positions.push(x, y, z);
      const col = colorFor(species, t, y, maxR, species.heightScale);
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * radialSegs + j;
      const b = i * radialSegs + ((j + 1) % radialSegs);
      const c = (i + 1) * radialSegs + j;
      const d = (i + 1) * radialSegs + ((j + 1) % radialSegs);
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// ---------- Ailettes ----------
function makeFinGeometry(len, height, taper, curve) {
  // Ailette verticale dans le plan z-y: base le long de z, pointe en +y, balayée vers l'arrière (-z)
  const segs = 8;
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const v = i / segs;
    const y = v * height;
    const halfW = (taper / 2) * (1 - v * 0.72);
    const zSweep = -curve * v * v * len;
    positions.push(0, y, -halfW + zSweep);
    positions.push(0, y, halfW + zSweep);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = i * 2 + 2;
    const d = i * 2 + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeTailGeometry(length) {
  // Fan à fourche: base à z=0, pointe en arrière (z<0)
  const backLen = length * 0.52;
  const spread = length * 0.58;
  const segs = 9;
  const positions = [0, 0, 0];
  for (let i = 0; i <= segs; i++) {
    const v = i / segs;
    const y = (v - 0.5) * spread;
    const notch = Math.sin(Math.PI * v) * backLen * 0.42;
    positions.push(0, y, -backLen + notch);
  }
  const indices = [];
  for (let i = 0; i < segs; i++) {
    const a = 1 + i;
    const b = 1 + i + 1;
    indices.push(0, b, a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// ---------- Création d'un poisson ----------
export function createFish(species, opts = {}) {
  const group = new THREE.Group();

  const bodyGeo = buildBodyGeometry(species);
  const bodyMat = applyWaterVeil(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.28,
    emissive: new THREE.Color(species.baseColor),
    emissiveIntensity: 0.22,
  }));
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  group.add(body);

  const tailMat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color: species.tailColor,
    transparent: true,
    opacity: 0.88,
    roughness: 0.4,
    metalness: 0.15,
    emissive: new THREE.Color(species.tailColor),
    emissiveIntensity: 0.3,
    side: THREE.DoubleSide,
  }));
  const tail = new THREE.Mesh(makeTailGeometry(species.length), tailMat);
  tail.position.z = -species.length * 0.5;
  tail.castShadow = true;
  group.add(tail);

  const finMat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color: species.finColor,
    transparent: true,
    opacity: species.finOpacity,
    roughness: 0.45,
    metalness: 0.1,
    emissive: new THREE.Color(species.finColor),
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
  }));

  const dorsalGeo = makeFinGeometry(species.length * 0.42, species.maxR * species.heightScale * 0.62, species.length * 0.24, 0.75);
  const dorsalFin = new THREE.Mesh(dorsalGeo, finMat);
  dorsalFin.position.set(0, species.maxR * species.heightScale * 0.82, species.length * 0.05);
  dorsalFin.castShadow = true;
  group.add(dorsalFin);

  const ventralGeo = makeFinGeometry(species.length * 0.34, species.maxR * species.heightScale * 0.48, species.length * 0.18, 0.65);
  const ventralFin = new THREE.Mesh(ventralGeo, finMat);
  ventralFin.position.set(0, -species.maxR * species.heightScale * 0.82, species.length * 0.02);
  ventralFin.scale.y = -1;
  ventralFin.castShadow = true;
  group.add(ventralFin);

  const pecGeo = makeFinGeometry(species.length * 0.3, species.maxR * species.heightScale * 0.8, species.length * 0.22, 0.7);
  const pecLeft = new THREE.Mesh(pecGeo, finMat);
  pecLeft.position.set(species.maxR * species.widthScale * 0.55, -species.maxR * 0.25, species.length * 0.18);
  pecLeft.rotation.z = -Math.PI * 0.52;
  pecLeft.rotation.x = 0.55;
  pecLeft.castShadow = true;
  group.add(pecLeft);

  const pecRight = new THREE.Mesh(pecGeo, finMat);
  pecRight.position.set(-species.maxR * species.widthScale * 0.55, -species.maxR * 0.25, species.length * 0.18);
  pecRight.rotation.z = Math.PI * 0.52;
  pecRight.rotation.x = 0.55;
  pecRight.castShadow = true;
  group.add(pecRight);

  // Petites écailles brillantes: bandes claires en léger décalage le long du corps
  const eyeMat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color: 0xf2f6f8,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    roughness: 0.35,
    metalness: 0.05,
  }));
  const pupilMat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color: 0x0d1018,
    roughness: 0.3,
    metalness: 0.25,
  }));
  const eyeGeo = new THREE.SphereGeometry(species.maxR * 0.12, 8, 8);
  const pupilGeo = new THREE.SphereGeometry(species.maxR * 0.06, 6, 6);
  const eyeX = species.maxR * species.widthScale * 0.6;
  const eyeY = species.maxR * species.heightScale * 0.24;
  const eyeZ = species.length * 0.33;

  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(eyeX, eyeY, eyeZ);
  group.add(eyeL);
  const pupilL = new THREE.Mesh(pupilGeo, pupilMat);
  pupilL.position.set(eyeX * 1.04, eyeY, eyeZ + species.maxR * 0.1);
  group.add(pupilL);

  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(-eyeX, eyeY, eyeZ);
  group.add(eyeR);
  const pupilR = new THREE.Mesh(pupilGeo, pupilMat);
  pupilR.position.set(-eyeX * 1.04, eyeY, eyeZ + species.maxR * 0.1);
  group.add(pupilR);

  const baseScale = opts.baseScale ?? rand(0.85, 1.15);
  group.scale.setScalar(baseScale);

  return {
    group,
    species,
    tail,
    dorsalFin,
    ventralFin,
    pecLeft,
    pecRight,
    baseScale,
    phase: rand(0, Math.PI * 2),
    speedMul: opts.speedMul ?? rand(0.8, 1.25),
    tailPhase: rand(0, Math.PI * 2),
    flutterPhase: rand(0, Math.PI * 2),
    wanderPhase: rand(0, Math.PI * 2),
  };
}

// ---------- Animation du poisson (queue, nageoires, clignotement) ----------
export function updateFish(fish, dt, time) {
  const s = fish.species;
  fish.tailPhase += dt * s.tailFreq * fish.speedMul;
  fish.flutterPhase += dt * 9.0 * fish.speedMul;

  fish.tail.rotation.y = Math.sin(fish.tailPhase) * s.tailAmp;
  fish.dorsalFin.rotation.y = Math.sin(fish.tailPhase * 0.6 + 0.5) * 0.22;
  fish.ventralFin.rotation.y = Math.sin(fish.tailPhase * 0.55 + 1.2) * 0.18;
  fish.pecLeft.rotation.x = 0.55 + Math.sin(fish.flutterPhase) * 0.32;
  fish.pecRight.rotation.x = 0.55 + Math.sin(fish.flutterPhase + Math.PI) * 0.32;

  const pulse = 0.18 + 0.08 * Math.sin(time * 1.7 + fish.phase);
  fish.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.emissive) {
      o.material.emissiveIntensity = pulse;
    }
  });
}


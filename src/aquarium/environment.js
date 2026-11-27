import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AQUARIUM } from './config.js';
import { rand, pick, noise2, fbm2, clamp } from './utils.js';
import { applyWaterVeil } from './water.js';

const W = AQUARIUM.width;
const H = AQUARIUM.height;
const D = AQUARIUM.depth;

// ---------- Textures procédurales (aucune image externe) ----------
function makeShaftTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.32)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const side = ctx.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.35, 'rgba(0,0,0,0)');
  side.addColorStop(0.65, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Sol de sable ----------
// Hauteur du sable à un point (partagée avec le placement des décorations)
function sandHeightAt(x, z) {
  const edge = clamp(1 - Math.max(Math.abs(x) / (W / 2), Math.abs(z) / (D / 2)), 0, 1);
  const mask = 0.35 + 0.65 * Math.min(1, edge * 3.5);
  return fbm2(x * 0.55 + 10, z * 0.55 + 10, 3) * 0.55 * mask
    + noise2(x * 1.9, z * 1.9) * 0.1
    + fbm2(x * 1.7 + 40, z * 1.7 + 40, 2) * 0.16 * mask;
}

function createSand() {
  const geo = new THREE.PlaneGeometry(W - 0.3, D - 0.3, 56, 40);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  const backTint = new THREE.Color(0x2a5a6a);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sandHeightAt(x, z));
    const t = noise2(x * 0.8 + 30, z * 0.8 + 30);
    const t2 = noise2(x * 3.4 + 70, z * 3.4 + 70);
    c.setHSL(0.1 + t * 0.03, 0.36 + t * 0.14 + t2 * 0.06, 0.52 + t * 0.12 + t2 * 0.05);
    // Légère teinte bleutée vers le fond du bac (filtrée par la colonne d'eau)
    const depthT = clamp((-z + D / 2) / D, 0, 1);
    c.lerp(backTint, depthT * 0.2);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.06;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Galets (petits rochers discrets) ----------
function createPebbles(count = 48) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  }));
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tints = [0x8a7f6e, 0x6f6a63, 0x9a8f7d, 0x7d7468, 0x5d5a55, 0xa89a86];
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = rand(-W / 2 + 1.1, W / 2 - 1.1);
    const z = rand(-D / 2 + 1.1, D / 2 - 1.1);
    const s = rand(0.07, 0.22);
    dummy.position.set(x, 0.06 + sandHeightAt(x, z) + s * 0.3, z);
    dummy.scale.set(s * rand(0.8, 1.5), s * rand(0.5, 0.8), s * rand(0.8, 1.4));
    dummy.rotation.set(rand(0, Math.PI), rand(0, Math.PI * 2), rand(0, Math.PI));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    c.set(pick(tints)).multiplyScalar(rand(0.85, 1.1));
    mesh.setColorAt(i, c);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

// ---------- Fragments coralliens discrets ----------
function createCoralFragment(origin, color, scale) {
  const coral = createBranchingCoral(new THREE.Vector3(0, 0, 0), color, 0);
  coral.scale.setScalar(scale);
  coral.position.copy(origin);
  return coral;
}

// ---------- Cristaux minéraux discrets ----------
function createMineralCluster(origin) {
  const group = new THREE.Group();
  const tints = [0x4ac8c0, 0x6a9ac8, 0x9a8ad0];
  const count = 3;
  for (let i = 0; i < count; i++) {
    const s = rand(0.12, 0.3);
    const tint = pick(tints);
    const geo = new THREE.OctahedronGeometry(s, 0);
    const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.25,
      metalness: 0.35,
      emissive: tint,
      emissiveIntensity: 0.16,
      flatShading: true,
    }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(rand(-0.3, 0.3), s * 0.55, rand(-0.3, 0.3));
    mesh.rotation.set(rand(-0.35, 0.35), rand(0, Math.PI * 2), rand(-0.35, 0.35));
    mesh.castShadow = true;
    group.add(mesh);
  }
  group.position.copy(origin);
  return group;
}

// ---------- Rochers ----------
function createRock(radius, seed) {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const n = fbm2(v.x * 1.4 + seed, (v.y + v.z) * 1.4 + seed, 3);
    const displacement = 1 + (n - 0.5) * 0.55;
    v.multiplyScalar(displacement);
    v.y *= 0.72;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const tint = pick([0x6f6a63, 0x7d7468, 0x5d5a55, 0x837768]);
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Coraux ----------
function branchCoral(origin, dir, len, radius, depth, geos) {
  const end = origin.clone().addScaledVector(dir, len);
  const geo = new THREE.CylinderGeometry(radius * 0.62, radius, len, 6);
  geo.translate(0, len / 2, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  geo.applyQuaternion(quat);
  geo.translate(origin.x, origin.y, origin.z);
  geos.push(geo);
  if (depth <= 0) return;
  const branches = depth >= 3 ? 3 : 2;
  for (let i = 0; i < branches; i++) {
    const tilt = rand(0.35, 0.75);
    const azimuth = rand(0, Math.PI * 2);
    const newDir = dir.clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), azimuth)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt)
      .normalize();
    newDir.y = Math.abs(newDir.y) * 0.9 + 0.35;
    newDir.normalize();
    branchCoral(end, newDir, len * rand(0.62, 0.78), radius * 0.66, depth - 1, geos);
  }
}

function createBranchingCoral(origin, color, seed) {
  const geos = [];
  const startDir = new THREE.Vector3(rand(-0.2, 0.2), 1, rand(-0.2, 0.2)).normalize();
  branchCoral(origin, startDir, rand(0.7, 0.9), 0.16, 3, geos);
  const merged = mergeGeometries(geos, false);
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.05,
    emissive: color,
    emissiveIntensity: 0.18,
  }));
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  return mesh;
}

function createFanCoral(origin, color, seed) {
  const width = rand(1.7, 2.3);
  const height = rand(1.3, 1.8);
  const geo = new THREE.PlaneGeometry(width, height, 14, 10);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  const base = new THREE.Color(color);
  const tip = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = (y + height / 2) / height;
    pos.setZ(i, Math.sin(x * 2.6 + seed) * 0.16 + Math.sin(v * 4.2 + seed) * 0.1);
    c.copy(base).lerp(tip, v * 0.85);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.translate(0, height / 2, 0);
  geo.computeVertexNormals();
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.04,
    side: THREE.DoubleSide,
    emissive: color,
    emissiveIntensity: 0.14,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.position.copy(origin);
  mesh.rotation.y = rand(0, Math.PI * 2);
  return mesh;
}


function createTubeCoral(origin, color, count = 10) {
  const geos = [];
  for (let i = 0; i < count; i++) {
    const h = rand(0.45, 1.15);
    const r = rand(0.1, 0.2);
    const geo = new THREE.CylinderGeometry(r * 1.55, r, h, 8);
    const tiltX = rand(-0.22, 0.22);
    const tiltZ = rand(-0.22, 0.22);
    const angle = rand(0, Math.PI * 2);
    const dist = rand(0, 0.75);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    geo.translate(0, h / 2, 0);
    geo.rotateX(tiltX);
    geo.rotateZ(tiltZ);
    geo.translate(x, 0, z);
    geos.push(geo);
  }
  const merged = mergeGeometries(geos, false);
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.06,
    emissive: color,
    emissiveIntensity: 0.22,
  }));
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  mesh.position.copy(origin);
  return mesh;
}

function createBrainCoral(origin, color) {
  const geo = new THREE.SphereGeometry(0.62, 26, 18);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const n = fbm2(v.x * 3.1 + 40, (v.y + v.z) * 3.1 + 40, 3);
    v.multiplyScalar(1 + (n - 0.5) * 0.34);
    v.y *= 0.62;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.04,
    emissive: color,
    emissiveIntensity: 0.16,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.position.copy(origin);
  return mesh;
}

// ---------- Plantes ----------
function createBlade({ width, height, curve, colorBase, colorTip, segments = 8 }) {
  const geo = new THREE.PlaneGeometry(width, height, 1, segments);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  const base = new THREE.Color(colorBase);
  const tip = new THREE.Color(colorTip);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = (y + height / 2) / height;
    const taper = 1 - v * 0.72;
    pos.setX(i, x * taper);
    pos.setZ(i, Math.sin(v * 2.4 + width * 10) * curve * v);
    c.copy(base).lerp(tip, v);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.translate(0, height / 2, 0);
  geo.computeVertexNormals();
  const mat = applyWaterVeil(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0,
    side: THREE.DoubleSide,
  }));
  return new THREE.Mesh(geo, mat);
}

function createPlantCluster(origin, { blades, height, width, curve, colors, swayAmp, swaySpeed }) {
  const group = new THREE.Group();
  const bladeList = [];
  for (let i = 0; i < blades; i++) {
    const blade = createBlade({
      width: rand(width * 0.75, width * 1.25),
      height: height * rand(0.7, 1.25),
      curve,
      colorBase: colors[0],
      colorTip: colors[1],
      segments: 9,
    });
    const angle = rand(0, Math.PI * 2);
    const dist = rand(0, 0.75);
    blade.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
    blade.rotation.y = rand(0, Math.PI * 2);
    blade.userData.phase = rand(0, Math.PI * 2);
    blade.userData.swayAmp = swayAmp * rand(0.7, 1.3);
    blade.userData.swaySpeed = swaySpeed * rand(0.8, 1.25);
    group.add(blade);
    bladeList.push(blade);
  }
  group.position.copy(origin);
  return { group, blades: bladeList };
}


// ---------- Bulles ----------
function createBubbles(emitters, count = 55) {
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const mat = new THREE.MeshPhongMaterial({
    color: 0xcfeaff,
    transparent: true,
    opacity: 0.42,
    shininess: 140,
    specular: 0xffffff,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;

  const bubbles = [];
  function newBubble() {
    const emitter = pick(emitters);
    return {
      pos: new THREE.Vector3(
        emitter.x + rand(-0.35, 0.35),
        emitter.y + rand(0, 0.6),
        emitter.z + rand(-0.35, 0.35)
      ),
      speed: rand(0.85, 1.7),
      scale: rand(0.05, 0.16),
      phase: rand(0, Math.PI * 2),
      wobble: rand(0.15, 0.5),
    };
  }
  for (let i = 0; i < count; i++) {
    const b = newBubble();
    b.pos.y = rand(0.3, H - 0.5); // bulles réparties en hauteur
    bubbles.push(b);
  }
  return { mesh, bubbles, newBubble };
}

// ---------- Faisceaux de lumière ----------
function createLightShafts() {
  const tex = makeShaftTexture();
  const shafts = [];
  const configs = [
    { x: -3.6, z: -1.2, w: 3.4, tilt: 0.32, opacity: 0.10 },
    { x: 0.4, z: 0.8, w: 4.4, tilt: 0.28, opacity: 0.085 },
    { x: 3.8, z: -0.6, w: 2.8, tilt: 0.38, opacity: 0.11 },
  ];
  for (const cfg of configs) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: cfg.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const geo = new THREE.PlaneGeometry(cfg.w, H + 2.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cfg.x, H / 2 + 0.4, cfg.z);
    mesh.rotation.z = cfg.tilt;
    mesh.rotation.y = rand(-0.25, 0.25);
    mesh.renderOrder = 6;
    shafts.push({ mesh, mat, baseOpacity: cfg.opacity, phase: rand(0, Math.PI * 2) });
  }
  return shafts;
}

// ---------- Cadre en verre ----------
function createGlass() {
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaad4e8,
    transparent: true,
    opacity: 0.17,
    roughness: 0.06,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const group = new THREE.Group();
  const panels = [
    { w: W, h: H, pos: [0, H / 2, D / 2], rotY: 0 },
    { w: W, h: H, pos: [0, H / 2, -D / 2], rotY: 0 },
    { w: D, h: H, pos: [W / 2, H / 2, 0], rotY: Math.PI / 2 },
    { w: D, h: H, pos: [-W / 2, H / 2, 0], rotY: Math.PI / 2 },
  ];
  for (const p of panels) {
    const geo = new THREE.PlaneGeometry(p.w, p.h);
    const mesh = new THREE.Mesh(geo, glassMat);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.rotation.y = p.rotY;
    mesh.renderOrder = 10;
    group.add(mesh);
  }
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1c2a33,
    roughness: 0.35,
    metalness: 0.85,
  });
  const barH = 0.22;
  const barD = 0.22;
  const topFrame = new THREE.Group();
  const longBar = new THREE.BoxGeometry(W + 0.35, barH, barD);
  const shortBar = new THREE.BoxGeometry(barD, barH, D + 0.35);
  const bars = [
    { geo: longBar, pos: [0, H + barH / 2, D / 2] },
    { geo: longBar, pos: [0, H + barH / 2, -D / 2] },
    { geo: shortBar, pos: [W / 2, H + barH / 2, 0] },
    { geo: shortBar, pos: [-W / 2, H + barH / 2, 0] },
  ];
  for (const b of bars) {
    const mesh = new THREE.Mesh(b.geo, frameMat);
    mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
    mesh.castShadow = true;
    topFrame.add(mesh);
  }
  const postGeo = new THREE.BoxGeometry(0.24, H, 0.24);
  const posts = [
    [W / 2, H / 2, D / 2],
    [W / 2, H / 2, -D / 2],
    [-W / 2, H / 2, D / 2],
    [-W / 2, H / 2, -D / 2],
  ];
  for (const p of posts) {
    const mesh = new THREE.Mesh(postGeo, frameMat);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.castShadow = true;
    topFrame.add(mesh);
  }
  group.add(topFrame);
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.5, 0.35, D + 0.5),
    new THREE.MeshStandardMaterial({ color: 0x141d24, roughness: 0.4, metalness: 0.7 })
  );
  base.position.y = -0.19;
  base.receiveShadow = true;
  group.add(base);
  return group;
}


// ---------- Construction principale ----------
export function createEnvironment(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const sand = createSand();
  group.add(sand);

  const rockDefs = [
    { r: 1.55, pos: [-4.6, 0.35, -2.6], seed: 1.3 },
    { r: 1.05, pos: [-3.4, 0.18, -1.9], seed: 2.7 },
    { r: 1.35, pos: [4.3, 0.3, -2.4], seed: 4.1 },
    { r: 0.85, pos: [5.6, 0.12, -1.4], seed: 5.9 },
    { r: 0.7, pos: [-5.6, 0.1, 1.9], seed: 7.2 },
    { r: 0.55, pos: [5.9, 0.08, 1.6], seed: 8.4 },
  ];
  const obstacles = [];
  for (const def of rockDefs) {
    const rock = createRock(def.r, def.seed);
    rock.position.set(def.pos[0], def.pos[1], def.pos[2]);
    rock.rotation.y = rand(0, Math.PI * 2);
    group.add(rock);
    obstacles.push({ pos: new THREE.Vector3(def.pos[0], def.pos[1] + def.r * 0.35, def.pos[2]), r: def.r * 1.05 });
  }

  const coralPink = createBranchingCoral(new THREE.Vector3(-3.1, 0.15, 1.4), 0xff6f9f, 1);
  group.add(coralPink);
  obstacles.push({ pos: new THREE.Vector3(-3.1, 0.9, 1.4), r: 1.15 });

  const coralOrange = createBranchingCoral(new THREE.Vector3(4.6, 0.15, 1.9), 0xff8a3c, 2);
  group.add(coralOrange);
  obstacles.push({ pos: new THREE.Vector3(4.6, 0.9, 1.9), r: 1.1 });

  const fan1 = createFanCoral(new THREE.Vector3(-1.9, 0.12, -3.1), 0xa86ae0, 0.7);
  const fan2 = createFanCoral(new THREE.Vector3(2.4, 0.12, -3.2), 0xe0567a, 2.3);
  group.add(fan1, fan2);
  obstacles.push({ pos: new THREE.Vector3(-1.9, 0.85, -3.1), r: 1.05 });
  obstacles.push({ pos: new THREE.Vector3(2.4, 0.85, -3.2), r: 1.0 });

  const tube = createTubeCoral(new THREE.Vector3(0.3, 0.12, -2.6), 0x2fd4c4, 11);
  group.add(tube);
  obstacles.push({ pos: new THREE.Vector3(0.3, 0.55, -2.6), r: 0.95 });

  const brain = createBrainCoral(new THREE.Vector3(-5.7, 0.32, -1.4), 0xe88ca0);
  group.add(brain);
  obstacles.push({ pos: new THREE.Vector3(-5.7, 0.55, -1.4), r: 0.85 });

  // Galets et petites décorations au sol
  const pebbles = createPebbles(48);
  group.add(pebbles);

  const coralFrag1 = createCoralFragment(new THREE.Vector3(-2.9, 0.12, -0.2), 0xff9a6a, 0.45);
  const coralFrag2 = createCoralFragment(new THREE.Vector3(1.9, 0.12, -1.6), 0x8fd0e8, 0.42);
  const tubeSmall = createTubeCoral(new THREE.Vector3(-1.3, 0.12, 2.0), 0x3fd0c0, 5);
  tubeSmall.scale.setScalar(0.55);
  group.add(coralFrag1, coralFrag2, tubeSmall);

  const mineral1 = createMineralCluster(new THREE.Vector3(-4.2, 0, 2.9));
  mineral1.position.y = 0.06 + sandHeightAt(-4.2, 2.9) + 0.02;
  const mineral2 = createMineralCluster(new THREE.Vector3(5.6, 0, -3.3));
  mineral2.position.y = 0.06 + sandHeightAt(5.6, -3.3) + 0.02;
  group.add(mineral1, mineral2);

  const plantDefs = [
    { origin: new THREE.Vector3(-5.4, 0.05, 2.6), blades: 14, height: 1.7, width: 0.17, curve: 0.28, colors: [0x1d6b3f, 0x7ee08a], swayAmp: 0.14, swaySpeed: 1.15 },
    { origin: new THREE.Vector3(3.6, 0.05, 2.9), blades: 13, height: 1.55, width: 0.16, curve: 0.26, colors: [0x1d6b3f, 0x8fe89a], swayAmp: 0.13, swaySpeed: 1.25 },
    { origin: new THREE.Vector3(1.6, 0.05, 3.15), blades: 10, height: 1.35, width: 0.15, curve: 0.24, colors: [0x236b41, 0x86e08e], swayAmp: 0.15, swaySpeed: 1.05 },
    { origin: new THREE.Vector3(-0.9, 0.05, 2.7), blades: 11, height: 1.5, width: 0.16, curve: 0.27, colors: [0x1f6d40, 0x7ee08a], swayAmp: 0.14, swaySpeed: 1.2 },
    // Petites touffes basses (discret, sans surcharger)
    { origin: new THREE.Vector3(-2.5, 0.05, -0.9), blades: 6, height: 0.8, width: 0.13, curve: 0.22, colors: [0x1d6b3f, 0x7ee08a], swayAmp: 0.16, swaySpeed: 1.3 },
    { origin: new THREE.Vector3(3.9, 0.05, 0.7), blades: 6, height: 0.7, width: 0.12, curve: 0.2, colors: [0x236b41, 0x86e08e], swayAmp: 0.17, swaySpeed: 1.32 },
    { origin: new THREE.Vector3(-5.2, 0.05, 0.4), blades: 6, height: 0.75, width: 0.12, curve: 0.23, colors: [0x1f6d40, 0x7ee08a], swayAmp: 0.15, swaySpeed: 1.25 },
    { origin: new THREE.Vector3(0.4, 0.05, 3.4), blades: 6, height: 0.7, width: 0.12, curve: 0.22, colors: [0x1d6b3f, 0x8fe89a], swayAmp: 0.16, swaySpeed: 1.3 },
    { origin: new THREE.Vector3(-0.5, 0.05, -3.7), blades: 5, height: 0.62, width: 0.11, curve: 0.2, colors: [0x236b41, 0x86e08e], swayAmp: 0.15, swaySpeed: 1.38 },
    { origin: new THREE.Vector3(6.1, 0.05, 0.4), blades: 6, height: 0.68, width: 0.12, curve: 0.21, colors: [0x1f6d40, 0x7ee08a], swayAmp: 0.16, swaySpeed: 1.28 },
  ];
  const plantClusters = [];
  for (const def of plantDefs) {
    const cluster = createPlantCluster(def.origin, def);
    group.add(cluster.group);
    plantClusters.push(cluster);
  }

  const kelpDefs = [
    { origin: new THREE.Vector3(-4.9, 0.05, -0.6), blades: 5, height: 3.6, width: 0.42, curve: 0.5, colors: [0x0d4a3a, 0x2fae7e], swayAmp: 0.24, swaySpeed: 0.75 },
    { origin: new THREE.Vector3(5.2, 0.05, -0.2), blades: 4, height: 3.2, width: 0.4, curve: 0.45, colors: [0x0e4a36, 0x35b983], swayAmp: 0.22, swaySpeed: 0.7 },
  ];
  for (const def of kelpDefs) {
    const cluster = createPlantCluster(def.origin, def);
    group.add(cluster.group);
    plantClusters.push(cluster);
  }

  const glass = createGlass();
  group.add(glass);

  const emitters = [
    new THREE.Vector3(-3.1, 0.2, 1.4),
    new THREE.Vector3(4.6, 0.2, 1.9),
    new THREE.Vector3(0.3, 0.2, -2.6),
    new THREE.Vector3(2.4, 0.2, -3.2),
    new THREE.Vector3(-4.6, 0.2, -2.6),
    new THREE.Vector3(5.2, 0.2, -0.2),
  ];
  const bubbleSys = createBubbles(emitters, 55);
  group.add(bubbleSys.mesh);

  const shafts = createLightShafts();
  for (const s of shafts) group.add(s.mesh);

  const dummy = new THREE.Object3D();

  function update(dt, time) {
    for (const cluster of plantClusters) {
      for (const blade of cluster.blades) {
        const ph = blade.userData.phase;
        const amp = blade.userData.swayAmp;
        const spd = blade.userData.swaySpeed;
        blade.rotation.z = Math.sin(time * spd + ph) * amp;
        blade.rotation.x = Math.cos(time * spd * 0.82 + ph) * amp * 0.6;
      }
    }
    for (let i = 0; i < bubbleSys.bubbles.length; i++) {
      const b = bubbleSys.bubbles[i];
      b.pos.y += b.speed * dt;
      b.pos.x += Math.sin(time * 2.6 + b.phase) * b.wobble * dt;
      b.pos.z += Math.cos(time * 2.2 + b.phase * 1.3) * b.wobble * dt;
      if (b.pos.y > H - 0.35) {
        const nb = bubbleSys.newBubble();
        b.pos.copy(nb.pos);
        b.speed = nb.speed;
        b.scale = nb.scale;
        b.phase = nb.phase;
        b.wobble = nb.wobble;
      }
      const pulse = 1 + Math.sin(time * 5 + b.phase) * 0.12;
      dummy.position.copy(b.pos);
      dummy.scale.setScalar(b.scale * pulse);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bubbleSys.mesh.setMatrixAt(i, dummy.matrix);
    }
    bubbleSys.mesh.instanceMatrix.needsUpdate = true;
    for (const s of shafts) {
      s.mat.opacity = s.baseOpacity * (0.75 + 0.25 * Math.sin(time * 0.55 + s.phase));
    }
  }

  return { group, update, obstacles, sand };
}


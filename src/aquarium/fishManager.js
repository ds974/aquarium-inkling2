import * as THREE from 'three';
import { BOUNDS, DEFAULT_FISH_COUNT, MIN_FISH, MAX_FISH } from './config.js';
import { SPECIES, createFish, updateFish } from './fish.js';
import { clamp, rand, pick } from './utils.js';

// Temp vectors (avoid per-frame allocations)
const _desired = new THREE.Vector3();
const _avoid = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _perp = new THREE.Vector3();

/**
 * Gestionnaire de poissons : création, suppression, nombre cible,
 * nage autonome (wander + évitement d'obstacles + bords).
 *
 * Chaque poisson est un objet créé par createFish() augmenté de
 * heading / velocity / target / thinkTimer / wiggleSpeed / wigglePhase.
 */
export function createFishManager(scene, obstacles = []) {
  const fishes = [];

  function randomTarget() {
    return new THREE.Vector3(
      rand(BOUNDS.minX + 1.2, BOUNDS.maxX - 1.2),
      rand(BOUNDS.minY + 1.0, BOUNDS.maxY - 1.0),
      rand(BOUNDS.minZ + 1.2, BOUNDS.maxZ - 1.2),
    );
  }

  function addFish(opts = {}) {
    const species = opts.species ?? pick(SPECIES);
    const fish = createFish(species, opts);
    // Répartition en profondeur : ~45 % des poissons dans le tiers avant
    const z = Math.random() < 0.45
      ? rand(BOUNDS.maxZ - 2.3, BOUNDS.maxZ - 1.1)
      : rand(BOUNDS.minZ + 1.5, BOUNDS.maxZ - 1.5);
    fish.group.position.set(
      rand(BOUNDS.minX + 1.5, BOUNDS.maxX - 1.5),
      rand(BOUNDS.minY + 1.2, BOUNDS.maxY - 1.2),
      z,
    );
    fish.heading = new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize();
    fish.velocity = fish.heading.clone().multiplyScalar(species.speed * fish.speedMul);
    fish.target = randomTarget();
    fish.thinkTimer = rand(2, 6);
    fish.wiggleSpeed = rand(1.6, 2.6);
    fish.wigglePhase = rand(0, Math.PI * 2);
    scene.add(fish.group);
    fishes.push(fish);
    return fish;
  }

  function removeFish(index) {
    const fish = fishes[index];
    if (!fish) return;
    scene.remove(fish.group);
    fish.group.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      }
    });
    fishes.splice(index, 1);
  }

  function setCount(n) {
    const clamped = clamp(Math.round(n), MIN_FISH, MAX_FISH);
    while (fishes.length < clamped) addFish();
    while (fishes.length > clamped) removeFish(fishes.length - 1);
    return fishes.length;
  }

  function update(dt, time, speed) {
    for (const f of fishes) {
      // Re-décider de la cible
      f.thinkTimer -= dt;
      const distTarget = f.group.position.distanceTo(f.target);
      if (f.thinkTimer <= 0 || distTarget < 1.8) {
        f.target.copy(randomTarget());
        f.thinkTimer = rand(4, 9);
      }

      // Direction souhaitée vers la cible (atténuée en hauteur)
      _desired.copy(f.target).sub(f.group.position);
      _desired.y *= 0.45;
      if (_desired.lengthSq() < 0.0001) _desired.set(0, 0, 1);
      _desired.normalize();

      // Évitement des obstacles (horizontalement)
      for (const ob of obstacles) {
        const dx = f.group.position.x - ob.pos.x;
        const dz = f.group.position.z - ob.pos.z;
        const d = Math.hypot(dx, dz);
        const minD = ob.r + 0.75;
        if (d < minD && d > 0.0001) {
          const strength = (minD - d) / minD;
          _avoid.set(dx / d, 0, dz / d);
          _desired.addScaledVector(_avoid, strength * 3.2);
          _desired.y += strength * 0.45; // survoler les obstacles
        }
      }

      // Évitement des bords
      const mX = 2.0, mY = 1.6, mZ = 2.0;
      if (f.group.position.x < BOUNDS.minX + mX) _desired.x += (BOUNDS.minX + mX - f.group.position.x) * 0.85;
      if (f.group.position.x > BOUNDS.maxX - mX) _desired.x -= (f.group.position.x - (BOUNDS.maxX - mX)) * 0.85;
      if (f.group.position.z < BOUNDS.minZ + mZ) _desired.z += (BOUNDS.minZ + mZ - f.group.position.z) * 0.85;
      if (f.group.position.z > BOUNDS.maxZ - mZ) _desired.z -= (f.group.position.z - (BOUNDS.maxZ - mZ)) * 0.85;
      if (f.group.position.y < BOUNDS.minY + mY) _desired.y += (BOUNDS.minY + mY - f.group.position.y) * 1.05;
      if (f.group.position.y > BOUNDS.maxY - mY) _desired.y -= (f.group.position.y - (BOUNDS.maxY - mY)) * 1.05;

      // Wiggle latéral organique
      _perp.set(-f.heading.z, 0, f.heading.x);
      const wiggle = Math.sin(time * f.wiggleSpeed + f.wigglePhase);
      _desired.addScaledVector(_perp, wiggle * 0.32);
      _desired.y += Math.sin(time * 0.85 + f.phase) * 0.10; // légère oscillation verticale

      _desired.normalize();

      // Orientation (taux limité)
      f.heading.lerp(_desired, 1 - Math.exp(-2.9 * dt)).normalize();

      // Vitesse
      const targetSpeed = f.species.speed * f.speedMul * speed;
      _vel.copy(f.heading).multiplyScalar(targetSpeed);
      f.velocity.lerp(_vel, 1 - Math.exp(-2.6 * dt));

      // Intégration
      f.group.position.addScaledVector(f.velocity, dt);

      // Clamp dur
      f.group.position.x = clamp(f.group.position.x, BOUNDS.minX, BOUNDS.maxX);
      f.group.position.y = clamp(f.group.position.y, BOUNDS.minY, BOUNDS.maxY);
      f.group.position.z = clamp(f.group.position.z, BOUNDS.minZ, BOUNDS.maxZ);

      // Orientation du corps selon le heading
      const yaw = Math.atan2(f.heading.x, f.heading.z);
      const pitch = Math.asin(clamp(f.heading.y, -1, 1));
      f.group.rotation.order = 'YXZ';
      f.group.rotation.y = yaw;
      f.group.rotation.x = -pitch;
      f.group.rotation.z = Math.sin(time * f.wiggleSpeed * 0.5 + f.wigglePhase) * 0.07;

      // Animation (queue, nageoires)
      updateFish(f, dt, time);
    }
  }

  setCount(DEFAULT_FISH_COUNT);

  return {
    fishes,
    addFish,
    removeFish,
    setCount,
    get count() { return fishes.length; },
    getFish: (i) => fishes[i],
    update,
    dispose() {
      while (fishes.length) removeFish(fishes.length - 1);
    },
  };
}

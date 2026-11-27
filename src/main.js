import './style.css';
import { createScene, resizeScene } from './aquarium/scene.js';
import { createEnvironment } from './aquarium/environment.js';
import { createFishManager } from './aquarium/fishManager.js';
import { createCameraRig } from './aquarium/cameras.js';
import { createInteractions } from './aquarium/interactions.js';
import { createUI } from './aquarium/ui.js';

/* ============================================================
   Aquarium Tropical — point d'entrée
   Assemblage : scène + environnement + poissons + caméras +
   interactions + UI + boucle de rendu.
   ============================================================ */

const app = document.getElementById('app');
const uiRoot = document.getElementById('ui');

// --- Canvas / scène ------------------------------------------
const { renderer, scene, camera, container } = createScene(app);

// --- Environnement (eau, récif, rochers) ----------------------
const env = createEnvironment(scene);

// --- Poissons ---------------------------------------------------
const fishManager = createFishManager(scene, env.obstacles);

// --- Caméras (orbite + subjective) ------------------------------
const cams = createCameraRig(renderer, camera, scene, container);

// --- État --------------------------------------------------------
let paused = false;
let speed = 1;
let showFps = false;
let fps = 0;

// --- UI ----------------------------------------------------------
const ui = createUI(uiRoot, {
  onPause: (v) => { paused = v; },
  onSpeedChange: (v) => { speed = v; },
  onFishCountChange: (n) => {
    const actual = fishManager.setCount(n);
    ui.setFishCount(actual);
    // Si le poisson actuellement suivi a été supprimé, retour à la vue orbitale
    const sel = cams.selectedFish();
    if (sel && !fishManager.fishes.includes(sel)) {
      cams.deselect();
      ui.setSubjective(null);
    }
  },
  onResetCamera: () => {
    cams.resetOrbit();
    ui.setSubjective(null);
  },
  onFpsToggle: (v) => { showFps = v; },
});

// --- Interactions (souris / tactile / clavier) -------------------
const interactions = createInteractions({
  renderer,
  camera,
  fishManager,
  cameras: cams,
  onSelect: (fish) => { ui.setSubjective(fish.species.name); },
  onDeselect: () => { ui.setSubjective(null); },
});

// --- Boucle ------------------------------------------------------
let simTime = 0;
let last = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let rafId = null;

function frame(now) {
  rafId = requestAnimationFrame(frame);
  const rawDt = Math.min((now - last) / 1000, 0.05);
  last = now;

  // FPS (moyenne glissante sur 0.5 s)
  fpsFrames += 1;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    fps = Math.round(fpsFrames / fpsAccum);
    fpsAccum = 0;
    fpsFrames = 0;
    if (showFps) ui.setFps(fps);
  }

  if (!paused) {
    const dt = rawDt * speed;
    simTime += dt;
    fishManager.update(dt, simTime, speed);
    env.update(dt, simTime);
  }

  cams.update(rawDt);

  renderer.render(scene, camera);
}

rafId = requestAnimationFrame(frame);

// --- Redimensionnement -------------------------------------------
function handleResize() {
  resizeScene(renderer, camera, container);
}
window.addEventListener('resize', handleResize);

// --- Nettoyage ---------------------------------------------------
window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(rafId);
  interactions.dispose();
  cams.dispose();
  ui.dispose();
  fishManager.dispose();
  scene.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    }
  });
  renderer.dispose();
});

// Exposé pour le débogage / tests
window.__aquarium = {
  scene,
  camera,
  renderer,
  fishManager,
  env,
  cams,
  interactions,
  ui,
  get paused() { return paused; },
  get speed() { return speed; },
  get fps() { return fps; },
};

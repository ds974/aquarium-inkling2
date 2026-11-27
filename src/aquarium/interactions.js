import * as THREE from 'three';

/**
 * Interactions : sélection de poissons par raycasting, parallax du pointeur
 * et sortie subjective via Échap.
 *
 * - Un clic (sans drag) sur un poisson → caméra subjective.
 * - Un clic (sans drag) dans le vide alors qu'on est subjectif → retour orbitale.
 * - Survol d'un poisson → curseur pointer.
 * - Déplacement du pointeur → parallax (caméra subjective).
 * - Échap → retour orbitale.
 */
export function createInteractions({ renderer, camera, fishManager, cameras, onSelect, onDeselect }) {
  const container = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downPos = null;
  let downTime = 0;
  let lastHoverCheck = 0;

  function ndcFromEvent(e) {
    const rect = container.getBoundingClientRect();
    ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    return ndc;
  }

  function pickFish(e) {
    const p = ndcFromEvent(e);
    raycaster.setFromCamera(p, camera);
    const groups = fishManager.fishes.map((f) => f.group);
    if (!groups.length) return null;
    const hits = raycaster.intersectObjects(groups, true);
    if (!hits.length) return null;
    const byGroup = new Map(fishManager.fishes.map((f) => [f.group, f]));
    let obj = hits[0].object;
    while (obj) {
      if (byGroup.has(obj)) return byGroup.get(obj);
      obj = obj.parent;
    }
    return null;
  }

  function onPointerDown(e) {
    downPos = { x: e.clientX, y: e.clientY };
    downTime = performance.now();
  }

  function onPointerUp(e) {
    if (!downPos) return;
    const dx = e.clientX - downPos.x;
    const dy = e.clientY - downPos.y;
    const dist = Math.hypot(dx, dy);
    const elapsed = performance.now() - downTime;
    downPos = null;
    // Ignore les drags (orbites) et les clics trop lents
    if (dist > 6 || elapsed > 450) return;
    const fish = pickFish(e);
    if (fish) {
      cameras.select(fish);
      if (onSelect) onSelect(fish);
    } else if (cameras.isSubjective()) {
      cameras.deselect();
      if (onDeselect) onDeselect();
    }
  }

  function onPointerMove(e) {
    const rect = container.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    cameras.setPointer(x, y);
    const now = performance.now();
    if (now - lastHoverCheck > 120) {
      lastHoverCheck = now;
      const fish = pickFish(e);
      container.style.cursor = fish ? 'pointer' : '';
    }
  }

  function onPointerLeave() {
    cameras.setPointer(0, 0);
    container.style.cursor = '';
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && cameras.isSubjective()) {
      cameras.deselect();
      if (onDeselect) onDeselect();
    }
  }

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown);

  return {
    dispose() {
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { INITIAL_CAMERA_POS, INITIAL_CAMERA_TARGET } from './config.js';
import { clamp, lerp, easeInOutCubic } from './utils.js';

const BASE_FOV = 45;
const SUBJECTIVE_FOV = 58;
const TRANSITION_DURATION = 1.5;

const _nose = new THREE.Vector3();
const _fishUp = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _pose = new THREE.Vector3();
const _target = new THREE.Vector3();
const _look = new THREE.Vector3();
const _savedPos = new THREE.Vector3();
const _savedTarget = new THREE.Vector3();
const _fromPos = new THREE.Vector3();
const _fromTarget = new THREE.Vector3();

/**
 * Rig caméra : orbitale (OrbitControls) + subjective première personne.
 *
 * - Mode 'orbit' : OrbitControls actif.
 * - select(fish) : transition douce vers la caméra subjective (~1.5s).
 * - deselect() : transition douce retour vers la vue orbitale sauvegardée.
 * - resetOrbit() : retour instantané (sans animation) à la vue initiale.
 */
export function createCameraRig(renderer, camera, scene, container) {
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 4;
  controls.maxDistance = 60;
  controls.maxPolarAngle = Math.PI * 0.92;
  controls.target.set(INITIAL_CAMERA_TARGET.x, INITIAL_CAMERA_TARGET.y, INITIAL_CAMERA_TARGET.z);
  camera.position.set(INITIAL_CAMERA_POS.x, INITIAL_CAMERA_POS.y, INITIAL_CAMERA_POS.z);
  controls.update();

  const state = {
    mode: 'orbit', // 'orbit' | 'to' | 'subjective' | 'back'
    selected: null,
    transition: 0,
    duration: TRANSITION_DURATION,
    pointer: new THREE.Vector2(0, 0),
    fov: BASE_FOV,
    fovFrom: BASE_FOV,
  };

  function fishVectors(f) {
    _nose.set(0, 0, 1).applyQuaternion(f.group.quaternion);
    _fishUp.set(0, 1, 0).applyQuaternion(f.group.quaternion);
    _right.crossVectors(_fishUp, _nose).normalize();
    _camUp.crossVectors(_nose, _right).normalize();
    return { nose: _nose, right: _right, up: _camUp };
  }

  function setFishVisible(fish, visible) {
    if (!fish) return;
    fish.group.traverse((o) => {
      if (o.isMesh) o.visible = visible;
    });
  }

  function liveSubjectivePose(out) {
    const f = state.selected;
    if (!f) return out.copy(_savedPos);
    const { nose, up } = fishVectors(f);
    const worldHeight = f.species.maxR * f.species.heightScale * f.baseScale;
    const worldLength = f.species.length * f.baseScale;
    // Pose près de la tête (œil) : légèrement en avant et au-dessus du centre
    out.copy(f.group.position)
      .addScaledVector(nose, worldLength * 0.42)
      .addScaledVector(up, worldHeight * 0.18);
    return out;
  }

  function liveLookTarget(out) {
    const f = state.selected;
    if (!f) return out.copy(_savedTarget);
    const { nose } = fishVectors(f);
    const pose = liveSubjectivePose(_pose);
    out.copy(pose).addScaledVector(nose, 10);
    return out;
  }

  function setFov(v) {
    if (Math.abs(state.fov - v) < 0.01) return;
    state.fov = v;
    camera.fov = v;
    camera.updateProjectionMatrix();
  }

  function select(fish) {
    if (!fish) return;
    if (state.mode === 'subjective' && state.selected === fish) return;
    // Restaure la visibilité de l'ancien poisson avant de changer de cible
    if (state.selected && state.selected !== fish) {
      setFishVisible(state.selected, true);
    }
    // Sauvegarde de la vue orbitale (uniquement depuis le mode orbitale)
    if (state.mode === 'orbit') {
      _savedPos.copy(camera.position);
      _savedTarget.copy(controls.target);
    }
    // Capture de la pose de départ AVANT de changer le poisson sélectionné
    _fromPos.copy(camera.position);
    if (state.mode === 'subjective' || state.mode === 'to') {
      _fromTarget.copy(liveLookTarget(_look));
    } else {
      _fromTarget.copy(controls.target);
    }
    state.fovFrom = state.fov;
    // Cache le corps du poisson pour une vue subjective première personne
    setFishVisible(fish, false);
    state.selected = fish;
    state.transition = 0;
    state.duration = TRANSITION_DURATION;
    state.mode = 'to';
    controls.enabled = false;
  }

  function deselect() {
    if (state.mode === 'orbit' || state.mode === 'back') return;
    const wasSubjective = state.mode === 'subjective' || state.mode === 'to';
    if (wasSubjective) {
      _fromTarget.copy(liveLookTarget(_look));
    } else {
      _fromTarget.copy(controls.target);
    }
    _fromPos.copy(camera.position);
    state.fovFrom = state.fov;
    // Restaure la visibilité du poisson
    if (state.selected) setFishVisible(state.selected, true);
    state.selected = null;
    state.transition = 0;
    state.duration = TRANSITION_DURATION;
    state.mode = 'back';
  }

  function resetOrbit() {
    // Restaure la visibilité du poisson si nécessaire
    if (state.selected) setFishVisible(state.selected, true);
    state.selected = null;
    state.mode = 'orbit';
    state.transition = 0;
    controls.enabled = true;
    camera.position.set(INITIAL_CAMERA_POS.x, INITIAL_CAMERA_POS.y, INITIAL_CAMERA_POS.z);
    controls.target.set(INITIAL_CAMERA_TARGET.x, INITIAL_CAMERA_TARGET.y, INITIAL_CAMERA_TARGET.z);
    state.fov = BASE_FOV;
    camera.fov = BASE_FOV;
    camera.updateProjectionMatrix();
    controls.update();
  }

  function setPointer(x, y) {
    state.pointer.set(x, y);
  }

  function update(dt, time) {
    if (state.mode === 'to') {
      state.transition += dt / state.duration;
      const t = easeInOutCubic(clamp(state.transition, 0, 1));
      const pose = liveSubjectivePose(_pose);
      const look = liveLookTarget(_look);
      camera.position.lerpVectors(_fromPos, pose, t);
      _target.lerpVectors(_fromTarget, look, t);
      camera.lookAt(_target);
      setFov(lerp(state.fovFrom, SUBJECTIVE_FOV, t));
      if (state.transition >= 1) state.mode = 'subjective';
    } else if (state.mode === 'subjective') {
      const f = state.selected;
      const pose = liveSubjectivePose(_pose);
      const look = liveLookTarget(_look);
      const { right, up } = fishVectors(f);
      look.addScaledVector(right, state.pointer.x * 1.7);
      look.addScaledVector(up, -state.pointer.y * 1.1);
      camera.position.lerp(pose, 1 - Math.exp(-9 * dt));
      _target.lerp(look, 1 - Math.exp(-9 * dt));
      camera.lookAt(_target);
      setFov(SUBJECTIVE_FOV);
    } else if (state.mode === 'back') {
      state.transition += dt / state.duration;
      const t = easeInOutCubic(clamp(state.transition, 0, 1));
      camera.position.lerpVectors(_fromPos, _savedPos, t);
      _target.lerpVectors(_fromTarget, _savedTarget, t);
      camera.lookAt(_target);
      setFov(lerp(state.fovFrom, BASE_FOV, t));
      if (state.transition >= 1) {
        state.mode = 'orbit';
        controls.enabled = true;
        controls.target.copy(_savedTarget);
        controls.update();
      }
    } else {
      controls.update();
    }
  }

  return {
    controls,
    select,
    deselect,
    resetOrbit,
    setPointer,
    update,
    isSubjective() { return state.mode === 'subjective' || state.mode === 'to'; },
    isTransitioning() { return state.mode === 'to' || state.mode === 'back'; },
    selectedFish() { return state.selected; },
    dispose() { controls.dispose(); },
  };
}


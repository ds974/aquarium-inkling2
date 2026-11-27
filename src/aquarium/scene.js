import * as THREE from 'three';
import { AQUARIUM, INITIAL_CAMERA_POS, INITIAL_CAMERA_TARGET } from './config.js';

// Crée le renderer, la scène, la caméra, les lumières et le décor de fond.
export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1a5a6a, 17, 42);

  // Arrière-plan : sphère dégradée procédurale (aucun asset externe)
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(70, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2e8494) },
        midColor: { value: new THREE.Color(0x1a5a6a) },
        bottomColor: { value: new THREE.Color(0x123e4c) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vPos;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        void main() {
          float h = normalize(vPos).y * 0.5 + 0.5;
          vec3 color = h > 0.5
            ? mix(midColor, topColor, smoothstep(0.5, 1.0, h))
            : mix(bottomColor, midColor, smoothstep(0.0, 0.5, h));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    })
  );
  scene.add(backdrop);

  const camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    200
  );
  camera.position.set(INITIAL_CAMERA_POS.x, INITIAL_CAMERA_POS.y, INITIAL_CAMERA_POS.z);

  // Lumière ambiante / hémisphérique
  const hemi = new THREE.HemisphereLight(0x9fd8e8, 0x2a1e12, 0.75);
  scene.add(hemi);

  // Lumière directionnelle principale (soleil sous-marin) avec ombres
  const sun = new THREE.DirectionalLight(0xeaf6ff, 2.4);
  sun.position.set(6, 16, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  // Point lumineux chaud en profondeur (accent)
  const accent = new THREE.PointLight(0x3fd0c0, 45, 26, 1.8);
  accent.position.set(-3.5, 5.5, -2);
  scene.add(accent);

  const warm = new THREE.PointLight(0xffc27a, 18, 20, 2.0);
  warm.position.set(4.5, 2.2, 2.5);
  scene.add(warm);

  return { renderer, scene, camera, container };
}

export function resizeScene(renderer, camera, container) {
  const w = container.clientWidth;
  const h = container.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

export { AQUARIUM };

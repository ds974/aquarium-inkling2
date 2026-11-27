// Dimensions du réservoir (unités 3D)
export const AQUARIUM = {
  width: 14,   // x (gauche/droite)
  height: 8,   // y (haut/bas)
  depth: 9,    // z (avant/arrière)
};

// Conteneur intérieur dans lequel les poissons peuvent nager
export const BOUNDS = {
  minX: -AQUARIUM.width / 2 + 0.85,
  maxX: AQUARIUM.width / 2 - 0.85,
  minY: 0.65,
  maxY: AQUARIUM.height - 0.75,
  minZ: -AQUARIUM.depth / 2 + 0.85,
  maxZ: AQUARIUM.depth / 2 - 0.85,
};

export const DEFAULT_FISH_COUNT = 18;
export const MIN_FISH = 5;
export const MAX_FISH = 30;

export const INITIAL_CAMERA_POS = { x: 14.5, y: 9.5, z: 16.5 };
export const INITIAL_CAMERA_TARGET = { x: 0, y: 3.3, z: 0 };

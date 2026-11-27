import * as THREE from 'three';
import { AQUARIUM } from './config.js';

/* ===============================================================
   Aquatic veil — profondeur dépendante du volume d'eau traversé

   Applique un voile progressif aux matériaux : au-delà d'une certaine
   épaisseur d'eau traversée entre la caméra et la surface, la couleur
   est désaturée, le contraste réduit et une teinte cyan-turquoise
   est ajoutée. Les poissons proches du verre restent vifs.

   Le "chord" (distance traversée dans le volume d'eau) est calculé
   dans le vertex shader via un test de slabs entre la caméra et le
   vertex, donc il dépend de la direction de la caméra et de la position
   de chaque surface — pas seulement de la distance caméra→cible.
   =============================================================== */

export const VEIL_BOX_MIN = new THREE.Vector3(-AQUARIUM.width / 2, 0, -AQUARIUM.depth / 2);
export const VEIL_BOX_MAX = new THREE.Vector3(AQUARIUM.width / 2, AQUARIUM.height, AQUARIUM.depth / 2);

export const VEIL_DEFAULTS = {
  // Épaisseur d'eau (en unités 3D) sous laquelle le voile reste nul
  startChord: 3.5,
  // Épaisseur d'eau (en unités 3D) pour laquelle le voile est saturé
  maxChord: 11.0,
  // Teinte cyan-turquoise du voile (sRGB, convertie en linéaire)
  color: 0x2f7f92,
  // Force globale (1 = plein effet)
  strength: 1.0,
};

const VERTEX_CHORD_SNIPPET = `
         {
           vec4 veilWorldPos = vec4( transformed, 1.0 );
           #ifdef USE_INSTANCING
             veilWorldPos = instanceMatrix * veilWorldPos;
           #endif
           veilWorldPos = modelMatrix * veilWorldPos;
           vec3 veilRo = cameraPosition;
           vec3 veilRd = veilWorldPos.xyz - veilRo;
           float veilDist = length( veilRd );
           float chord = 0.0;
           if ( veilDist > 1e-5 ) {
             veilRd /= veilDist;
             float tNear = 0.0;
             float tFar = veilDist;
             if ( abs( veilRd.x ) > 1e-5 ) {
               float ta = ( veilBoxMin.x - veilRo.x ) / veilRd.x;
               float tb = ( veilBoxMax.x - veilRo.x ) / veilRd.x;
               tNear = max( tNear, min( ta, tb ) );
               tFar = min( tFar, max( ta, tb ) );
             } else if ( veilRo.x < veilBoxMin.x || veilRo.x > veilBoxMax.x ) {
               tFar = 0.0;
             }
             if ( abs( veilRd.y ) > 1e-5 ) {
               float ta = ( veilBoxMin.y - veilRo.y ) / veilRd.y;
               float tb = ( veilBoxMax.y - veilRo.y ) / veilRd.y;
               tNear = max( tNear, min( ta, tb ) );
               tFar = min( tFar, max( ta, tb ) );
             } else if ( veilRo.y < veilBoxMin.y || veilRo.y > veilBoxMax.y ) {
               tFar = 0.0;
             }
             if ( abs( veilRd.z ) > 1e-5 ) {
               float ta = ( veilBoxMin.z - veilRo.z ) / veilRd.z;
               float tb = ( veilBoxMax.z - veilRo.z ) / veilRd.z;
               tNear = max( tNear, min( ta, tb ) );
               tFar = min( tFar, max( ta, tb ) );
             } else if ( veilRo.z < veilBoxMin.z || veilRo.z > veilBoxMax.z ) {
               tFar = 0.0;
             }
             chord = clamp( tFar - tNear, 0.0, veilDist );
           }
           vVeilChord = chord;
         }`;

const FRAGMENT_VEIL_SNIPPET = `
         {
           float veilT = clamp( ( vVeilChord - veilStart ) / ( veilMax - veilStart ), 0.0, 1.0 );
           veilT = veilT * veilT * ( 3.0 - 2.0 * veilT );
           float veilLum = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
           gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( veilLum ), 0.62 * veilT * veilStrength );
           gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( mix( veilLum, 0.30, 0.55 ) ), 0.42 * veilT * veilStrength );
           gl_FragColor.rgb = mix( gl_FragColor.rgb, veilColor, 0.62 * veilT * veilStrength );
         }`;

/**
 * Patche un matériau pour lui ajouter le voile aquatique.
 * Retourne le matériau inchangé (le patch est appliqué en place).
 */
export function applyWaterVeil(material, opts = {}) {
  const boxMin = opts.boxMin ?? VEIL_BOX_MIN;
  const boxMax = opts.boxMax ?? VEIL_BOX_MAX;
  const veilStart = opts.startChord ?? VEIL_DEFAULTS.startChord;
  const veilMax = opts.maxChord ?? VEIL_DEFAULTS.maxChord;
  const veilColor = new THREE.Color(opts.color ?? VEIL_DEFAULTS.color);
  const veilStrength = opts.strength ?? VEIL_DEFAULTS.strength;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.veilBoxMin = { value: boxMin };
    shader.uniforms.veilBoxMax = { value: boxMax };
    shader.uniforms.veilStart = { value: veilStart };
    shader.uniforms.veilMax = { value: veilMax };
    shader.uniforms.veilColor = { value: veilColor };
    shader.uniforms.veilStrength = { value: veilStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <fog_pars_vertex>',
        `#include <fog_pars_vertex>
         varying float vVeilChord;
         uniform vec3 veilBoxMin;
         uniform vec3 veilBoxMax;`
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
${VERTEX_CHORD_SNIPPET}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>
         varying float vVeilChord;
         uniform float veilMax;
         uniform float veilStart;
         uniform vec3 veilColor;
         uniform float veilStrength;`
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
${FRAGMENT_VEIL_SNIPPET}`
      );
  };

  return material;
}

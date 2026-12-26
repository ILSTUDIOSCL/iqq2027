import * as THREE from 'three';
import { SUN_AZ } from './geography';

/** Uniformes globales compartidos por cielo, océano, arena, luces y ventanas. */
export const MAX_FLASHES = 5;
export const U = {
  uTime: { value: 0 },
  /** 0 = atardecer dorado, 1 = noche cerrada. */
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(SUN_AZ[0], 0.075, SUN_AZ[1]).normalize() },
  /** reflejo planar del entorno (WaterReflection) */
  tMirror: { value: null as THREE.Texture | null },
  uMirror: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
  /** tamaño de las chispas según la altura del lienzo donde se dibujan */
  uPointScale: { value: 1 },
  uFlashPos: { value: Array.from({ length: MAX_FLASHES }, () => new THREE.Vector3(0, 60, -200)) },
  uFlashCol: { value: Array.from({ length: MAX_FLASHES }, () => new THREE.Vector3()) },
};

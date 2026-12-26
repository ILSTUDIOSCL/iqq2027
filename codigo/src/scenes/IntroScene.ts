import * as THREE from 'three';
import { SPAWN } from '../world/geography';

/** Encuadres de la portada y del plano de transición hasta la cámara de juego. */
export interface Shot { p: THREE.Vector3; l: THREE.Vector3 }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const [sx, sz] = SPAWN;

/** Portada: la esquina completa, con palmeras, arena, Chiringuito, península y sol. */
export function introShot(t: number, portrait: boolean, out: Shot) {
  const a = Math.sin(t * 0.07), b = Math.cos(t * 0.05);
  if (portrait) { out.p.set(24 + a * 1.6, 5.2 + b * 0.3, -1 + a * 1.2); const q = 0.5 - 0.5 * Math.cos(Math.max(0, t - 9) * 0.13); out.l.set(-40 - 4 * q, 6.5, -24 + 36 * q); } // en vertical recorre despacio del sol al Chiringuito
  else { out.p.set(29 + a * 2, 6.6 + b * 0.4, 6 + a * 1.5); out.l.set(-34, 4.2, -14); }
  return out;
}

export const OPENING = 7.2;
const keys: { t: number; p: THREE.Vector3; l: THREE.Vector3 }[] = [
  { t: 0.36, p: V(sx - 5.9, 2.0, sz + 1.9), l: V(sx + 1.2, 1.75, sz - 0.2) },    // de frente, con el casino a la espalda
  { t: 0.58, p: V(sx - 4.0, 1.65, sz + 1.5), l: V(sx + 0.8, 1.5, sz) },
  { t: 0.8, p: V(sx + 1.0, 2.1, sz + 4.6), l: V(sx, 1.4, sz) },             // los rodea
];
const e = (x: number) => x * x * (3 - 2 * x);
export function openingShot(u: number, from: Shot, to: Shot, out: Shot) {
  const k = [{ t: 0, ...from }, ...keys, { t: 1, ...to }]; let i = 0; while (i < k.length - 2 && u > k[i + 1].t) i++;
  const w = e(THREE.MathUtils.clamp((u - k[i].t) / (k[i + 1].t - k[i].t), 0, 1)); out.p.lerpVectors(k[i].p, k[i + 1].p, w); out.l.lerpVectors(k[i].l, k[i + 1].l, w); return out;
}

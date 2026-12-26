import * as THREE from 'three';
import { COAST, LAND, type V2 } from './geography';

/** Utilidades geométricas 2D y campo de distancia a la costa (compartido por arena y océano). */
export function insidePolygon(x: number, z: number, poly: readonly V2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function distanceToPolyline(x: number, z: number, line: readonly V2[], closed = false) {
  let best = Infinity, bx = 0, bz = 0;
  const n = closed ? line.length : line.length - 1;
  for (let i = 0; i < n; i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const px = a[0] + dx * t, pz = a[1] + dz * t;
    const d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < best) { best = d; bx = px; bz = pz; }
  }
  return { d: Math.sqrt(best), x: bx, z: bz };
}

/** Costa suavizada (Chaikin) para que la orilla no se vea poligonal. */
export function smooth(line: readonly V2[], passes: number, closed = false): V2[] {
  let pts = line.slice();
  for (let k = 0; k < passes; k++) {
    const out: V2[] = closed ? [] : [pts[0]];
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

const coastSmooth = smooth(COAST, 2);
const landSmooth: V2[] = [...coastSmooth, ...LAND.slice(COAST.length)];

/** Distancia con signo a la costa: positiva en tierra, negativa en el mar. */
export function shoreDistance(x: number, z: number) {
  const d = distanceToPolyline(x, z, coastSmooth).d;
  return insidePolygon(x, z, landSmooth) ? d : -d;
}

export interface SdfMap { texture: THREE.DataTexture; min: THREE.Vector2; size: THREE.Vector2; sample(x: number, z: number): number }

function bake(minX: number, minZ: number, sx: number, sz: number, n: number): SdfMap {
  const data = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = shoreDistance(minX + ((i + 0.5) / n) * sx, minZ + ((j + 0.5) / n) * sz);
  const half = new Uint16Array(n * n);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  // Half-float con filtrado lineal: compatible con todos los móviles WebGL2.
  const texture = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return {
    texture, min: new THREE.Vector2(minX, minZ), size: new THREE.Vector2(sx, sz),
    sample(x, z) {
      const u = ((x - minX) / sx) * n - 0.5, v = ((z - minZ) / sz) * n - 0.5;
      const i = Math.floor(u), j = Math.floor(v);
      if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return shoreDistance(x, z);
      const fu = u - i, fv = v - j, k = j * n + i;
      return (data[k] * (1 - fu) + data[k + 1] * fu) * (1 - fv) + (data[k + n] * (1 - fu) + data[k + n + 1] * fu) * fv;
    },
  };
}

export const NEAR = { x: -75, z: -105, w: 170, d: 170 };
export const nearSdf = bake(NEAR.x, NEAR.z, NEAR.w, NEAR.d, 256);
export const farSdf = bake(-560, -960, 1200, 1200, 200);

const noise = (x: number, z: number) =>
  Math.sin(x * 0.35 + z * 0.21) * 0.5 + Math.sin(x * 0.13 - z * 0.42 + 1.7) * 0.5 + Math.sin(x * 0.9 + 2.1) * Math.sin(z * 0.8) * 0.25;

/** Altura de la arena. La usan la malla, los personajes y los objetos, así nada flota. */
export function sandHeight(x: number, z: number) {
  const d = nearSdf.sample(x, z);
  if (d < 0) return Math.max(-3, d * 0.085);
  const slope = d < 9 ? d * 0.062 : 0.558 + (d - 9) * 0.018;
  return Math.min(slope, 1.25) + noise(x, z) * 0.045 * Math.min(1, d / 6);
}

/** divisiones de la malla de arena según la calidad */
export const sandGrid = (detail: number) => (detail > 1 ? 170 : 120);
/** Altura de la arena tal como se dibuja (triángulos de la malla). Para lo que se apoya al ras, como los pétalos. */
export function drawnHeight(x: number, z: number, detail: number) {
  const n = sandGrid(detail), w = (NEAR.w - 4) / n, d = (NEAR.d - 4) / n, u = (x - NEAR.x - 2) / w, v = (z - NEAR.z - 2) / d, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const at = (a: number, b: number) => sandHeight(NEAR.x + 2 + (i + a) * w, NEAR.z + 2 + (j + b) * d);
  return fu + fv <= 1 ? at(0, 0) + (at(1, 0) - at(0, 0)) * fu + (at(0, 1) - at(0, 0)) * fv : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - fu) + (at(1, 0) - at(1, 1)) * (1 - fv);
}

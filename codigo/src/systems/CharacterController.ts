import * as THREE from 'three';
import { PLAY_AREA } from '../world/geography';
import { COLLIDERS, type Circle } from '../world/layout';
import { distanceToPolyline, insidePolygon, sandHeight } from '../world/sdf';
import { OCTAGON, OCTAGON_R } from '../world/geography';
import type { Actor } from './runtime';

export const WALK = 1.5, RUN = 3.7;

/** Altura del suelo pisable (arena o tarima del mirador). */
export function groundAt(x: number, z: number) {
  const h = sandHeight(x, z), d = Math.hypot(x - OCTAGON[0], z - OCTAGON[1]);
  const deck = sandHeight(OCTAGON[0], OCTAGON[1]) + 0.16;
  return d < OCTAGON_R + 0.5 ? THREE.MathUtils.lerp(deck, h, THREE.MathUtils.smoothstep(d, OCTAGON_R - 0.25, OCTAGON_R + 0.5)) : h;
}

/** Mantiene la posición dentro de la arena y fuera de los objetos. */
export function constrain(p: THREE.Vector3, extra: Circle[] = [], radius = 0.28) {
  for (let k = 0; k < 2; k++) for (const list of [COLLIDERS, extra]) for (const c of list) {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + radius;
    if (d < m && d > 1e-4) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; }
  }
  if (!insidePolygon(p.x, p.z, PLAY_AREA)) { const q = distanceToPolyline(p.x, p.z, PLAY_AREA, true); p.x = q.x; p.z = q.z; }
  return p;
}

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Giro amortiguado que nunca da la vuelta larga. */
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + wrap(b - a) * (1 - Math.exp(-k * dt));

const vel = new THREE.Vector3();
export class CharacterController {
  private v = new THREE.Vector3();
  reset() { this.v.set(0, 0, 0); }
  /** `ix, iy` en −1..1 relativos a la cámara; devuelve si se está moviendo. */
  update(a: Actor, ix: number, iy: number, run: boolean, camYaw: number, dt: number, partner?: Circle) {
    const m = Math.min(1, Math.hypot(ix, iy)), max = run ? RUN : WALK;
    if (m > 0.08) {
      const ang = Math.atan2(-ix, iy) + camYaw, s = max * (run ? 1 : Math.max(0.45, m));
      vel.set(Math.sin(ang) * s, 0, Math.cos(ang) * s);
    } else vel.set(0, 0, 0);
    this.v.lerp(vel, 1 - Math.exp(-(m > 0.08 ? 7 : 11) * dt));
    const ox = a.pos.x, oz = a.pos.z;
    a.pos.addScaledVector(this.v, dt); constrain(a.pos, partner ? [partner] : []);
    const moved = Math.hypot(a.pos.x - ox, a.pos.z - oz) / Math.max(dt, 1e-3);
    a.speed += (moved - a.speed) * (1 - Math.exp(-12 * dt)); if (a.speed < 0.03) a.speed = 0;
    if (this.v.lengthSq() > 0.04) a.yaw = dampAngle(a.yaw, Math.atan2(this.v.x, this.v.z), 9, dt);
    a.pos.y = groundAt(a.pos.x, a.pos.z);
    return m > 0.08;
  }
}

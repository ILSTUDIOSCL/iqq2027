import * as THREE from 'three';
import { COLLIDERS } from '../world/layout';
import { constrain, dampAngle, groundAt, RUN, wrap } from './CharacterController';
import type { Actor } from './runtime';

const slot = new THREE.Vector3(), want = new THREE.Vector3(), away = new THREE.Vector3();

/**
 * Acompañante: camina al costado, un poco atrás; se adelanta o frena con suavidad, rodea los objetos
 * y, cuando la pareja se detiene, se gira a mirarla.
 */
export class CompanionController {
  private v = new THREE.Vector3(); private side = 1; private rest = 0; private following = false; private swap = 0;
  reset(side = 1) { this.v.set(0, 0, 0); this.side = side; this.rest = 0; this.following = false; }
  get sideSign() { return this.side; }

  update(me: Actor, lead: Actor, holding: boolean, dt: number) {
    const fx = Math.sin(lead.yaw), fz = Math.cos(lead.yaw), rx = -fz, rz = fx; // derecha del líder
    // elige el costado donde ya está, con histéresis para no cruzarse
    const lateral = (me.pos.x - lead.pos.x) * rx + (me.pos.z - lead.pos.z) * rz;
    this.swap = lateral * this.side < -0.35 && !holding ? this.swap + dt : 0; if (this.swap > 0.7) { this.side *= -1; this.swap = 0; }
    const gap = holding ? 0.62 : 0.98, back = holding ? 0.02 : lead.speed > 2.4 ? 0.55 : 0.22;
    slot.set(lead.pos.x + rx * gap * this.side - fx * back, 0, lead.pos.z + rz * gap * this.side - fz * back); constrain(slot);
    const dx = slot.x - me.pos.x, dz = slot.z - me.pos.z, dist = Math.hypot(dx, dz), sep = Math.hypot(me.pos.x - lead.pos.x, me.pos.z - lead.pos.z), moving = lead.speed > 0.15;
    this.rest = moving ? 0 : this.rest + dt;
    if (moving || dist > 1.5 || holding) this.following = true; else if (dist < 0.3 || (this.rest > 0.25 && sep < 1.5)) this.following = false;

    if (this.following && dist > 0.02) {
      const top = Math.max(lead.speed * 1.35 + 0.35, holding ? 3 : 1.35), s = Math.min(top, RUN * 1.18, dist * (holding ? 7 : 2.4) + lead.speed * (dist < 0.6 ? 0.85 : 0.5));
      want.set((dx / dist) * s, 0, (dz / dist) * s);
      if (dist < 0.6 && moving) want.lerp(slot.set(fx * lead.speed, 0, fz * lead.speed), 1 - dist / 0.6);
      // rodeo anticipado de obstáculos
      if (!holding) for (const c of COLLIDERS) { const ox = me.pos.x - c.x, oz = me.pos.z - c.z, d = Math.hypot(ox, oz), R = c.r + 1.0; if (d < R && d > 0.01) { away.set(ox / d, 0, oz / d); const into = -(want.x * away.x + want.z * away.z); if (into > 0) { const tx = -away.z, tz = away.x, sg = Math.sign(want.x * tx + want.z * tz) || 1; want.addScaledVector(away, into * (1 - (d - c.r) / 1.0)); want.x += tx * sg * into * 0.7; want.z += tz * sg * into * 0.7; } } }
    } else want.set(0, 0, 0);
    this.v.lerp(want, 1 - Math.exp(-(holding ? 14 : 5.5) * dt));
    const px = me.pos.x, pz = me.pos.z; me.pos.addScaledVector(this.v, dt); constrain(me.pos, [{ x: lead.pos.x, z: lead.pos.z, r: holding ? 0.14 : 0.3 }]);
    const moved = Math.hypot(me.pos.x - px, me.pos.z - pz) / Math.max(dt, 1e-3); me.speed += (moved - me.speed) * (1 - Math.exp(-9 * dt)); if (me.speed < 0.04) me.speed = 0;

    if (holding && moving) me.yaw = dampAngle(me.yaw, lead.yaw, 8, dt);
    else if (this.v.length() > 0.35) me.yaw = dampAngle(me.yaw, Math.atan2(this.v.x, this.v.z), 7, dt);
    else if (this.rest > 0.35 && !holding) { const t = Math.atan2(lead.pos.x - me.pos.x, lead.pos.z - me.pos.z); if (Math.abs(wrap(t - me.yaw)) > 0.12) me.yaw = dampAngle(me.yaw, t, 2.6, dt); }
    me.pos.y = groundAt(me.pos.x, me.pos.z);
  }
}

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { finalShift, finalShot, SEA_YAW } from '../../scenes/FinalScene';
import { introShot, OPENING, openingShot, type Shot } from '../../scenes/IntroScene';
import { useGame, game, type Phase } from '../../store/gameStore';
import { dampAngle, groundAt } from '../../systems/CharacterController';
import { runtime } from '../../systems/runtime';
import { SEA_DIR, SPECIAL } from '../../world/geography';

const shot = (): Shot => ({ p: new THREE.Vector3(), l: new THREE.Vector3() });

/** Una sola cámara para todo el juego: cada fase entrega un encuadre y aquí se funden sin cortes. */
export function CameraRig() {
  const { camera, size } = useThree(), s = useRef({ cur: shot(), out: shot(), from: shot(), third: shot(), t: 0, phase: 'loading' as Phase, blend: 1, sx: 0, sy: 0, run: 0, pivot: new THREE.Vector3(), init: false });
  useFrame(() => {
    const dt = runtime.dt, st = s.current, cam = camera as THREE.PerspectiveCamera, portrait = size.width / size.height < 0.85, g = game(), me = runtime.actors[g.me], other = runtime.actors[g.me === 'el' ? 'ella' : 'el'];
    if (st.phase !== g.phase || st.run !== g.run) { st.from.p.copy(st.cur.p); st.from.l.copy(st.cur.l); st.t = 0; st.blend = 0; st.phase = g.phase; st.run = g.run; if (g.phase === 'explore') { st.pivot.set(0, -99, 0); } }
    st.t += dt;
    // cámara en tercera persona
    runtime.camIdle += dt;
    if (g.phase === 'explore' && !g.gazing && runtime.camIdle > 1.6 && me.speed > 0.6) { const diff = Math.abs(Math.atan2(Math.sin(me.yaw - runtime.camYaw), Math.cos(me.yaw - runtime.camYaw))); if (diff < 2.3) runtime.camYaw = dampAngle(runtime.camYaw, me.yaw, 0.55, dt); }
    const px = me.pos.x * 0.72 + other.pos.x * 0.28, pz = me.pos.z * 0.72 + other.pos.z * 0.28, py = me.pos.y + 1.28;
    if (st.pivot.y < -50) st.pivot.set(px, py, pz); const k = 1 - Math.exp(-9 * dt); st.pivot.x += (px - st.pivot.x) * k; st.pivot.y += (py - st.pivot.y) * k; st.pivot.z += (pz - st.pivot.z) * k;
    const d = runtime.camDist * (portrait ? 1.12 : 1), cp = Math.cos(runtime.camPitch), sp = Math.sin(runtime.camPitch), fx = Math.sin(runtime.camYaw), fz = Math.cos(runtime.camYaw);
    st.third.p.set(st.pivot.x - fx * cp * d, st.pivot.y + sp * d + 0.25, st.pivot.z - fz * cp * d); st.third.p.y = Math.max(st.third.p.y, groundAt(st.third.p.x, st.third.p.z) + 0.55, 0.7); st.third.l.set(st.pivot.x + fx * 1.6, st.pivot.y + 0.32, st.pivot.z + fz * 1.6);

    const o = st.out; let ease = 1.6;
    if (g.phase === 'loading' || g.phase === 'intro') { introShot(st.t + 4, portrait, o); ease = 0; }
    else if (g.phase === 'opening') { openingShot(Math.min(1, st.t / OPENING), st.from, st.third, o); ease = 0; if (st.t >= OPENING) game().set({ phase: 'explore' }); }
    else if (g.phase === 'explore') {
      if (g.gazing) { const back = 6.4; o.p.set(px - SEA_DIR[0] * back - 1.6, me.pos.y + 2.5, pz - SEA_DIR[1] * back + 1.6); o.l.set(px + SEA_DIR[0] * 30, 2.4, pz + SEA_DIR[1] * 30); } else { o.p.copy(st.third.p); o.l.copy(st.third.l); }
      ease = 1.1;
    } else if (g.phase === 'special') { const a = SEA_YAW + Math.PI + 0.16, r = portrait ? 6.6 : 5.4, y = groundAt(SPECIAL[0], SPECIAL[1]); o.p.set(SPECIAL[0] + Math.sin(a) * r, y + 2.0, SPECIAL[1] + Math.cos(a) * r); o.l.set(SPECIAL[0] - Math.sin(a) * 18, y + (portrait ? 0.6 : 1.4), SPECIAL[1] - Math.cos(a) * 18); ease = 2.6; runtime.camYaw = SEA_YAW; }
    else { finalShot(portrait, st.from, o); ease = 0; }

    // funde al cambiar entre exploración, mirador y punto especial
    if (g.gazing !== !!(st as { gz?: boolean }).gz) { (st as { gz?: boolean }).gz = g.gazing; st.from.p.copy(st.cur.p); st.from.l.copy(st.cur.l); st.blend = 0; ease = 2; (st as { ez?: number }).ez = 2; }
    if (ease > 0) { st.blend = Math.min(1, st.blend + dt / ease); const e = st.blend * st.blend * (3 - 2 * st.blend); st.cur.p.lerpVectors(st.from.p, o.p, e); st.cur.l.lerpVectors(st.from.l, o.l, e); } else { st.cur.p.copy(o.p); st.cur.l.copy(o.l); }

    const n = runtime.finalTime; // respiración de cámara en mano, muy leve
    cam.position.copy(st.cur.p); cam.position.y += Math.sin(n * 0.7 + st.t * 0.6) * 0.012; cam.lookAt(st.cur.l);
    if (import.meta.env.DEV) { const o = (window as unknown as { ancCam?: number[] }).ancCam; if (o) { cam.position.set(o[0], o[1], o[2]); cam.lookAt(o[3], o[4], o[5]); } }
    const fov = portrait ? (g.phase === 'final' ? 60 : 58) : g.phase === 'final' && runtime.finalTime > 30 ? 49 : 44; const sh = g.phase === 'final' ? finalShift(portrait) : { x: 0, y: g.phase === 'intro' || g.phase === 'loading' ? (portrait ? 0.0 : 0) : 0 }, ks = 1 - Math.exp(-3 * dt);
    st.sx += (sh.x - st.sx) * ks; st.sy += (sh.y - st.sy) * ks; if (Math.abs(cam.fov - fov) > 0.01) cam.fov += (fov - cam.fov) * (st.init ? 1 - Math.exp(-2.5 * dt) : 1); st.init = true;
    cam.aspect = size.width / size.height; cam.setViewOffset(size.width, size.height, st.sx * size.width, st.sy * size.height, size.width, size.height); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }, -1);
  useGame((x) => x.phase); return null;
}

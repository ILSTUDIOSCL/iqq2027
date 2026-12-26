import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import elUrl from '../assets/models/el.glb?url';
import ellaUrl from '../assets/models/ella.glb?url';
import { U } from '../world/uniforms';
import { BodyShape } from './BodyShape';
import type { Who } from './runtime';

/**
 * Esqueleto de un personaje: mezcla los clips del GLB (idle / walk / run) y encima aplica capas
 * procedurales: respiración, mirada, parpadeo, vaivén del cabello y brazos con cinemática inversa
 * (tomarse de las manos, abrazo, beso y abrazo de costado frente al mar).
 */
export interface RigConfig {
  url: string;
  /** estatura del modelo en metros */
  height: number;
  /** m/s a los que el pie no patina en cada clip */
  walkSpeed: number; runSpeed: number;
  /** ojos en la pose de enlace: [x, y, semiancho, semialto] */
  eyes: [number, number, number, number][];
  skin: string;
  /** segundo de la animación de reposo que se usa como postura quieta */
  still: number;
}
export const RIGS: Record<Who, RigConfig> = {
  el: { url: elUrl, height: 1.78, walkSpeed: 1.2, runSpeed: 3.3, eyes: [[-0.0468, 1.6, 0.0255, 0.0148], [0.0477, 1.6, 0.0255, 0.0148]], skin: '#f3b494', still: 0 },
  ella: { url: ellaUrl, height: 1.65, walkSpeed: 1.17, runSpeed: 3.3, eyes: [[-0.0504, 1.4975, 0.0285, 0.0178], [0.0464, 1.4975, 0.0285, 0.0178]], skin: '#f8b9a2', still: 0 },
};

/**
 * Repara una animación. Los clips traen cuadros sueltos defectuosos (la cadera se corre varios centímetros y vuelve al
 * cuadro siguiente): se veían como un tirón en cada repetición. Esos cuadros se rehacen con sus vecinos, y si el final no
 * calza con el comienzo, la diferencia se reparte a lo largo del clip.
 */
function sealLoop(src: THREE.AnimationClip) {
  const clip = src.clone(), a = new THREE.Quaternion(), b = new THREE.Quaternion(), d = new THREE.Quaternion(), id = new THREE.Quaternion();
  for (const t of clip.tracks) {
    const v = t.values, n = t.times.length, S = v.length / n, T = t.times[n - 1] || 1; if (n < 5) continue;
    { // cuadros defectuosos: se apartan de la línea entre sus vecinos mucho más que el resto
      const off = (i: number) => { if (S === 4) { a.fromArray(v, (i - 1) * 4); b.fromArray(v, (i + 1) * 4); return a.slerp(b, 0.5).angleTo(d.fromArray(v, i * 4)); } let q = 0; for (let k = 0; k < S; k++) q += ((v[(i - 1) * S + k] + v[(i + 1) * S + k]) / 2 - v[i * S + k]) ** 2; return Math.sqrt(q); };
      for (let pass = 0; pass < 3; pass++) { const e = Array.from({ length: n - 2 }, (_, i) => off(i + 1)), mid = [...e].sort((x, y) => x - y)[e.length >> 1], w = e.indexOf(Math.max(...e)) + 1; if (e[w - 1] < Math.max(mid * 6, S === 4 ? 0.05 : 0.6)) break;
        if (S === 4) a.fromArray(v, (w - 1) * 4).slerp(b.fromArray(v, (w + 1) * 4), 0.5).toArray(v, w * 4); else for (let k = 0; k < S; k++) v[w * S + k] = (v[(w - 1) * S + k] + v[(w + 1) * S + k]) / 2; }
    }
    const ease = (i: number) => { const u = t.times[i] / T; return u * u * (3 - 2 * u); };
    if (S === 4) { a.fromArray(v, 0); b.fromArray(v, (n - 1) * 4); if (a.dot(b) < 0) b.set(-b.x, -b.y, -b.z, -b.w); d.copy(a).multiply(b.invert()); for (let i = 0; i < n; i++) b.fromArray(v, i * 4).premultiply(new THREE.Quaternion().slerpQuaternions(id, d, ease(i))).toArray(v, i * 4); }
    else for (let k = 0; k < S; k++) { const gap = v[k] - v[(n - 1) * S + k]; for (let i = 0; i < n; i++) v[i * S + k] += gap * ease(i); }
  }
  return clip;
}

const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), K = new THREE.Vector3(), D = new THREE.Vector3(), PO = new THREE.Vector3();

type Bend = [number, number, number];
const FINGERS = ['HandFingers', 'HandTips', 'HandThumb'] as const, RELAXED: Bend = [0.2, 0.22, 0], REACH: Bend[] = [[-0.35, 0.6, 0], [-0.12, 0.45, 0], [-0.6, 0.15, 0]];

export class CharacterRig {
  readonly root: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private act: Record<'idle' | 'walk' | 'run', THREE.AnimationAction>;
  private bones: Record<string, THREE.Bone> = {};
  /** Pose pura del clip. El mezclador de three no reescribe un hueso si su valor no cambió, así que hay que
   *  devolverla antes de cada cuadro o las capas procedurales se acumularían. */
  private rest: { b: THREE.Bone; q: THREE.Quaternion; p: THREE.Vector3 }[] = [];
  /** Postura quieta de los momentos de a dos: siempre la misma, para que el contacto entre ambos sea exacto. */
  private still: { q: THREE.Quaternion; p: THREE.Vector3 }[] = [];
  shape!: BodyShape;
  private u = { uBlink: { value: 0 }, uSway: { value: new THREE.Vector3() }, uTime: U.uTime, uNight: U.uNight };
  private blinkAt = 1 + Math.random() * 3; private t = Math.random() * 9; private headYaw = 0; private headPitch = 0; private swayV = new THREE.Vector3(); private lastPos = new THREE.Vector3(); private lastYaw = 0;
  /** 0..1 mantiene los ojos cerrados (beso) */
  closeEyes = 0;

  constructor(readonly who: Who, gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }, shadows: boolean) {
    this.root = clone(gltf.scene); const cfg = RIGS[who];
    this.root.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone;
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) { m.castShadow = shadows; m.receiveShadow = shadows; m.frustumCulled = false; m.material = this.skinMaterial(m.material as THREE.MeshStandardMaterial, cfg, m.geometry); }
    });
    this.rest = Object.values(this.bones).map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }));
    this.mixer = new THREE.AnimationMixer(this.root);
    const clip = (n: string) => { const c = gltf.animations.find((a) => a.name === n); if (!c) throw new Error(`Falta la animación «${n}» en el modelo de «${who}»`); return this.mixer.clipAction(sealLoop(c)); };
    this.act = { idle: clip('idle'), walk: clip('walk'), run: clip('run') };
    this.measureHands();
    Object.values(this.act).forEach((a) => { a.play(); a.setEffectiveWeight(0); }); this.act.idle.setEffectiveWeight(1);
    this.act.idle.time = cfg.still; this.mixer.update(0); this.still = this.rest.map(({ b }) => ({ q: b.quaternion.clone(), p: b.position.clone() })); this.root.updateMatrixWorld(true); this.facePalms();
    { const meshes: THREE.SkinnedMesh[] = []; this.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); }); this.shape = new BodyShape(meshes, this.bones); }
    this.act.idle.time = Math.random() * 4;
  }

  private skinMaterial(src: THREE.MeshStandardMaterial, cfg: RigConfig, geo: THREE.BufferGeometry) {
    // el GLB viene cuantizado: esta escala devuelve la posición de enlace a metros
    geo.computeBoundingBox(); const bb = geo.boundingBox!, k = cfg.height / (bb.max.y - bb.min.y), mid = bb.getCenter(new THREE.Vector3()), uQ = { value: new THREE.Vector4(mid.x, bb.min.y, mid.z, k) };
    const m = src.clone(); m.roughness = 0.78; m.metalness = 0; if (m.map) { m.map.anisotropy = 8; }
    const e = cfg.eyes.map((v) => `vec4(${v.map((x) => x.toFixed(4)).join(',')})`), sk = new THREE.Color(cfg.skin);
    m.customProgramCacheKey = () => `rig-${this.who}`; // cada personaje compila su propio sombreador
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { uQ });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _hair; uniform float uTime; uniform vec3 uSway; uniform vec4 uQ; varying vec3 vBind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vBind = (position - uQ.xyz) * uQ.w;
          float hw = _hair / uQ.w; transformed.x += hw * (uSway.x + 0.012 * sin(uTime * 1.7 + vBind.y * 9.0 + vBind.x * 14.0)); transformed.z += hw * (min(uSway.z, 0.03) + 0.010 * sin(uTime * 1.25 + vBind.x * 22.0)); transformed.y += hw * uSway.y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; uniform float uBlink, uNight;')
        .replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 tx = texture2D(map, vMapUv, -0.8); diffuseColor *= tx;
          #endif
          if (vBind.z > 0.03 && uBlink > 0.01) { vec4 ey[2]; ey[0] = ${e[0]}; ey[1] = ${e[1]};
            for (int i = 0; i < 2; i++) { vec2 p = (vBind.xy - ey[i].xy) / ey[i].zw; float r = dot(p, p); if (r < 1.35) {
              float lid = mix(1.25, -0.62, uBlink) - 0.18 * p.x * p.x * (uBlink * 2.0 - 1.0); float cover = smoothstep(lid - 0.10, lid + 0.02, p.y) * smoothstep(1.35, 1.0, r);
              float lash = smoothstep(0.26, 0.05, abs(p.y - lid)) * smoothstep(1.25, 0.9, r);
              vec3 skin = vec3(${sk.r.toFixed(4)}, ${sk.g.toFixed(4)}, ${sk.b.toFixed(4)}) * (0.93 + 0.07 * p.y);
              diffuseColor.rgb = mix(diffuseColor.rgb, skin, cover); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.010, 0.010), lash * uBlink); } } }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { // borde de luz de cine y un toque de luz a través de la piel
            vec3 V = normalize(vViewPosition); float fr = pow(1.0 - max(dot(normalize(normal), V), 0.0), 3.0);
            float lum = dot(diffuseColor.rgb, vec3(0.33)); float isSkin = smoothstep(0.12, 0.35, lum) * smoothstep(1.15, 1.5, diffuseColor.r / max(diffuseColor.b, 0.02));
            vec3 rim = mix(vec3(1.0, 0.50, 0.26), vec3(0.32, 0.42, 0.85), smoothstep(0.2, 0.8, uNight));
            totalEmissiveRadiance += rim * fr * mix(0.10, 0.28, isSkin) + diffuseColor.rgb * vec3(1.0, 0.42, 0.30) * isSkin * mix(0.10, 0.055, uNight);
            diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.80, 0.95, 1.30) + vec3(0.0, 0.0008, 0.002), diffuseColor.rgb, smoothstep(0.02, 0.2, lum)); }`);
    };
    return m;
  }

  /** Ejes de cada mano en su propio hueso: hacia dónde apuntan los dedos y cuál es la normal de la palma. */
  private hands: Record<'Left' | 'Right', { f: THREE.Vector3; n: THREE.Vector3 }> = { Left: { f: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(0, 0, 1) }, Right: { f: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(0, 0, 1) } };
  /** Los dedos apuntan de la muñeca a los nudillos; la fila de nudillos da el ancho, y la palma es perpendicular a ambos. */
  private measureHands() {
    this.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return; const { position: pos, skinIndex: ji, skinWeight: wt } = m.geometry.attributes, names = m.skeleton.bones.map((b) => b.name);
      for (const side of ['Left', 'Right'] as const) {
        const inv = m.skeleton.boneInverses[names.indexOf(`${side}Hand`)].clone().multiply(m.bindMatrix), k = names.indexOf(`${side}HandFingers`), pts: THREE.Vector3[] = [], c = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) { let w = 0; for (let j = 0; j < 4; j++) if (ji.getComponent(i, j) === k) w += wt.getComponent(i, j); if (w > 0.45) { const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(inv); pts.push(p); c.add(p); } }
        c.divideScalar(pts.length); const f = this.bones[`${side}HandFingers`].position.clone().normalize(), a = new THREE.Vector3(1, 0, 0).addScaledVector(f, -f.x); if (a.lengthSq() < 0.05) a.set(0, 0, 1).addScaledVector(f, -f.z); a.normalize(); const b = new THREE.Vector3().crossVectors(f, a);
        let xx = 0, xy = 0, yy = 0; for (const p of pts) { p.sub(c); const x = p.dot(a), y = p.dot(b); xx += x * x; xy += x * y; yy += y * y; }
        const t = 0.5 * Math.atan2(2 * xy, xx - yy), wide = a.multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); this.hands[side] = { f, n: new THREE.Vector3().crossVectors(f, wide).normalize() };
      }
    });
  }
  /** La medición da el eje de la palma pero no su sentido: con los brazos colgando, las palmas miran hacia las piernas. */
  private facePalms() { for (const side of ['Left', 'Right'] as const) { const h = this.hands[side], q = this.bones[side + 'Hand'].getWorldQuaternion(new THREE.Quaternion()), n = h.n.clone().applyQuaternion(q); if (n.x * (side === 'Left' ? -1 : 1) < 0) h.n.negate(); } }
  /** cuánto están doblados falanges, puntas y pulgar (radianes), y cuánto se les pidió en este cuadro */
  private bend: Record<'Left' | 'Right', Bend> = { Left: [0.2, 0.2, 0], Right: [0.2, 0.2, 0] }; private asked: Record<'Left' | 'Right', Bend | null> = { Left: null, Right: null };
  private setBend(side: 'Left' | 'Right', v: Bend) { const h = this.hands[side]; C.crossVectors(h.f, h.n).normalize(); FINGERS.forEach((f, i) => this.bones[side + f].quaternion.setFromAxisAngle(C, v[i])); }
  /** Dobla los dedos una cantidad fija. */
  curl(side: 'Left' | 'Right', a: number, b = a, thumb = 0) { this.asked[side] = [a, b, thumb]; }
  /** Dobla los dedos hasta que tocan el cuerpo del otro: primero la falange, después la punta; el pulgar se abre lo que haga falta. */
  grip(side: 'Left' | 'Right', on: Pick<BodyShape, 'inside'>, w: number, press = 0.004) {
    if (w < 0.02) return; const fit: Bend = [0, 0, 0]; this.setBend(side, fit); this.bones[side + 'Hand'].updateMatrixWorld(true);
    FINGERS.forEach((part, i) => {
      const b = this.bones[side + part], pts = this.shape.palm[side][part]; let [lo, hi] = REACH[i];
      for (let k = 0; k < 6; k++) { fit[i] = (lo + hi) / 2; this.setBend(side, fit); b.updateMatrixWorld(true); let deep = 0; for (const p of pts) deep = Math.max(deep, on.inside(D.copy(p).applyMatrix4(b.matrixWorld), 0)); if (deep > press) hi = fit[i]; else lo = fit[i]; }
      fit[i] = lo; this.setBend(side, fit); b.updateMatrixWorld(true);
    });
    this.asked[side] = fit.map((x, i) => THREE.MathUtils.lerp(RELAXED[i], x, w)) as Bend;
  }
  /** Mezcla lo pedido con un cierre conocido de los dedos. */
  settle(side: 'Left' | 'Right', v: number[], k: number) { this.asked[side] = (this.asked[side] ?? RELAXED).map((x, i) => THREE.MathUtils.lerp(x, v[i], k)) as Bend; }
  /** Los dedos van hacia lo pedido con suavidad; sin pedido, quedan relajados. */
  settleHands(dt: number) { const k = 1 - Math.exp(-12 * dt); for (const s of ['Left', 'Right'] as const) { const t = this.asked[s] ?? RELAXED, v = this.bend[s]; v.forEach((x, i) => (v[i] = x + (t[i] - x) * k)); this.setBend(s, v); this.asked[s] = null; } }

  /** Orienta la mano: dedos hacia `finger`, la palma mira hacia `palm`. Parte del giro lo hace el antebrazo, como en una muñeca real. */
  lay(side: 'Left' | 'Right', finger: THREE.Vector3, palm: THREE.Vector3, w: number, half = false) {
    if (w < 0.004) return; const b = this.bones[side + 'Hand'], fo = this.bones[side + 'ForeArm'], h = this.hands[side]; if (!half) { // antebrazo
      const ax = b.getWorldPosition(new THREE.Vector3()).sub(fo.getWorldPosition(v0)).normalize(), qh = b.getWorldQuaternion(new THREE.Quaternion()), a = h.n.clone().applyQuaternion(qh), t = palm.clone(); a.addScaledVector(ax, -a.dot(ax)); t.addScaledVector(ax, -t.dot(ax)); if (a.lengthSq() > 0.02 && t.lengthSq() > 0.02) { a.normalize(); t.normalize(); let ang = Math.atan2(new THREE.Vector3().crossVectors(a, t).dot(ax), a.dot(t)); const last = this.twist[side]; if (last !== null) ang += Math.round((last - ang) / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(ang) > 3.5) ang -= Math.sign(ang) * Math.PI * 2; /* un antebrazo no da la vuelta completa */ this.twist[side] = ang; this.used[side] = true; this.spin(fo, new THREE.Quaternion().setFromAxisAngle(ax, ang * 0.62 * w)); } }
    const q = b.getWorldQuaternion(new THREE.Quaternion()), f0 = h.f.clone().applyQuaternion(q), n0 = h.n.clone().applyQuaternion(q), f1 = finger.clone().normalize(), n1 = palm.clone().addScaledVector(f1, -palm.dot(f1)).normalize(); 
    const basis = (f: THREE.Vector3, n: THREE.Vector3) => { const z = n.clone().addScaledVector(f, -n.dot(f)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(f, z), f, z)); };
    this.spin(b, new THREE.Quaternion().slerp(basis(f1, n1).multiply(basis(f0, n0).invert()), w));
  }

  /** giro del antebrazo del cuadro anterior: evita que dé la vuelta por el otro lado de golpe */
  private twist: Record<'Left' | 'Right', number | null> = { Left: null, Right: null }; private used = { Left: false, Right: false };

  bone(n: string) { return this.bones[n]; }
  world(n: string, out = new THREE.Vector3()) { return this.bones[n].getWorldPosition(out); }

  /** Rota un hueso en espacio del mundo, conservando su torsión. */
  private spin(b: THREE.Bone, q: THREE.Quaternion) {
    b.getWorldQuaternion(q1); b.parent!.getWorldQuaternion(q2).invert(); b.quaternion.copy(q2.multiply(q0.copy(q).multiply(q1))); b.updateMatrixWorld(true);
  }
  /** Inclina en ejes del personaje (x derecha, y arriba, z al frente). */
  tilt(name: string, pitch: number, yaw: number, roll: number) {
    if (!pitch && !yaw && !roll) return; const y = this.root.rotation.y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), r = new THREE.Quaternion().setFromAxisAngle(v0.set(0, 1, 0), y); this.spin(this.bones[name], r.clone().multiply(q).multiply(r.invert()));
  }
  /** Cinemática inversa de dos huesos: lleva la muñeca al objetivo. */
  reach(side: 'Left' | 'Right', target: THREE.Vector3, pole: THREE.Vector3, w: number) {
    if (w < 0.004) return; const up = this.bones[side + 'Arm'], fo = this.bones[side + 'ForeArm'], ha = this.bones[side + 'Hand'];
    up.getWorldPosition(A); fo.getWorldPosition(B); ha.getWorldPosition(C); const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
    K.copy(target).sub(A); const d = Math.min(K.length(), (l1 + l2) * 0.985); K.normalize();
    // interpola la dirección para que la entrada a la pose sea un arco y no una línea recta
    v2.copy(C).sub(A); const cd = v2.length(); v2.normalize(); D.copy(v2).lerp(K, w).normalize(); const dd = Math.max(Math.abs(l1 - l2) + 0.02, THREE.MathUtils.lerp(cd, d, w));
    PO.copy(B).sub(A).normalize().lerp(v3.copy(pole).normalize(), w); PO.addScaledVector(D, -PO.dot(D)).normalize();
    const ca = THREE.MathUtils.clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1), sa = Math.sqrt(1 - ca * ca), T = v1.copy(A).addScaledVector(D, dd).clone(), E = A.clone().addScaledVector(D, l1 * ca).addScaledVector(PO, l1 * sa);
    const a1 = B.clone().sub(A).normalize(), b1 = E.clone().sub(A).normalize(); this.spin(up, new THREE.Quaternion().setFromUnitVectors(a1, b1));
    fo.getWorldPosition(B); ha.getWorldPosition(C); this.spin(fo, new THREE.Quaternion().setFromUnitVectors(C.sub(B).normalize(), T.sub(B).normalize()));
  }

  update(dt: number, pos: THREE.Vector3, yaw: number, speed: number, look: THREE.Vector3, lookW: number, settle = 0) {
    for (const s of ['Left', 'Right'] as const) { if (!this.used[s]) this.twist[s] = null; this.used[s] = false; }
    this.t += dt; const cfg = RIGS[this.who], S = THREE.MathUtils.smoothstep;
    this.root.position.copy(pos); this.root.rotation.y = yaw;
    const run = S(speed, 1.9, 3.0), walk = S(speed, 0.04, 0.55) * (1 - run), idle = Math.max(0, 1 - run - walk), a = this.act, k = 1 - Math.exp(-11 * dt);
    ([['idle', idle], ['walk', walk], ['run', run]] as const).forEach(([n, w]) => a[n].setEffectiveWeight(a[n].getEffectiveWeight() + (w - a[n].getEffectiveWeight()) * k));
    a.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / cfg.walkSpeed, 0.55, 1.7)); a.run.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / cfg.runSpeed, 0.75, 1.3));
    for (const r of this.rest) { r.b.quaternion.copy(r.q); r.b.position.copy(r.p); }
    this.mixer.update(dt); for (const r of this.rest) { r.q.copy(r.b.quaternion); r.p.copy(r.b.position); }
    if (settle > 0.001) this.rest.forEach((r, i) => { r.b.quaternion.slerp(this.still[i].q, settle); r.b.position.lerp(this.still[i].p, settle); });
    this.root.updateMatrixWorld(true);
    // respiración
    const br = Math.sin(this.t * 1.55) * 0.012 * idle; this.tilt('Spine01', -br, 0, 0); this.tilt('LeftShoulder', 0, 0, br * 0.9); this.tilt('RightShoulder', 0, 0, -br * 0.9);
    // mirada: cuello y cabeza comparten el giro
    this.world('Head', v1); v2.copy(look).sub(v1); const ty = Math.atan2(v2.x, v2.z) - yaw, yy = Math.atan2(Math.sin(ty), Math.cos(ty)), pp = -Math.atan2(v2.y - 0.05, Math.hypot(v2.x, v2.z)), can = lookW * (1 - S(Math.abs(yy), 1.5, 2.3)), kk = 1 - Math.exp(-4.2 * dt);
    this.headYaw += (THREE.MathUtils.clamp(yy, -1.05, 1.05) * can - this.headYaw) * kk; this.headPitch += (THREE.MathUtils.clamp(pp, -0.4, 0.4) * can - this.headPitch) * kk;
    this.tilt('neck', this.headPitch * 0.35, this.headYaw * 0.38, 0); this.tilt('Head', this.headPitch * 0.6, this.headYaw * 0.55, 0);
    // parpadeo
    this.blinkAt -= dt; if (this.blinkAt < -0.17) this.blinkAt = 1.6 + Math.random() * 3.6; const bl = this.blinkAt < 0 ? Math.sin((-this.blinkAt / 0.17) * Math.PI) : 0; this.u.uBlink.value = Math.max(bl, this.closeEyes);
    // cabello: inercia frente al movimiento y al giro
    if (dt > 0) { v3.copy(pos).sub(this.lastPos).divideScalar(dt).applyAxisAngle(v0.set(0, 1, 0), -yaw); const dy = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / dt; if (v3.lengthSq() < 100) { const bob = speed > 0.1 ? Math.sin(a.walk.time * Math.PI * 4) * 0.012 * walk + Math.sin(a.run.time * 17) * 0.028 * run : 0; const tx = THREE.MathUtils.clamp(-v3.x * 0.03 - dy * 0.02, -0.07, 0.07) + Math.sin(this.t * 0.8) * 0.007, tz = THREE.MathUtils.clamp(-v3.z * 0.035, -0.14, 0.02); const s = this.u.uSway.value; this.swayV.x += ((tx - s.x) * 60 - this.swayV.x * 9) * dt; this.swayV.z += ((tz - s.z) * 60 - this.swayV.z * 9) * dt; s.x += this.swayV.x * dt; s.z += this.swayV.z * dt; s.y = bob + Math.abs(s.z) * 0.35; } }
    this.lastPos.copy(pos); this.lastYaw = yaw;
  }
  /** Fase del paso (0..1), para sonidos y huellas. */
  get stepPhase() { const w = this.act.walk, r = this.act.run; return r.getEffectiveWeight() > 0.5 ? r.time / r.getClip().duration : (w.time / w.getClip().duration) * (this.who === 'el' ? 3 : 1); }
  dispose() { this.mixer.stopAllAction(); this.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { (m.material as THREE.Material).dispose(); m.skeleton.dispose(); } }); }
}

import * as THREE from 'three';
import type { BodyShape } from './BodyShape';
import type { CharacterRig } from './CharacterRig';
import { runtime } from './runtime';

/**
 * POSES DE A DOS
 * Ninguna mano va en línea recta a su destino: cada brazo se abre, pasa por el costado del otro y se apoya sobre su
 * ropa, siguiendo el volumen real del cuerpo (BodyShape). El codo elige el lugar que deja libres a los dos.
 */
const { lerp, smoothstep: ss, clamp } = THREE.MathUtils, RAD = Math.PI / 180;
/** separación entre ambos (cadera a cadera), en metros: de costado y con espacio para mover los brazos */
export const SIDE_GAP = 0.36, FREE_GAP = 0.73;
/** cuánto se corre ella hacia el mar cuando están de costado */
export const SIDE_SLIP = 0.03;
/**
 * Cómo se inclinan al abrazarse, en radianes [cabeceo, giro, ladeo]. Él se agacha hacia ella y ella se estira hacia él,
 * así quedan frente con frente, y no solo con las caderas juntas.
 */
export const HOLD = {
  // separación, y cuánto se corre ella hacia el mar: los pies se intercalan y las narices no chocan
  gap: 0.31, slip: 0.03,
  el: { low: 0.05, mid: 0.07, reach: -0.3, neck: [0.12, 0, -0.05], head: [0.14, 0, -0.08] },
  ella: { low: 0.02, mid: 0.0, reach: -0.1, lift: 0.08, neck: [0.0, 0, -0.05], head: [0.04, 0, -0.08] },
  /** el beso: se inclinan en sentidos opuestos hasta juntar los labios */
  kiss: { gap: 0.30, slip: 0.027, el: { low: 0.09, mid: 0.17, neck: [0.05, 0, -0.14], head: [0.03, 0, -0.26] }, ella: { low: 0.05, mid: 0.07, neck: [-0.14, 0, -0.14], head: [-0.20, 0, -0.26] } },
};
/** Dónde descansan las manos de ella: `at` va del hombro (0) al cuello (1); lo demás, en metros: [hacia afuera, arriba, adelante]. */
export const REST = {
  Left: { at: 0.75, wrist: [0.062, 0.095, 0.10], knuckles: [0.05, 0.125, 0.02], palm: [-1, 0, -0.1], pole: [1, -0.6, -0.6], curl: [0.55, 0.6, -0.1] },
  Right: { at: 0.3, wrist: [0.022, 0.10, 0.065], knuckles: [-0.006, 0.123, -0.015], palm: [-0.15, -1, -0.1], pole: [1, -0.6, -0.6], curl: [0.4, 0.35, -0.1] },
};
/** Cómo se toman de la mano: inclinación de los dedos, separación de las palmas y cierre [falange, punta, pulgar]. */
export const CLASP = {
  height: 0.815, ahead: 0.05, across: 0,
  his: { lean: 0.8, fwd: 0, up: 0.65, off: 0.004, y: 0, turn: 0.25, curl: [0.68, 0.95, 0.1] },
  her: { lean: 0.35, fwd: 0, up: 0.75, off: 0.004, y: 0, turn: 0.25, curl: [0.75, 0.8, 0.1] },
};
type Side = 'Left' | 'Right';
/** lugar sobre el cuerpo del otro: altura, ángulo (0 pecho, + su izquierda, 180 espalda) y separación de la ropa */
type Spot = [h: number, a: number, gap: number];
/** recorrido de un brazo: del gesto abierto al apoyo; `turn` es el sentido en que apuntan los dedos y `dip` cuánto suben o bajan */
export interface Route { path: Spot[]; turn: number; dip: number }

/** Altura en metros sobre el cuerpo del otro; ángulo en grados: 0 pecho, + su izquierda, 180 espalda. */
export const ROUTES: Record<'hisRight' | 'hisLeft' | 'herLeft' | 'herRight' | 'shoulder' | 'waist' | 'chest', Route> = {
  hisRight: { path: [[1.00, 56, 0.24], [1.00, 95, 0.17], [1.00, 125, 0.07], [1.00, 150, 0.004]], turn: 1, dip: -0.02 },
  hisLeft: { path: [[1.04, -56, 0.24], [1.05, -95, 0.17], [1.07, -120, 0.08], [1.07, -140, 0.008]], turn: -1, dip: 0.02 },
  herLeft: { path: [[1.20, -40, 0.22], [1.36, -46, 0.15], [1.46, -56, 0.07], [1.47, -70, 0.006]], turn: -1, dip: 0.0 },
  herRight: { path: [[1.18, 40, 0.22], [1.34, 46, 0.15], [1.45, 56, 0.07], [1.45, 70, 0.006]], turn: 1, dip: 0.0 },
  shoulder: { path: [[1.10, 118, 0.22], [1.26, 150, 0.14], [1.32, 188, 0.05], [1.27, 222, 0.004]], turn: 1, dip: -0.06 },
  waist: { path: [[0.98, -118, 0.20], [1.06, -140, 0.12], [1.10, -162, 0.05], [1.10, -190, 0.004]], turn: -1, dip: 0.01 },
  chest: { path: [[1.02, -60, 0.24], [1.10, -52, 0.16], [1.13, -38, 0.05], [1.14, -20, 0.002]], turn: 1, dip: 0.04 },
};

const T = new THREE.Vector3(), PL = new THREE.Vector3(), E = new THREE.Vector3(), R = new THREE.Vector3(), M = new THREE.Vector3(), F = new THREE.Vector3(), S0 = new THREE.Vector3(), S1 = new THREE.Vector3(), N = new THREE.Vector3(), FG = new THREE.Vector3();
const A = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), EL = new THREE.Vector3(), Q = new THREE.Vector3(), C1 = new THREE.Vector3(), C2 = new THREE.Vector3(), C3 = new THREE.Vector3();

/** Tramos de brazo ya resueltos en este cuadro: los siguientes los esquivan. */
interface Limb { a: THREE.Vector3; b: THREE.Vector3; r: number }
const limbs: Limb[] = [], before = new Map<string, Limb[]>(), solved = new Set<string>();
const elbow = new WeakMap<CharacterRig, Partial<Record<Side, { dir: THREE.Vector3; v: number; t: number }>>>();
let clock = 0, tick = 0;

function segDist(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3) {
  C1.copy(q1).sub(p1); C2.copy(q2).sub(p2); const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z, a = C1.lengthSq(), e = C2.lengthSq(), f = C2.x * rx + C2.y * ry + C2.z * rz, c = C1.x * rx + C1.y * ry + C1.z * rz, b = C1.dot(C2), d = a * e - b * b;
  let s = d > 1e-9 ? clamp((b * f - c * e) / d, 0, 1) : 0, t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return Math.hypot(rx + C1.x * s - C2.x * t, ry + C1.y * s - C2.y * t, rz + C1.z * s - C2.z * t);
}

/** Lleva la muñeca a `goal` y busca el giro del codo que no atraviesa a nadie. */
function solveArm(rig: CharacterRig, side: Side, goal: THREE.Vector3, pole: THREE.Vector3, w: number, other: BodyShape, dt: number, firm = 0.012, thin = 1) {
  if (w < 0.004) return; const arm = rig.shape.arm, bu = rig.bone(side + 'Arm'), bf = rig.bone(side + 'ForeArm'), bh = rig.bone(side + 'Hand');
  bu.getWorldPosition(A); bf.getWorldPosition(EL); bh.getWorldPosition(Q); const l1 = A.distanceTo(EL), l2 = EL.distanceTo(Q);
  W.copy(goal); D.copy(W).sub(A); let d = D.length(); const max = (l1 + l2) * 0.985; if (d > max) { W.copy(A).addScaledVector(D, max / d); d = max; } D.normalize();
  const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  U.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); V.crossVectors(D, U);
  const mem = elbow.get(rig) ?? {}; elbow.set(rig, mem); const st = mem[side], old = st && clock - st.t < 0.2 ? Math.atan2(st.dir.dot(V), st.dir.dot(U)) : null; // hacia dónde apuntaba el codo, medido en el cuadro actual
  // también esquiva los brazos del otro que aún no se resuelven, tal como quedaron en el cuadro anterior
  const mate = rig.who === 'el' ? 'ella' : 'el', rest = (['Left', 'Right'] as const).flatMap((x) => (solved.has(mate + x) ? [] : before.get(mate + x) ?? [])), all = [...limbs, ...rest];
  const at = (f: number) => EL.copy(A).addScaledVector(D, l1 * ca).addScaledVector(U, l1 * sa * Math.cos(f)).addScaledVector(V, l1 * sa * Math.sin(f));
  const cost = (f: number) => {
    at(f); let c = firm * (1 - Math.cos(f)) + (old === null ? 0 : 0.022 * (1 - Math.cos(f - old)));
    for (const k of [0.45, 0.75, 1]) { const p = other.inside(Q.copy(A).lerp(EL, k), arm.upper * 0.92 * thin); c += p * p * 40 * thin; }
    for (const k of [0.2, 0.45, 0.7, 0.92]) { const p = other.inside(Q.copy(EL).lerp(W, k), lerp(arm.fore, arm.wrist, k) * thin); c += p * p * 40 * thin; }
    for (const k of [1, 1.4, 1.75]) { const p = rig.shape.inside(k <= 1 ? Q.copy(EL) : Q.copy(EL).lerp(W, k - 1), arm.fore * 0.5); c += p * p * 14; }
    for (const l of all) { const a = Math.max(0, l.r + arm.upper - segDist(Q.copy(A).lerp(EL, 0.35), EL, l.a, l.b)), b = Math.max(0, l.r + arm.fore - segDist(EL, W, l.a, l.b)); c += (a * a + b * b) * 40; }
    return c;
  };
  // la vuelta completa se reparte en cuatro cuadros; alrededor del codo actual se mira siempre
  let f = old ?? 0, best = old === null ? Infinity : cost(old); const jump = old === null ? 1 : 4; tick++; for (let i = old === null ? 0 : tick % 4; i < 24; i += jump) { const x = (i / 24) * Math.PI * 2, c = cost(x); if (c < best) { best = c; f = x; } }
  for (let step = 8 * RAD; step > 0.02; step *= 0.5) for (const x of [f - step, f + step]) { const c = cost(x); if (c < best) { best = c; f = x; } }
  // resorte amortiguado: si conviene otro lugar para el codo, va hacia allá acelerando y frenando
  let vel = 0; if (old !== null && st) { const step = Math.min(dt, 0.034), err = Math.atan2(Math.sin(f - old), Math.cos(f - old)); vel = (st.v + err * 64 * step) / (1 + 16 * step + 64 * step * step); f = old + vel * dt; } PL.copy(U).multiplyScalar(Math.cos(f)).addScaledVector(V, Math.sin(f)); mem[side] = { dir: PL.clone(), v: vel, t: clock }; rig.reach(side, W, PL, w);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); bu.getWorldPosition(a); bf.getWorldPosition(b); bh.getWorldPosition(c); a.lerp(b, 0.10); const own = [{ a, b, r: arm.upper }, { a: b, b: c, r: arm.fore }]; limbs.push(...own); before.set(rig.who + side, own); solved.add(rig.who + side);
}

/** Recorre una lista de lugares con velocidad continua. */
function along(path: Spot[], u: number): Spot {
  const n = path.length - 1, f = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, P = (k: number) => path[clamp(k, 0, n)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
  return [0, 1, 2].map((k) => { const m0 = (c[k] - a[k]) / 2, m1 = (d[k] - b[k]) / 2, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1; }) as Spot;
}

/**
 * Brazo que rodea al otro: `path` va desde el gesto abierto hasta el apoyo. La mano se acuesta sobre la ropa,
 * apuntando hacia donde avanza (`turn`: sentido, `dip`: cuánto baja). `mir` = -1 refleja el recorrido.
 */
/** Apoyo sobre un brazo del otro en vez del torso: dónde va la muñeca, dónde los nudillos y hacia dónde mira la palma. */
interface Hold { k: number; wrist: THREE.Vector3; knuckles: THREE.Vector3; palm: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; r: number; firm: number; thin: number; curl?: number[] }
function wrap(rig: CharacterRig, side: Side, other: CharacterRig, route: Route, mir: number, u: number, w: number, pole: THREE.Vector3, dt: number, breathe = 0, droop = 0, hold?: Hold) {
  const { path, dip } = route, [h, a0, gap0] = along(path, u), key = rig.who + side, lift = raised.get(key) ?? 0, gap = gap0 + lift, arm = rig.shape.arm, sh = other.shape, palm = arm.hand + 0.006;
  // la mano rodea hasta donde el brazo alcanza con el codo algo doblado: nunca queda estirado apuntando a un lugar imposible
  rig.world(side + 'Arm', A); rig.world(side + 'ForeArm', EL); const far = (A.distanceTo(EL) + EL.distanceTo(rig.world(side + 'Hand', W))) * 0.955, put = (x: number) => sh.surface(h + breathe, x * mir * RAD, gap + Math.max(arm.wrist * 0.66, palm), T).distanceTo(A);
  let a = a0; if (put(a) > far) { let lo = Math.sign(a0) * Math.min(Math.abs(a0), 55), hi = a0; for (let i = 0; i < 9; i++) { a = (lo + hi) / 2; if (put(a) > far) hi = a; else lo = a; } a = lo; put(a); } a *= mir;
  // los nudillos se apoyan sobre el cuerpo, justo a un largo de palma de la muñeca; los dedos siguen la curva después
  let turn = 0; { let lo = 0, hi = 110; for (let i = 0; i < 8; i++) { turn = (lo + hi) / 2; if (sh.surface(h + dip + breathe, (a + turn * Math.sign(route.turn) * mir) * RAD, gap0 * 0.6 + palm * 0.85, S1).distanceTo(T) > arm.palm) hi = turn; else lo = turn; } turn *= Math.sign(route.turn) * mir; }
  sh.surface(h + dip * 0.5 + breathe, (a + turn * 0.5) * RAD, gap0 * 0.8 + lift * 0.4 + palm, S0); // la muñeca puede despegarse; los dedos vuelven a la ropa
  // la palma es plana y la espalda curva: si el medio de la mano se hundiría, toda la mano se separa ese poco
  M.copy(T).add(S1).multiplyScalar(0.5); N.copy(S0).sub(M); const bulge = N.length(); if (bulge > 1e-4) T.addScaledVector(N, 0.8);
  if (hold) { T.lerp(hold.wrist, hold.k); S1.lerp(hold.knuckles, hold.k); }
  solveArm(rig, side, T, pole, w, sh, dt, hold?.firm, hold ? lerp(1, hold.thin, hold.k) : 1); // por detrás, la manga va entre el cabello
  FG.copy(S1).addScaledVector(N, hold ? 0.8 * (1 - hold.k) : 0.8).sub(rig.world(side + 'Hand', W)); sh.surface(h + dip * 0.5, (a + turn * 0.5) * RAD, 0, M); sh.surface(h + dip * 0.5, (a + turn * 0.5) * RAD, 0.1, S0); N.copy(M).sub(S0).normalize(); if (droop) { FG.normalize(); FG.y -= droop * ss(u, 0.5, 1); } if (hold) N.lerp(hold.palm, hold.k).normalize(); rig.lay(side, FG, N, w);
  // si algún punto de la mano o del antebrazo quedó bajo la ropa o el cabello, el brazo entero se despega ese poco
  const b = rig.bone(side + 'Hand'); b.updateWorldMatrix(true, false); let deep = 0, close = false; for (const p of rig.shape.palm[side].Hand) { const d = sh.inside(Q.copy(p).applyMatrix4(b.matrixWorld), 0); if (d > 0.004) close = true; deep = Math.max(deep, d - (hold ? 0.03 : 0.009)); }
  rig.world(side + 'ForeArm', EL); rig.world(side + 'Hand', W); if (!hold) for (const k of [0.4, 0.65, 0.9]) deep = Math.max(deep, sh.inside(Q.copy(EL).lerp(W, k), lerp(arm.fore, arm.wrist, k) * 0.9) - 0.008);
  rig.grip(side, hold && hold.r ? { inside: (p, r) => Math.max(sh.inside(p, r), hold.r + r - segDist(p, C3.copy(p).addScalar(1e-4), hold.a, hold.b)) } : sh, w * ss(u, 0.45, 0.85));
  if (hold?.curl) rig.settle(side, hold.curl, hold.k);
  raised.set(key, clamp(deep > 0 ? lift + deep * Math.min(1, 4 * dt) : close || u > 0.97 ? lift : lift - 0.05 * dt, 0, 0.028)); // ya apoyada, la mano no se reacomoda sola
}
export const raised = new Map<string, number>();

/**
 * Continuidad de brazos y manos. Si la solución salta de golpe a otra (la palma se da vuelta en un cuadro), se guarda
 * la diferencia con lo que ya se veía y se disuelve de a poco; el resto del tiempo la pose es exacta, sin retraso.
 */
class Continuity {
  private arms: { t: number; dur: number; s: { b: THREE.Object3D; goal: THREE.Quaternion; shown: THREE.Quaternion; off: THREE.Quaternion; v: number }[] }[]; private live = false;
  constructor(rig: CharacterRig) { this.arms = ['Left', 'Right'].map((x) => ({ t: 1, dur: 1, s: ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => rig.bone(x + n)).filter(Boolean).map((b) => ({ b, goal: new THREE.Quaternion(), shown: new THREE.Quaternion(), off: new THREE.Quaternion(), v: 0 })) })); }
  apply(dt: number) {
    for (const arm of this.arms) {
      if (!this.live) { for (const o of arm.s) { o.goal.copy(o.b.quaternion); o.shown.copy(o.goal); o.v = 0; } arm.t = arm.dur; continue; }
      // el brazo se corrige entero: si cada hueso lo hiciera por su cuenta, la mano igual saltaría
      let jump = false, big = 0; for (const o of arm.s) { const step = o.goal.angleTo(o.b.quaternion); if (step > o.v * 1.6 + Math.max(0.045, 3 * dt)) jump = true; else o.v = step; big = Math.max(big, o.shown.angleTo(o.b.quaternion)); }
      if (jump) { arm.t = 0; arm.dur = 0.3 + big * 0.32; for (const o of arm.s) { o.off.copy(o.shown).multiply(QI.copy(o.b.quaternion).invert()); o.v = 0.04; } }
      const k = arm.t < arm.dur ? THREE.MathUtils.smootherstep((arm.t += dt) / arm.dur, 0, 1) : 1;
      for (const o of arm.s) { const q = o.b.quaternion; o.goal.copy(q); if (k < 1) q.premultiply(QI.copy(o.off).slerp(ID, k)).normalize(); o.shown.copy(q); }
    }
    this.live = true;
  }
  rest() { this.live = false; }
}
const ID = new THREE.Quaternion(), QI = new THREE.Quaternion(), keep = new WeakMap<CharacterRig, Continuity>();
let calm = 9;

export function applyCouplePoses(el: CharacterRig, ella: CharacterRig, dt: number) {
  const { hands, hug, side, kiss } = runtime, h = el.root.position, s = ella.root.position; clock += dt; limbs.length = 0; solved.clear();
  E.copy(s).sub(h).setY(0).normalize();
  if (hands > 0.004) {
    // De la mano, él a la izquierda: su palma va por delante mirando hacia atrás y la de ella por detrás mirando hacia
    // adelante. Los dedos se cruzan en diagonal y cada mano se cierra alrededor de la otra.
    const yaw = ella.root.rotation.y; F.set(Math.sin(yaw), 0, Math.cos(yaw)); F.addScaledVector(E, -F.dot(E)).normalize(); R.set(-F.z, 0, F.x);
    const mine: Side = E.dot(R) > 0 ? 'Right' : 'Left', hers: Side = mine === 'Right' ? 'Left' : 'Right', G = CLASP, his = el.shape.arm, her = ella.shape.arm;
    const swing = Math.sin(el.stepPhase * Math.PI * 2) * 0.06 * Math.min(1, runtime.actors.el.speed);
    M.copy(h).add(s).multiplyScalar(0.5).addScaledVector(F, G.ahead + swing).addScaledVector(E, G.across); M.y += G.height + Math.abs(swing) * 0.15;
    FG.copy(E).multiplyScalar(G.his.lean).setY(-1).addScaledVector(F, G.his.fwd).normalize(); T.copy(M).addScaledVector(FG, -his.palm * G.his.up).addScaledVector(F, his.hand + G.his.off); T.y += G.his.y;
    PL.copy(F).multiplyScalar(-1).addScaledVector(E, -0.45); el.reach(mine, T, PL, hands); el.lay(mine, FG, N.copy(F).multiplyScalar(-1).addScaledVector(E, G.his.turn).normalize(), hands);
    FG.copy(E).multiplyScalar(-G.her.lean).setY(-1).addScaledVector(F, G.her.fwd).normalize(); T.copy(M).addScaledVector(FG, -her.palm * G.her.up).addScaledVector(F, -her.hand - G.her.off); T.y += G.her.y;
    PL.copy(F).multiplyScalar(-1).addScaledVector(E, 0.45); ella.reach(hers, T, PL, hands); ella.lay(hers, FG, N.copy(F).addScaledVector(E, -G.her.turn).normalize(), hands);
    const c = (r: CharacterRig, x: Side, v: number[]) => r.curl(x, lerp(0.2, v[0], hands), lerp(0.22, v[1], hands), v[2] * hands); c(el, mine, G.his.curl); c(ella, hers, G.her.curl);
  }
  if (hug > 0.002) {
    // De frente. Él la rodea por la espalda; ella le toma el cuello y el hombro, con los codos doblados.
    const k = kiss, w = ss(hug, 0.34, 0.9), u = ss(hug, 0.26, 1), open = ss(hug, 0.04, 0.46), hers = ss(hug, 0, 0.42), br = Math.sin(runtime.finalTime * 1.4) * 0.004; R.set(-E.z, 0, E.x); // derecha de él
    const P = HOLD.el, Q2 = HOLD.ella, K1 = HOLD.kiss.el, K2 = HOLD.kiss.ella, m = (v: number[], z: number[], i: number) => lerp(v[i], z[i], k) * w;
    el.tilt('Spine02', lerp(P.low, K1.low, k) * w, 0, 0); el.tilt('Spine', lerp(P.mid, K1.mid, k) * w, 0, 0); ella.tilt('Spine02', lerp(Q2.low, K2.low, k) * w, 0, 0); ella.tilt('Spine', lerp(Q2.mid, K2.mid, k) * w, 0, 0);
    // cabezas: abrazo = frente con frente; beso = se inclinan en sentidos opuestos
    el.tilt('neck', m(P.neck, K1.neck, 0), m(P.neck, K1.neck, 1), m(P.neck, K1.neck, 2)); el.tilt('Head', m(P.head, K1.head, 0), m(P.head, K1.head, 1), m(P.head, K1.head, 2));
    ella.tilt('neck', m(Q2.neck, K2.neck, 0), m(Q2.neck, K2.neck, 1), m(Q2.neck, K2.neck, 2)); ella.tilt('Head', m(Q2.head, K2.head, 0), m(Q2.head, K2.head, 1), m(Q2.head, K2.head, 2));
    for (const [n, g] of [['LeftShoulder', 1], ['RightShoulder', -1]] as const) { ella.tilt(n, 0, g * HOLD.ella.reach * w, g * HOLD.ella.lift * hers); el.tilt(n, 0, g * lerp(-0.10, HOLD.el.reach, w) * open, g * -0.05 * open); } // ella sube los hombros; al rodearse, los hombros de ambos se adelantan
    el.shape.refresh(); ella.shape.refresh();
    PL.copy(E).multiplyScalar(-0.1).addScaledVector(R, 0.8); PL.y = -1.3; const pR = PL.clone(); PL.copy(E).multiplyScalar(-0.1).addScaledVector(R, -0.8); PL.y = -1.3; const pL = PL.clone();
    wrap(el, 'Right', ella, ROUTES.hisRight, 1, u, open, pR, dt, br); wrap(el, 'Left', ella, ROUTES.hisLeft, 1, u, open, pL, dt, br);
    // Sus manos terminan una en el cuello y la otra sobre el hombro de él, con los codos doblados hacia afuera.
    const k2 = ss(u, 0.4, 1), nape = el.world('neck', new THREE.Vector3());
    for (const x of ['Left', 'Right'] as const) {
      const q = REST[x], g = x === 'Left' ? 1 : -1, base = el.world((x === 'Left' ? 'Right' : 'Left') + 'Arm', new THREE.Vector3()).lerp(nape, q.at), put = (v: number[]) => base.clone().addScaledVector(R, v[0] * g).addScaledVector(E, v[2]).setY(base.y + v[1]); // v: [hacia afuera, arriba, adelante]
      const wrist = put(q.wrist), knuckles = put(q.knuckles), palm = R.clone().multiplyScalar(q.palm[0] * g).addScaledVector(E, q.palm[2]).setY(q.palm[1]).normalize(); knuckles.sub(wrist).setLength(ella.shape.arm.palm).add(wrist);
      PL.copy(R).multiplyScalar(q.pole[0] * g).addScaledVector(E, q.pole[2]); PL.y = q.pole[1];
      wrap(ella, x, el, x === 'Left' ? ROUTES.herLeft : ROUTES.herRight, 1, u, hers, PL.clone(), dt, br, 0, { k: k2, wrist, knuckles, palm, a: base, b: nape, r: 0, firm: 0.6, thin: 0.6, curl: q.curl });
    }
  }
  if (side > 0.002) {
    // De costado, mirando el mar: su brazo por detrás hasta el hombro de ella; ella lo toma de la cintura.
    const yaw = el.root.rotation.y; F.set(Math.sin(yaw), 0, Math.cos(yaw)); R.set(-F.z, 0, F.x); const right = E.dot(R) > 0, sg = right ? 1 : -1, w = ss(side, 0.3, 1), u = ss(side, 0.18, 1), open = ss(side, 0, 0.34), br = Math.sin(runtime.finalTime * 1.3) * 0.004, near: Side = right ? 'Right' : 'Left', far: Side = right ? 'Left' : 'Right';
    el.tilt('Spine01', 0, 0, sg * 0.035 * w); ella.tilt('Spine01', 0.01 * w, 0, sg * -0.085 * w); el.tilt('neck', 0.03 * w, -sg * 0.08 * w, sg * 0.10 * w); el.tilt('Head', 0.04 * w, -sg * 0.06 * w, sg * 0.15 * w); ella.tilt('neck', 0, sg * 0.06 * w, sg * -0.20 * w); ella.tilt('Head', -0.03 * w, sg * 0.04 * w, sg * -0.26 * w); el.tilt(near + 'Shoulder', 0, 0, -sg * 0.24 * ss(side, 0.05, 0.5)); // sube el hombro para pasar el brazo por encima
    el.shape.refresh(); ella.shape.refresh();
    PL.copy(F).multiplyScalar(-1).addScaledVector(E, 0.5); PL.y = -0.5; const p2 = PL.clone(); wrap(ella, far, el, ROUTES.waist, sg, u, ss(side, 0.12, 0.44), p2, dt, br);
    PL.copy(E).multiplyScalar(0.7).addScaledVector(F, 0.45); PL.y = -0.7; const p3 = PL.clone(); wrap(ella, near, el, ROUTES.chest, sg, ss(side, 0.4, 1), ss(side, 0.25, 0.7), p3, dt, br);
    // la mano de él termina tomando el hombro de ella: la palma por detrás y los dedos hacia afuera
    PL.copy(F).multiplyScalar(-1).addScaledVector(E, 0.1); PL.y = -0.45; const p1 = PL.clone(), a = ella.world(near + 'Arm', new THREE.Vector3()), b = ella.world(near + 'ForeArm', new THREE.Vector3()), r = ella.shape.arm.upper, pal = el.shape.arm;
    const c = a.clone().lerp(b, 0.16), back = F.clone().multiplyScalar(-0.72).addScaledVector(E, 0.55).setY(0.35).normalize(), out = E.clone().multiplyScalar(0.8).addScaledVector(F, 0.5).setY(-0.3).normalize();
    const wrist = c.clone().addScaledVector(back, r + pal.wrist * 0.8), knuckles = c.clone().addScaledVector(out, r + pal.hand * 0.9); knuckles.sub(wrist).setLength(pal.palm).add(wrist);
    wrap(el, near, ella, ROUTES.shoulder, sg, u, open, p1, dt, br, 0, { k: ss(u, 0.45, 1), wrist, knuckles, palm: c.clone().sub(wrist.clone().lerp(knuckles, 0.6)).normalize(), a, b, r, firm: 0.4, thin: 0.35 });
  }
  // los párpados bajan de a poco
  el.closeEyes = ella.closeEyes = ss(Math.max(kiss, hug * 0.92 * (1 - side)), 0.6, 0.9);
  // unos instantes más después de soltarse, para que la última diferencia también se disuelva
  calm = hands > 0.004 || hug > 0.002 || side > 0.002 ? 0 : calm + dt;
  for (const r of [el, ella]) { let c = keep.get(r); if (!c) keep.set(r, (c = new Continuity(r))); if (calm < 0.8) c.apply(dt); else c.rest(); r.settleHands(dt); }
}


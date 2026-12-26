import { useMemo } from 'react';
import * as THREE from 'three';
import { SEA_DIR } from '../../world/geography';
import { CHAIRS, UMBRELLAS, type Cloth } from '../../world/layout';
import { canvasCloth, matte, towel, wood } from '../../world/materials';
import { sandHeight } from '../../world/sdf';
import { Kit } from '../../utils/kit';
import { rng } from '../../utils/textures';

type P3 = [number, number, number];
/** Junta telas: posición, normal suave, uv en metros, color y cuánto las mueve el viento. */
export class ClothKit {
  private p: number[] = []; private n: number[] = []; private t: number[] = []; private c: number[] = []; private w: number[] = [];
  /** superficie paramétrica f(u,v) con color por celda */
  surface(f: (u: number, v: number) => THREE.Vector3, nu: number, nv: number, color: (i: number, j: number) => THREE.Color, wave: (u: number, v: number) => number, uv: (u: number, v: number) => [number, number], m = new THREE.Matrix4()) {
    const N = new THREE.Matrix3().getNormalMatrix(m), e = 0.004, at = (u: number, v: number) => { const a = f(u, v), du = f(u + e, v).sub(f(u - e, v)), dv = f(u, v + e).sub(f(u, v - e)); return { a: a.applyMatrix4(m), n: du.cross(dv).applyMatrix3(N).normalize(), t: uv(u, v), w: wave(u, v) }; };
    const grid = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => at(i / nu, j / nv)));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j][i], grid[j + 1][i + 1], grid[j + 1][i]], c = color(i, j); for (const k of q) { this.p.push(k.a.x, k.a.y, k.a.z); this.n.push(k.n.x, k.n.y, k.n.z); this.t.push(k.t[0], k.t[1]); this.c.push(c.r, c.g, c.b); this.w.push(k.w); } }
    return this;
  }
  build() { const g = new THREE.BufferGeometry(), a = (n: string, d: number[], s: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); a('position', this.p, 3); a('normal', this.n, 3); a('uv', this.t, 2); a('color', this.c, 3); a('wave', this.w, 1); return g; }
}

const R = 1.42, TOP = 2.42, RISE = 0.5, N = 8;
const rib = (v: number) => TOP - RISE * v ** 1.6; // curva de las varillas

/** Quitasol abierto: ocho paños tensados entre varillas, faldón con ondas, varillaje y poste inclinable. */
function openUmbrella(cloth: ClothKit, k: Kit, x: number, y: number, z: number, colors: [string, string], style: Cloth, lean: number, turn: number) {
  const [A, B] = colors.map((c) => new THREE.Color(c)), joint = 1.28;
  const tilt = new THREE.Matrix4().makeTranslation(x, y + joint, z).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationX(lean)).multiply(new THREE.Matrix4().makeTranslation(0, -joint, 0));
  const pt = (a: number, v: number) => tuple(new THREE.Vector3(Math.sin(a) * R * v, rib(v), Math.cos(a) * R * v).applyMatrix4(tilt)), rings = style === 'franjas' ? 12 : 8;
  const paint = (i: number, j: number) => (style === 'gajos' ? (i % 2 ? B : A) : style === 'anillos' ? (j % 4 < 2 ? A : B) : style === 'franjas' ? (j % 2 ? B : A) : j >= rings - 1 ? B : A);
  for (let i = 0; i < N; i++) {
    const a = (u: number) => ((i + u) / N) * Math.PI * 2, sag = (u: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
    cloth.surface((u, v) => { const r = R * v * (1 - 0.05 * sag(u) * v), w = a(u); return new THREE.Vector3(Math.sin(w) * r, rib(v) - 0.045 * sag(u) * v * (1.25 - v * 0.6), Math.cos(w) * r); }, 6, rings, (_, j) => paint(i, j), (u, v) => sag(u) * v * v * 0.7, (u, v) => [((i + u) / N) * v * 9 + i * 0.3, v * 2.6], tilt);
    // faldón: cae del borde con dos ondas por paño
    cloth.surface((u, v) => { const r = R * (1 - 0.05 * sag(u)) + 0.018 * v, w = a(u), drop = 0.10 + 0.055 * Math.abs(Math.sin(u * Math.PI * 2)); return new THREE.Vector3(Math.sin(w) * r, rib(1) - 0.045 * sag(u) * 0.65 - drop * v, Math.cos(w) * r); }, 12, 2, () => (style === 'gajos' ? (i % 2 ? B : A) : style === 'anillos' || style === 'liso' ? B : A), (_, v) => 0.4 + v * 1.1, (u, v) => [((i + u) / N) * 9, v * 0.3], tilt);
    for (let j = 0; j < 4; j++) { const p = pt(a(0), j / 4), q = pt(a(0), (j + 1) / 4); p[1] -= 0.014; q[1] -= 0.014; k.beam(p, q, 0.011, 0.011, '#d9dbd8'); }
    const h = new THREE.Vector3(Math.sin(a(0)) * 0.03, TOP - 0.62, Math.cos(a(0)) * 0.03).applyMatrix4(tilt), s = pt(a(0), 0.52); s[1] -= 0.02; k.beam(tuple(h), s, 0.009, 0.009, '#c9ccca');
  }
  const pole = (a: number, b: number, r: number, c: string, m?: THREE.Matrix4) => k.add(new THREE.CylinderGeometry(r, r, b - a, 12), c, (m ?? new THREE.Matrix4().makeTranslation(x, y, z)).clone().multiply(new THREE.Matrix4().makeTranslation(0, (a + b) / 2, 0)));
  pole(-0.35, joint, 0.021, '#ece9e2'); pole(joint - 0.02, TOP + 0.02, 0.0175, '#ece9e2', tilt); pole(joint - 0.07, joint + 0.05, 0.029, '#4a4d50'); pole(TOP - 0.66, TOP - 0.58, 0.036, '#f4f1ea', tilt);
  k.add(new THREE.ConeGeometry(0.022, 0.1, 10), '#f4f1ea', tilt.clone().multiply(new THREE.Matrix4().makeTranslation(0, TOP + 0.05, 0)));
  k.add(new THREE.SphereGeometry(0.34, 14, 8), '#c7ab84', new THREE.Matrix4().makeScale(1, 0.24, 1).setPosition(x, y - 0.012, z)); // montoncito de arena al pie
}
const tuple = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];

/** Quitasol cerrado, con la lona recogida en pliegues y amarrada. */
function closedUmbrella(cloth: ClothKit, k: Kit, x: number, y: number, z: number, colors: [string, string], lean: number, turn: number) {
  const [A, B] = colors.map((c) => new THREE.Color(c)), m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationX(lean));
  const prof = (v: number) => 0.022 + 0.085 * Math.sin(Math.min(1, v * 1.25) * 1.5) + 0.03 * v - 0.052 * Math.exp(-(((v - 0.68) / 0.06) ** 2));
  cloth.surface((u, v) => { const w = u * Math.PI * 2 + v * 0.5, f = 1 + 0.30 * Math.sin(w * 8) * Math.min(1, v * 3), r = prof(v) * f; return new THREE.Vector3(Math.sin(w) * r, 2.44 - v * (1.28 + 0.05 * Math.sin(w * 8)), Math.cos(w) * r); }, 64, 16, (i) => (Math.floor(i / 8) % 2 ? B : A), (_, v) => 0.12 + (v > 0.8 ? 0.35 : 0), (u, v) => [u * 1.6, v * 2.4], m);
  const cy = (a: number, b: number, r: number, c: string) => k.add(new THREE.CylinderGeometry(r, r, b - a, 12), c, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, (a + b) / 2, 0)));
  cy(-0.35, 2.46, 0.02, '#ece9e2'); cy(1.545, 1.585, 0.086, '#f4efe4'); k.add(new THREE.ConeGeometry(0.02, 0.1, 10), '#f4f1ea', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.5, 0)));
  k.add(new THREE.SphereGeometry(0.32, 14, 8), '#c7ab84', new THREE.Matrix4().makeScale(1, 0.24, 1).setPosition(x, y - 0.012, z));
}

/** Silla de playa de madera con asiento de lona. */
function deckChair(cloth: ClothKit, w: Kit, x: number, z: number, yaw: number, colors: [string, string]) {
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, sandHeight(x, z) - 0.02, z), [A, B] = colors.map((c) => new THREE.Color(c)), T = '#a87447', P = (a: number, b: number, c: number) => tuple(new THREE.Vector3(a, b, c).applyMatrix4(m));
  for (const s of [-0.29, 0.29]) { w.beam(P(s, 0, 0.3), P(s, 0.88, -0.56), 0.035, 0.05, T).beam(P(s * 0.88, 0, -0.42), P(s * 0.88, 0.4, 0.48), 0.035, 0.05, T).beam(P(s * 0.94, 0.02, -0.5), P(s * 0.94, 0.52, -0.2), 0.026, 0.036, T); }
  for (const [y, d, l] of [[0.87, -0.55, 0.62], [0.39, 0.46, 0.56], [0.03, 0.29, 0.62], [0.03, -0.42, 0.54]]) w.beam(P(-l / 2, y, d), P(l / 2, y, d), 0.036, 0.036, T);
  const c = new THREE.CatmullRomCurve3([[0.875, -0.555], [0.55, -0.40], [0.24, -0.14], [0.21, 0.12], [0.40, 0.475]].map(([y, d]) => new THREE.Vector3(0, y, d)));
  cloth.surface((u, v) => { const q = c.getPoint(Math.min(1, Math.max(0, v))); q.x = (u - 0.5) * 0.5; q.y -= 0.018 * Math.sin(Math.PI * Math.min(1, Math.max(0, u))); if (v > 1) q.z += (v - 1); if (v < 0) q.y -= v; return q; }, 10, 14, (i) => (i % 2 ? B : A), () => 0, (u, v) => [u, v * 2], m);
}

/** Quitasoles, toallas, sillas y las cosas que uno lleva a la playa. */
export function BeachUmbrellas() {
  const g = useMemo(() => {
    const cloth = new ClothKit(), k = new Kit(), w = new Kit(), rug = new ClothKit(), r = rng(29), sea = Math.atan2(SEA_DIR[0], SEA_DIR[1]);
    UMBRELLAS.forEach(({ p: [x, z], colors, cloth: style, open, lean }, i) => {
      const y = sandHeight(x, z), turn = sea + (r() - 0.5) * 0.7;
      if (!open) { closedUmbrella(cloth, k, x, y, z, colors, lean, turn); return; }
      openUmbrella(cloth, k, x, y, z, colors, style, lean, turn);
      // toalla apoyada en la arena, con arrugas
      const a = sea + 0.5 + (r() - 0.5) * 0.5, ox = x + 0.9, oz = z + 0.7, ph = r() * 9, tint = new THREE.Color(['#ffffff', '#ffe9d2', '#e6f1ff', '#ffffff'][i % 4]), cs = Math.cos(a), sn = Math.sin(a);
      rug.surface((u, v) => { const lx = (u - 0.5) * 0.95, lz = (v - 0.5) * 1.85, X = ox + lx * cs + lz * sn, Z = oz - lx * sn + lz * cs; return new THREE.Vector3(X, sandHeight(X, Z) + 0.05 + 0.012 * Math.sin(v * 17 + ph + u * 3) * Math.sin(u * 5 + ph) + 0.008 * Math.sin(u * 14 + ph), Z); }, 10, 20, () => tint, () => 0, (u, v) => [u, v]);
    });
    CHAIRS.forEach(([x, z], i) => deckChair(cloth, w, x, z, sea + (i ? 0.25 : -0.2), i ? ['#2a5f96', '#f6eddc'] : ['#dba02c', '#fbf3e2']));
    { // hielera y chalas
      const x = 7.35, z = 8.2, y = sandHeight(x, z), q = 0.7, M = new THREE.Matrix4().makeRotationY(q).setPosition(x, y, z), at = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(M);
      k.box(x, y - 0.01, z, 0.5, 0.29, 0.31, '#2c6f9c', q).box(x, y + 0.28, z, 0.53, 0.07, 0.34, '#f1eee6', q).box(x, y + 0.35, z, 0.40, 0.012, 0.22, '#dedad0', q);
      for (const s of [-1, 1]) { const e = at(s * 0.272, 0.05, 0), t = at(s * 0.272, 0.42, 0); k.beam(tuple(e), tuple(t), 0.022, 0.012, '#f1eee6'); } k.beam(tuple(at(-0.272, 0.42, 0)), tuple(at(0.272, 0.42, 0)), 0.026, 0.018, '#f1eee6');
      for (const [fx, fz, c, t] of [[5.2, 8.3, '#d8483a', 0.4], [27.9, -18.6, '#2f8f9d', -0.7]] as const) for (const s of [-1, 1]) { const X = fx + Math.cos(t) * s * 0.08, Z = fz - Math.sin(t) * s * 0.08, Y = sandHeight(X, Z) + 0.018; k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), c, new THREE.Matrix4().makeRotationY(t + s * 0.12).scale(new THREE.Vector3(0.95, 1, 2.5)).setPosition(X, Y, Z)); for (const e of [-1, 1]) k.beam([X + Math.sin(t) * 0.05, Y + 0.045, Z + Math.cos(t) * 0.05], [X + Math.cos(t) * e * 0.042, Y + 0.008, Z - Math.sin(t) * e * 0.042], 0.012, 0.008, '#f3ead9'); }
    }
    return { cloth: cloth.build(), metal: k.build(), wood: w.build(), rug: rug.build() };
  }, []);
  return (<group>
    <mesh geometry={g.cloth} material={canvasCloth()} castShadow />
    <mesh geometry={g.metal} material={matte} castShadow receiveShadow />
    <mesh geometry={g.wood} material={wood()} castShadow receiveShadow />
    <mesh geometry={g.rug} material={towel()} receiveShadow />
  </group>);
}

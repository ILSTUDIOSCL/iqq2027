import * as THREE from 'three';

/**
 * VOLUMEN DEL CUERPO
 * Rebanadas horizontales de la malla real (ropa y cabello incluidos, brazos no). Cada rebanada guarda el contorno en
 * 36 direcciones y va pegada a su hueso, así sigue al cuerpo cuando se inclina. Sirve para apoyar una mano justo
 * sobre la ropa del otro y para saber si un brazo se está metiendo donde no debe.
 */
const BINS = 36, STEP = 0.03, TAU = Math.PI * 2;
interface Slice { bone: THREE.Object3D; local: THREE.Matrix4; world: THREE.Matrix4; inv: THREE.Matrix4; rho: Float32Array; soft: Float32Array; h: number }
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), ab = new THREE.Vector3();

export type HandPart = 'Hand' | 'HandFingers' | 'HandTips' | 'HandThumb';

export class BodyShape {
  slices: Slice[] = [];
  /** radio de cada tramo del brazo, con manga */
  arm = { upper: 0.05, fore: 0.04, wrist: 0.03, hand: 0.02, reach: 0.17, palm: 0.1 };

  /** puntos repartidos por cada mano: la palma (con el pulgar), los dedos y las puntas, cada grupo en el espacio de su hueso */
  palm: Record<'Left' | 'Right', Record<HandPart, THREE.Vector3[]>> = { Left: { Hand: [], HandFingers: [], HandTips: [], HandThumb: [] }, Right: { Hand: [], HandFingers: [], HandTips: [], HandThumb: [] } };

  /** Se construye una vez, con el personaje en el origen y en su postura de abrazo. */
  constructor(meshes: THREE.SkinnedMesh[], bones: Record<string, THREE.Object3D>) {
    const pts: { p: THREE.Vector3; b: string }[] = [], tmp = new THREE.Vector3();
    for (const m of meshes) { const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, names = m.skeleton.bones.map((b) => b.name); for (let i = 0; i < si.count; i += 2) { let b = 0, w = -1; for (let j = 0; j < 4; j++) if (sw.getComponent(i, j) > w) { w = sw.getComponent(i, j); b = si.getComponent(i, j); } m.getVertexPosition(i, tmp).applyMatrix4(m.matrixWorld); pts.push({ p: tmp.clone(), b: names[b] }); } }
    const body = pts.filter((q) => !/Arm|Hand|Foot|Toe/.test(q.b)), top = body.reduce((a, q) => Math.max(a, q.p.y), 0);
    const joint = (n: string) => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld).y, chain = ['Spine02', 'Spine01', 'Spine', 'neck', 'Head'].map((n) => [joint(n), n] as const);
    for (let h = 0.68; h < top - 0.03; h += STEP) {
      const near = body.filter((q) => Math.abs(q.p.y - h) < STEP * 0.75);
      let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const { p } of near) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
      const c = new THREE.Vector3((x0 + x1) / 2, h, (z0 + z1) / 2), rho = new Float32Array(BINS).fill(-1);
      for (const { p } of near) { const a = Math.atan2(p.x - c.x, p.z - c.z), i = Math.floor((((a + TAU) % TAU) / TAU) * BINS) % BINS; rho[i] = Math.max(rho[i], Math.hypot(p.x - c.x, p.z - c.z)); }
      for (let i = 0; i < BINS; i++) if (rho[i] < 0) { let a = 1, b = 1; while (rho[(i + a) % BINS] < 0) a++; while (rho[(i - b + BINS) % BINS] < 0) b++; rho[i] = -1 - (rho[(i + a) % BINS] * b + rho[(i - b + BINS) % BINS] * a) / (a + b); }
      for (let i = 0; i < BINS; i++) if (rho[i] < 0) rho[i] = -1 - rho[i];
      let name = 'Hips'; for (const [y, n] of chain) if (h > y) name = n;
      const bone = bones[name], local = bone.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
      this.slices.push({ bone, local, world: new THREE.Matrix4(), inv: new THREE.Matrix4(), rho, soft: rho, h });
    }
    // contorno suavizado en altura: lejos de la ropa la mano no debe copiar el escalón entre hombros y cuello
    this.slices.forEach((s, i) => { s.soft = s.rho.map((_, b) => { let v = 0, w = 0; for (let k = -5; k <= 5; k++) { const q = this.slices[i + k]; if (!q) continue; const g = Math.exp(-(k * k) / 9); v += q.rho[b] * g; w += g; } return v / w; }); });
    // grosor de los brazos
    const thick = (part: RegExp, from: string, to: string, lo: number, hi: number) => { p0.setFromMatrixPosition(bones[from].matrixWorld); p1.setFromMatrixPosition(bones[to].matrixWorld); ab.copy(p1).sub(p0); const L = ab.length(); ab.divideScalar(L); const d: number[] = []; for (const { p, b } of pts) if (part.test(b)) { const v = p.clone().sub(p0), t = v.dot(ab) / L; if (t > lo && t < hi) d.push(v.addScaledVector(ab, -t * L).length()); } d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.55)] ?? 0.04; };
    this.arm.upper = thick(/LeftArm/, 'LeftArm', 'LeftForeArm', 0.45, 0.95); this.arm.fore = thick(/LeftForeArm/, 'LeftForeArm', 'LeftHand', 0.1, 0.6); this.arm.wrist = thick(/LeftForeArm/, 'LeftForeArm', 'LeftHand', 0.75, 1);
    { // semigrosor de la palma: la dirección en que la mano es más delgada
      const hand = pts.filter((q) => q.b.startsWith('LeftHand')).map((q) => q.p), c = new THREE.Vector3(); hand.forEach((q) => c.add(q)); c.divideScalar(hand.length || 1); p0.setFromMatrixPosition(bones.LeftHand.matrixWorld); const f = c.clone().sub(p0).normalize(), u = new THREE.Vector3(1, 0, 0).addScaledVector(f, -f.x).normalize(), v = new THREE.Vector3().crossVectors(f, u); let best = 9;
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)), d = hand.map((q) => Math.abs(p1.copy(q).sub(c).dot(n))).sort((x, y) => x - y); best = Math.min(best, d[Math.floor(d.length * 0.8)] ?? 0.02); } this.arm.hand = best; }
    for (const side of ['Left', 'Right'] as const) for (const [part, count] of [['Hand', 14], ['HandFingers', 9], ['HandTips', 8], ['HandThumb', 6]] as const) { // muestreo por el punto más lejano: cubre cada zona con pocos puntos
      const b = bones[side + part], all = pts.filter((q) => q.b === side + part).map((q) => q.p), pick: THREE.Vector3[] = [], from = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); if (!all.length) continue; const dist = all.map((q) => q.distanceTo(from));
      for (let k = 0; k < count; k++) { let m = 0; for (let i = 1; i < all.length; i++) if (dist[i] > dist[m]) m = i; pick.push(all[m]); for (let i = 0; i < all.length; i++) dist[i] = Math.min(dist[i], all[i].distanceTo(all[m])); }
      this.palm[side][part] = pick.map((q) => b.worldToLocal(q.clone()));
    }
    const w = new THREE.Vector3().setFromMatrixPosition(bones.LeftHand.matrixWorld); this.arm.palm = p0.setFromMatrixPosition(bones.LeftHandFingers.matrixWorld).distanceTo(w); this.arm.reach = pts.reduce((a, q) => (q.b.startsWith('LeftHand') ? Math.max(a, q.p.distanceTo(w)) : a), 0.1);
  }

  /** Actualiza las rebanadas a la postura del cuadro. */
  refresh() { for (const s of this.slices) { s.bone.updateWorldMatrix(true, false); s.world.multiplyMatrices(s.bone.matrixWorld, s.local); s.inv.copy(s.world).invert(); } }

  private radius(s: Slice, a: number, far = 0) { const f = ((((a / TAU) % 1) + 1) % 1) * BINS - 0.5, i = Math.floor(f), t = f - i, p = (i + BINS) % BINS, q = (i + 1) % BINS, r = s.rho[p] * (1 - t) + s.rho[q] * t; return far ? r + (s.soft[p] * (1 - t) + s.soft[q] * t - r) * far : r; }
  /** Punto sobre la ropa a la altura h y en el ángulo a (0 = pecho, + = su izquierda, π = espalda), separado `gap`. */
  surface(h: number, a: number, gap: number, out: THREE.Vector3) {
    const f = Math.min(this.slices.length - 1.001, Math.max(0, (h - this.slices[0].h) / STEP)), i = Math.floor(f), t = f - i, A = this.slices[i], B = this.slices[i + 1];
    const far = THREE.MathUtils.smoothstep(gap, 0.02, 0.10), ra = this.radius(A, a, far) + gap, rb = this.radius(B, a, far) + gap, s = Math.sin(a), c = Math.cos(a);
    out.set(s * ra, 0, c * ra).applyMatrix4(A.world); return out.lerp(p1.set(s * rb, 0, c * rb).applyMatrix4(B.world), t);
  }
  /** Cuánto se mete una esfera de radio r en el cuerpo (0 = está afuera). */
  inside(p: THREE.Vector3, r: number) {
    const n = this.slices.length, y0 = this.slices[0].world.elements[13], mid = Math.round((p.y - y0) / STEP); if (mid < -3 || mid > n + 3) return 0;
    let best: Slice | null = null, dy = 0.05; for (let i = Math.max(0, mid - 4), z = Math.min(n, mid + 5); i < z; i++) { const s = this.slices[i], e = s.inv.elements, y = Math.abs(e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]); if (y < dy) { dy = y; best = s; } }
    if (!best) return 0; const e = best.inv.elements, x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12], z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14];
    return Math.max(0, this.radius(best, Math.atan2(x, z)) + r - Math.hypot(x, z));
  }
}

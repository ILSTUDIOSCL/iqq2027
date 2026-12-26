import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Constructor de escenarios: junta muchas piezas simples en UNA geometría con color por vértice.
 * Cada edificio termina siendo una sola llamada de dibujo.
 */
export class Kit {
  private parts: THREE.BufferGeometry[] = []; private count = 0;
  constructor(private base = new THREE.Matrix4()) {}

  static at(x: number, y: number, z: number, rotY = 0) {
    return new Kit(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(1, 1, 1)));
  }

  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (m) geo.applyMatrix4(m);
    geo.applyMatrix4(this.base);
    const n = geo.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.parts.push(geo);
    return this;
  }

  /** Caja apoyada en y (base), centrada en x,z. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, rotY = 0, tilt = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    return this.add(new THREE.BoxGeometry(w, h, d), color, m);
  }
  /** Tabla: como `box`, pero con la textura en metros y la veta a lo largo del lado más largo. */
  plank(w: number, h: number, d: number, color: THREE.ColorRepresentation, m: THREE.Matrix4) {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv as THREE.BufferAttribute, big = w >= h && w >= d ? 0 : h >= d ? 1 : 2, s = ++this.count, ou = (s * 0.618) % 1, ov = (s * 0.377) % 1;
    for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], skip = Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(n.getY(i)) > 0.5 ? 1 : 2, ax = [0, 1, 2].filter((a) => a !== skip); if (ax[1] === big) ax.reverse(); uv.setXY(i, v[ax[0]] / 0.62 + ou, v[ax[1]] / 0.62 + ov); }
    const c = new THREE.Color(color); return this.add(g, c.multiplyScalar(0.93 + ((s * 0.71) % 1) * 0.14), m);
  }
  board(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, rotY = 0, tilt = 0) {
    return this.plank(w, h, d, color, new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  }
  /** Viga o listón entre dos puntos; `up` orienta su cara ancha. */
  beam(a: [number, number, number], b: [number, number, number], w: number, h: number, color: THREE.ColorRepresentation, up: [number, number, number] = [0, 1, 0]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), z = B.clone().sub(A), len = z.length(); z.normalize(); const x = new THREE.Vector3(...up).cross(z); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x);
    return this.plank(w, h, len, color, new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(0.5)));
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, color: THREE.ColorRepresentation, seg = 10) {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), color, new THREE.Matrix4().makeTranslation(x, y + h / 2, z));
  }
  ball(x: number, y: number, z: number, r: number, color: THREE.ColorRepresentation, sy = 1, seg = 10) {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(5, seg >> 1)), color, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  }
  /** Roca facetada e irregular. */
  rock(x: number, y: number, z: number, r: number, color: THREE.ColorRepresentation, seed: number, sy = 0.7) {
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const h = Math.sin(p.getX(i) * 41.3 / r + p.getY(i) * 27.1 / r + p.getZ(i) * 63.7 / r + seed * 9.1), k = 0.86 + 0.2 * h; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * sy, p.getZ(i) * k); }
    g.computeVertexNormals(); return this.add(g, color, new THREE.Matrix4().makeRotationY(seed * 2.4).setPosition(x, y, z));
  }
  /** Prisma triangular (frontón, techo a dos aguas). */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    return this.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), color, new THREE.Matrix4().makeTranslation(x, y, z - d / 2));
  }
  build() {
    const g = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose()); this.parts = [];
    return g;
  }
}

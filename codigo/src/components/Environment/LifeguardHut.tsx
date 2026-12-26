import { useMemo } from 'react';
import * as THREE from 'three';
import { SEA_DIR } from '../../world/geography';
import { LIFEGUARD } from '../../world/layout';
import { canvasCloth, matte, wood } from '../../world/materials';
import { sandHeight } from '../../world/sdf';
import { Kit } from '../../utils/kit';
import { signTexture } from '../../utils/textures';
import { ClothKit } from './BeachUmbrellas';

type Hole = [from: number, to: number, y0: number, y1: number];
const SIGN = { w: 768, h: 128, size: 82, color: '#ffffff', font: 'Arial, Helvetica, sans-serif' };

/**
 * CASETA DE SALVAVIDAS
 * Palafito de madera pintada, con cubierta mirando al mar, escalera, techo a dos aguas y bandera.
 * En coordenadas propias: +z es el mar, y = 0 la arena.
 */
function buildHut() {
  const w = new Kit(), k = new Kit(), cloth = new ClothKit(), W = '#f6f1e6', RED = '#bf3327', RAW = '#a5805a', DARK = '#7d5d40', F = 1.7, X = 1.1, Z0 = -1.15, Z1 = 0.6, WH = 2.02;
  // pilotes, vigas y arriostramiento en cruz
  const legs: [number, number][] = [[-1.2, -1.1], [1.2, -1.1], [-1.2, 0.35], [1.2, 0.35], [-1.2, 1.6], [1.2, 1.6]];
  for (const [x, z] of legs) w.beam([x * 1.07, -0.5, z * 1.04], [x, F - 0.12, z], 0.14, 0.14, RAW, [1, 0, 0]);
  for (const x of [-1.2, 1.2]) { w.beam([x, F - 0.13, -1.3], [x, F - 0.13, 1.78], 0.08, 0.18, RAW); for (const [a, b] of [[-1.1, 0.35], [0.35, 1.6]]) w.beam([x * 1.05, 0.15, a], [x * 1.02, F - 0.28, b], 0.04, 0.1, DARK).beam([x * 1.05 + 0.045, 0.15, b], [x * 1.02 + 0.045, F - 0.28, a], 0.04, 0.1, DARK); }
  for (const z of [-1.1, 1.6]) w.beam([-1.25, 0.15, z], [1.2, F - 0.28, z], 0.04, 0.1, DARK, [0, 0, 1]).beam([1.25, 0.15, z + 0.045], [-1.2, F - 0.28, z + 0.045], 0.04, 0.1, DARK, [0, 0, 1]);
  // piso de tablas
  for (let i = 0; i < 20; i++) w.board(0, F - 0.04, -1.28 + i * 0.161, 2.84, 0.04, 0.15, i % 3 ? RAW : '#b08a62');
  // muros de tabla traslapada, con vanos
  const wall = (len0: number, len1: number, holes: Hole[], put: (c: number, y: number, l: number, col: string) => void) => {
    for (let i = 0; i < 14; i++) {
      const y = F + i * 0.145, mid = y - F + 0.07, col = i < 2 ? RED : W; let from = len0;
      for (const [a, b, y0, y1] of [...holes].sort((p, q) => p[0] - q[0])) if (mid > y0 && mid < y1) { if (a - from > 0.03) put((from + a) / 2, y, a - from, col); from = b; }
      if (len1 - from > 0.03) put((from + len1) / 2, y, len1 - from, col);
    }
  };
  wall(-X, X, [[-0.92, 0.18, 0.86, 1.6], [0.38, 1.0, -1, 1.84]], (c, y, l, col) => w.board(c, y, Z1, l, 0.152, 0.026, col, 0, -0.09));
  wall(-X, X, [], (c, y, l, col) => w.board(c, y, Z0, l, 0.152, 0.026, col, 0, 0.09));
  for (const s of [-1, 1]) wall(Z0, Z1, s < 0 ? [[-0.75, 0.1, 0.92, 1.55]] : [[-0.6, 0.1, 0.92, 1.55]], (c, y, l, col) => w.board(s * X, y, c, l, 0.152, 0.026, col, s * Math.PI / 2, -0.09));
  k.box(0, F, (Z0 + Z1) / 2, X * 2 - 0.1, WH - 0.05, Z1 - Z0 - 0.1, '#2a211c'); // interior en penumbra
  for (const x of [-X, X]) for (const z of [Z0, Z1]) w.board(x, F, z, 0.09, WH + 0.02, 0.09, RED);
  // marcos, alféizar y postigo levantado
  const frame = (x0: number, x1: number, y0: number, y1: number, at: (x: number, y: number, a: number, h: number) => void) => { at((x0 + x1) / 2, y0 - 0.06, x1 - x0 + 0.16, 0.06); at((x0 + x1) / 2, y1, x1 - x0 + 0.16, 0.07); at(x0 - 0.04, y0, 0.07, y1 - y0); at(x1 + 0.04, y0, 0.07, y1 - y0); };
  frame(-0.92, 0.18, 0.86, 1.6, (x, y, a, h) => w.board(x, F + y, Z1 + 0.03, a, h, 0.055, RED)); frame(0.38, 1.0, 0, 1.84, (x, y, a, h) => w.board(x, F + y, Z1 + 0.03, a, h, 0.055, RED));
  for (const s of [-1, 1]) frame(s < 0 ? -0.75 : -0.6, 0.1, 0.92, 1.55, (z, y, a, h) => w.board(s * (X + 0.03), F + y, z, a, h, 0.055, RED, Math.PI / 2));
  w.board(-0.37, F + 0.82, Z1 + 0.12, 1.24, 0.035, 0.26, RAW);
  for (let i = 0; i < 5; i++) { const y = F + 1.63 + i * 0.045, z = Z1 + 0.09 + i * 0.128; w.beam([-0.93, y, z], [0.19, y, z], 0.125, 0.024, i % 2 ? W : '#ece5d6', [0, 1, -0.35]); }
  for (const x of [-0.86, 0.12]) k.beam([x, F + 0.95, Z1 + 0.04], [x, F + 1.80, Z1 + 0.60], 0.02, 0.02, '#cfd1cf');
  // puerta entreabierta
  for (let i = 0; i < 5; i++) w.board(0.45 + i * 0.121, F + 0.02, Z1 - 0.02, 0.117, 1.8, 0.03, '#2d7d86'); for (const y of [0.25, 1.45]) w.board(0.69, F + y, Z1 + 0.005, 0.58, 0.1, 0.025, '#276d75'); k.ball(0.93, F + 0.95, Z1 + 0.04, 0.028, '#d8b768', 1, 8);
  // techo a dos aguas con tablas a lo largo de la pendiente
  const ry = F + WH + 0.62, ey = F + WH - 0.06, zc = (Z0 + Z1) / 2;
  for (const s of [-1, 1]) { const ez = zc + s * 1.34; for (let i = 0; i < 17; i++) { const x = -1.36 + i * 0.17; w.beam([x, ry, zc], [x, ey, ez], 0.163, 0.03, ['#b5382c', '#a93126', '#c0463a'][i % 3], [0, 1, 0]); } w.beam([-1.46, ey - 0.03, ez], [1.46, ey - 0.03, ez], 0.035, 0.13, W); for (const x of [-1.46, 1.46]) w.beam([x, ry - 0.02, zc], [x, ey - 0.02, ez + s * 0.03], 0.035, 0.14, W); }
  w.beam([-1.48, ry + 0.03, zc], [1.48, ry + 0.03, zc], 0.17, 0.05, W);
  for (const x of [-X, X]) for (let i = 0; i < 5; i++) { const y = F + WH + i * 0.12, half = (Z1 - Z0) / 2 * (1 - i / 5.1); w.board(x, y - 0.02, zc, half * 2, 0.13, 0.026, W, Math.PI / 2); }
  // baranda
  const post = (x: number, z: number) => w.board(x, F, z, 0.075, 1.02, 0.075, W); for (const x of [-1.36, -0.45, 0.45, 1.36]) post(x, 1.76); post(1.36, 0.72); post(-1.36, 0.72);
  for (const y of [0.5, 0.96]) w.beam([-1.4, F + y, 1.76], [1.4, F + y, 1.76], y > 0.9 ? 0.1 : 0.04, y > 0.9 ? 0.04 : 0.09, y > 0.9 ? RED : W).beam([1.36, F + y, 0.65], [1.36, F + y, 1.76], y > 0.9 ? 0.1 : 0.04, y > 0.9 ? 0.04 : 0.09, y > 0.9 ? RED : W);
  // escalera por el costado, con pasamanos
  for (const z of [0.86, 1.62]) { w.beam([-2.75, -0.1, z], [-1.38, F - 0.05, z], 0.05, 0.19, RAW); w.beam([-2.62, 0.95, z], [-1.38, F + 0.96, z], 0.05, 0.06, RED); w.beam([-2.5, 0.1, z], [-2.5, 1.06, z], 0.055, 0.055, W); w.beam([-1.95, 0.75, z], [-1.95, 1.72, z], 0.055, 0.055, W); }
  for (let i = 0; i < 7; i++) { const u = (i + 0.6) / 7.2; w.board(-2.75 + 1.37 * u, -0.1 + (F + 0.05) * u, 1.24, 0.22, 0.035, 0.72, i % 2 ? RAW : '#b08a62'); }
  // salvavidas colgado, tabla de rescate y flotador
  for (let i = 0; i < 8; i++) { const g = new THREE.TorusGeometry(0.29, 0.07, 12, 10, Math.PI / 4 + 0.01); k.add(g, i % 2 ? '#f7f3ea' : '#d2382a', new THREE.Matrix4().makeRotationZ((i * Math.PI) / 4).premultiply(new THREE.Matrix4().makeTranslation(0, F + 0.56, 1.87))); }
  k.add(new THREE.TorusGeometry(0.375, 0.011, 6, 40), '#e9dfc8', new THREE.Matrix4().makeTranslation(0, F + 0.56, 1.87));
  { const m = new THREE.Matrix4().makeRotationZ(0.2).setPosition(1.72, 1.22, -0.1), s = (a: number, b: number, c: number) => m.clone().multiply(new THREE.Matrix4().makeScale(a, b, c)); k.add(new THREE.SphereGeometry(1, 20, 16), '#f0b42c', s(0.055, 1.32, 0.29)); k.add(new THREE.SphereGeometry(1, 20, 16), '#cf3a2b', s(0.061, 1.2, 0.055)); }
  k.add(new THREE.CapsuleGeometry(0.085, 0.42, 6, 14), '#d8402f', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.92, F + 0.74, 1.85));
  // mástil y bandera verde: playa apta para el baño
  k.cyl(-1.28, F, -1.22, 0.032, 0.022, 4.1, '#eceae4', 10).ball(-1.28, F + 4.13, -1.22, 0.05, '#d8b768', 1, 8);
  const G = new THREE.Color('#1f9a4a'); cloth.surface((u, v) => new THREE.Vector3(-1.26 + u * 0.95, F + 4.02 - v * 0.6 - u * u * 0.07, -1.22 + 0.09 * Math.sin(u * 5.2) * u), 14, 7, () => G, (u) => u * 4.5, (u, v) => [u * 1.6, v]);
  return { wood: w.build(), rest: k.build(), cloth: cloth.build(), sign: [0, ey + 0.02, zc + 1.34 + 0.04] as [number, number, number] };
}

export function LifeguardHut() {
  const h = useMemo(buildHut, []), text = useMemo(() => signTexture('SALVAVIDAS', SIGN), []), [x, z] = LIFEGUARD;
  return (<group position={[x, sandHeight(x, z), z]} rotation={[0, Math.atan2(SEA_DIR[0], SEA_DIR[1]), 0]}>
    <mesh geometry={h.wood} material={wood()} castShadow receiveShadow />
    <mesh geometry={h.rest} material={matte} castShadow receiveShadow />
    <mesh geometry={h.cloth} material={canvasCloth()} castShadow />
    <mesh position={h.sign}><boxGeometry args={[1.9, 0.33, 0.035]} /><meshStandardMaterial color="#c0342a" roughness={0.7} /></mesh>
    <mesh position={[h.sign[0], h.sign[1], h.sign[2] + 0.022]}><planeGeometry args={[1.78, 0.297]} /><meshStandardMaterial map={text} transparent alphaTest={0.02} depthWrite={false} roughness={0.7} /></mesh>
  </group>);
}

import { useMemo } from 'react';
import * as THREE from 'three';
import { P } from '../../world/geography';
import { facade, Walls } from '../../world/facades';
import { glow, matte } from '../../world/materials';
import { photo } from '../../world/photos';
import { Kit } from '../../utils/kit';
import { rng } from '../../utils/textures';

type Spot = [x: number, z: number, w: number, d: number, h: number, rot: number];

/** Levanta un edificio completo: muros con fachada, losas que sobresalen, azotea y remate. */
function builder(walls: Walls, k: Kit, g: Kit) {
  const at = (x: number, z: number, rot: number, lx: number, lz: number) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)] as const, Y = 0.8;
  const roof = (x: number, z: number, w: number, d: number, y: number, rot: number, c: string, crown?: string) => {
    k.box(x, y - 0.1, z, w + 0.25, 0.5, d + 0.25, c, rot); // antepecho
    k.box(x, y + 0.2, z, w - 0.5, 0.25, d - 0.5, '#8b8179', rot);
    const [ax, az] = at(x, z, rot, w * 0.12, -d * 0.1); k.box(ax, y + 0.3, az, w * 0.42, 2.7, d * 0.46, crown ?? c, rot).box(ax, y + 3, az, w * 0.46, 0.25, d * 0.5, '#d8d2c8', rot);
    const [bx, bz] = at(x, z, rot, -w * 0.28, d * 0.2); k.cyl(bx, y + 0.3, bz, 0.9, 0.9, 1.7, '#b9b4ac', 10);
    const [cx, cz] = at(x, z, rot, w * 0.18, -d * 0.12); k.cyl(cx, y + 3.2, cz, 0.05, 0.03, 4.5, '#6f6a66', 4); g.ball(cx, y + 7.7, cz, 0.24, '#ff3b2e', 1, 5);
  };
  /** losas en cada piso: rompen la silueta y dan relieve real a los balcones */
  const slabs = (x: number, z: number, w: number, d: number, h: number, rot: number, c: string, out: number, floor = 3) => { for (let y = floor; y < h - 1; y += floor) k.box(x, Y + y - 0.42, z, w + out * 2, 0.5, d + out * 2, c, rot); };
  return {
    franjas([x, z, w, d, h, rot]: Spot, tint = '#ffffff', crown = '#5f93ad') { h = Math.round(h / 3) * 3; walls.box('franjas', x, Y, z, w, h, d, rot, tint); slabs(x, z, w, d, h, rot, tint, 0.55); roof(x, z, w, d, Y + h, rot, tint, crown); },
    grilla([x, z, w, d, h, rot]: Spot, tint = '#f6f4f0') {
      h = Math.round(h / 3) * 3; walls.box('grilla', x, Y, z, w, h, d, rot, tint); roof(x, z, w, d, Y + h, rot, tint);
      // cuerpos laterales más bajos y salientes, como las torres grandes de la península
      for (const s of [-1, 1]) { const [ax, az] = at(x, z, rot, s * (w / 2 + 1.6), 0.6), H = h - 6; walls.box('grilla', ax, Y, az, 3.2, H, d - 2, rot, tint); k.box(ax, Y + H - 0.1, az, 3.5, 0.6, d - 1.7, tint, rot); }
    },
    terracota([x, z, w, d, h, rot]: Spot, tint = '#ffffff') {
      h = Math.round(h / 3) * 3; walls.box('terracota', x, Y, z, w, h, d, rot, tint); roof(x, z, w, d, Y + h, rot, '#d39a72');
      const n = Math.max(1, Math.round(w / 4.4)), m = Math.max(1, Math.round(d / 4.4)); // balcones curvos de verdad
      for (let y = 0; y < h - 1; y += 3) { for (const s of [-1, 1]) { for (let i = 0; i < n; i++) { const [ax, az] = at(x, z, rot, ((i + 0.5) / n - 0.5) * w, s * (d / 2 - 0.8)); k.cyl(ax, Y + y + 0.85, az, 1.55, 1.62, 0.95, '#eadcc3', 12); } for (let i = 0; i < m; i++) { const [ax, az] = at(x, z, rot, s * (w / 2 - 0.8), ((i + 0.5) / m - 0.5) * d); k.cyl(ax, Y + y + 0.85, az, 1.55, 1.62, 0.95, '#eadcc3', 12); } } }
    },
    gris([x, z, w, d, h, rot]: Spot, tint = '#ffffff') { h = Math.round(h / 3) * 3; walls.box('gris', x, Y, z, w, h, d, rot, tint); roof(x, z, w, d, Y + h, rot, tint, '#7f8c95'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [ax, az] = at(x, z, rot, (a * w) / 2, (b * d) / 2); k.box(ax, Y, az, 0.7, h + 0.8, 0.7, tint, rot); } },
    drum([x, z, w, , h]: Spot, tint = '#f8f5ee') { h = Math.round(h / 3) * 3; const r = w / 2; walls.drum('franjas', x, Y, z, r, h, tint); for (let y = 3; y < h; y += 3) k.cyl(x, Y + y - 0.4, z, r + 0.55, r + 0.55, 0.48, tint, 26); k.cyl(x, Y + h, z, r + 0.3, r + 0.3, 0.8, tint, 26).cyl(x, Y + h + 0.8, z, r * 0.5, r * 0.5, 2.6, '#dcd6cb', 14); },
    /** edificio café escalonado con remate cónico */
    stepped([x, z, w, d, h, rot]: Spot, tint = '#c4a08c') { let y = 0, W = w, D = d; for (const f of [0.5, 0.22, 0.16, 0.12]) { const H = Math.max(3, Math.round((h * f) / 3) * 3); walls.box('gris', x, Y + y, z, W, H, D, rot, tint); k.box(x, Y + y + H - 0.1, z, W + 0.7, 0.7, D + 0.7, '#7a5a49', rot); y += H; W -= 3.2; D -= 2.6; } k.cyl(x, Y + y + 0.5, z, Math.min(W, D) * 0.62, 0.1, 4.2, '#e4cfa6', 8); },
    /** hotel bajo y largo de los años sesenta */
    low([x, z, w, d, h, rot]: Spot, tint = '#ffffff') { h = Math.max(1, Math.round(h / 3.2)) * 3.2; walls.box('hotel', x, Y, z, w, h, d, rot, tint); slabs(x, z, w, d, h + 2, rot, '#f4f1ea', 0.7, 3.2); k.box(x, Y + h, z, w + 1.6, 0.35, d + 1.6, '#f4f1ea', rot).box(x, Y + h + 0.35, z, w * 0.3, 2.2, d * 0.5, '#d9d3c9', rot); },
  };
}

/** Edificios reales del sector: península, condominio escalonado, primera línea de Av. Prat y cerros. */
export function City() {
  const { tall, low, trim, lowLights, hills } = useMemo(() => {
    const r = rng(77), walls = new Walls(), k = new Kit(), trim = new Kit(), g = new Kit(), B = builder(walls, trim, g), pale = ['#ffffff', '#fbf3e6', '#f1e4d2', '#e9e6e2', '#f4dcc6', '#e7d3bd'], pick = () => pale[Math.floor(r() * pale.length)];
    // Península de Cavancha, según fotos tomadas desde la arena
    B.franjas([-68.1, 56.3, 11.5, 11.5, 42, 0.12], '#fbf7ef');
    B.terracota([-106, 47, 17.6, 13, 39, 0.1], '#fbeee0');
    B.franjas([-131, 38, 14, 14, 66, 0.06]);
    B.grilla([-150, 52, 16, 13, 57, 0.04]);
    B.drum([-172, 32, 14, 14, 51, 0]);
    B.stepped([-190, 24, 20, 16, 39, 0.2]);
    B.grilla([-208, 38, 19, 13, 66, -0.05]);
    B.gris([-230, 27, 14, 12, 45, 0.1]); B.franjas([-253, 38, 14, 13, 57, 0.1], '#fbf3e6', '#8f9aa3'); B.low([-279, 27, 26, 11, 13, 0]);
    B.gris([-301, 36, 14, 14, 51, 0.1], '#f3e6d8'); B.terracota([-322, 42, 17.6, 13, 30, 0]); B.low([-340, 30, 22, 11, 16, 0.1]);
    B.franjas([-120, 84, 13, 13, 54, 0.1], '#f4ead9'); B.gris([-160, 88, 15, 12, 39, 0]); B.grilla([-215, 86, 16, 12, 45, 0.1]); B.franjas([-262, 90, 14, 13, 36, 0]);
    B.low([-152, 22, 30, 9, 13, 0.02]); B.low([-120, 24, 16, 8, 7, 0.05], '#fff4e2');
    // Condominio escalonado al sur de la arena (planta en zigzag del mapa)
    for (const [px, py, h] of [[898, 725, 18], [885, 760, 21], [862, 790, 21], [840, 820, 24], [815, 860, 24], [955, 770, 18], [985, 785, 21], [1015, 800, 24], [1040, 822, 24], [1085, 835, 21], [1115, 860, 24]] as const) { const [x, z] = P(px, py); walls.box('grilla', x, 0.8, z, 6.4, h, 6.4, 0.24, '#fbeedd'); k.box(x, 0.7 + h, z, 6.8, 0.7, 6.8, '#e9d9c2', 0.24); }
    // Primera línea de Arturo Prat, de sur a norte
    const front = (s: Spot, i: number) => { const t = pick(); if (i % 5 === 0) B.grilla(s, t); else if (i % 5 === 1) B.franjas(s, t, ['#5f93ad', '#8f9aa3', '#c7a27e'][i % 3]); else if (i % 5 === 2) B.gris(s, t); else if (i % 5 === 3) B.franjas(s, t, '#a9b7bd'); else if (i % 10 === 4) B.terracota(s, '#fff1e4'); else B.gris(s, '#f6e3d0'); };
    for (let i = 0; i < 30; i++) { const z = 96 - i * 33, x = 158 + Math.sin(i * 0.23) * 14 - Math.max(0, i - 15) ** 1.6 * 2.4; if (z < 30 && z > -40) { B.low([x + 26, z, 14, 22, 13 + r() * 6, 0.3], pick()); continue; } front([x + r() * 26, z, 12 + r() * 5, 12 + r() * 6, 26 + r() * 46, 0.28 + r() * 0.2], i); if (r() < 0.6) front([x + 52 + r() * 40, z + 10, 15, 14, 14 + r() * 34, 0.2], i + 2); }
    // Costa norte
    for (let i = 0; i < 16; i++) front([-20 - i * 15 + r() * 20, -720 - i * 12 - r() * 40, 14, 14, 22 + r() * 40, r()], i);


    // Construcciones bajas junto a la arena: servicios, cabañas y club con piscina
    const tint = (px: number, py: number, w: number, d: number, h: number, rot: number, c: string, roof: string, lit = 0) => {
      const [x, z] = P(px, py), m = (dx: number, y: number, dz: number, bw: number, bh: number, bd: number, col: string, kit: Kit) => { const cs = Math.cos(rot), sn = Math.sin(rot); kit.box(x + dx * cs + dz * sn, 0.7 + y, z - dx * sn + dz * cs, bw, bh, bd, col, rot); };
      m(0, 0, 0, w, h, d, c, k); m(0, 0, 0, w + 0.12, 0.42, d + 0.12, '#8d7f73', k); m(0, h, 0, w + 0.9, 0.16, d + 0.9, roof, k); m(0, h + 0.16, 0, w + 0.5, 0.12, d + 0.5, '#5e4434', k);
      for (let i = 0; i <= Math.round(w / 1.1); i++) for (const s of [-1, 1]) m(-w / 2 + (i / Math.round(w / 1.1)) * w, h - 0.16, s * (d / 2 + 0.3), 0.09, 0.16, 0.7, '#5e4434', k);
      for (let i = 0; i < lit; i++) for (const s of [-1, 1]) m(-w / 2 + ((i + 0.5) / lit) * w, 0.9, s * (d / 2 + 0.03), Math.min(0.95, w / lit - 0.7), 1.0, 0.05, i % 3 ? '#b8793f' : '#7d5636', g);
      for (let i = 0; i < lit; i++) for (const s of [-1, 1]) { const X = -w / 2 + ((i + 0.5) / lit) * w, ww = Math.min(0.95, w / lit - 0.7); for (const e of [-1, 1]) m(X + e * (ww / 2 + 0.05), 0.85, s * (d / 2 + 0.05), 0.1, 1.1, 0.12, '#f3eadc', k); m(X, 0.8, s * (d / 2 + 0.07), ww + 0.3, 0.09, 0.22, '#f3eadc', k); m(X, 1.9, s * (d / 2 + 0.05), ww + 0.2, 0.09, 0.12, '#f3eadc', k); m(X, 0.9, s * (d / 2 + 0.06), 0.05, 1.0, 0.06, '#f3eadc', k); if (i % 2 === 0) { const cs = ['#c8553d', '#2f7f86', '#e0a63c'][i % 3]; m(X, 2.05, s * (d / 2 + 0.45), ww + 0.5, 0.07, 0.8, cs, k); } }
    };
    tint(625, 632, 12, 3.6, 3.2, 0.28, '#e9ddc8', '#7c5138', 5); tint(660, 672, 4.5, 6.5, 3, 0.75, '#dcc7a4', '#7c5138', 2); tint(716, 672, 9.5, 3.8, 3.2, 0.75, '#efe2cd', '#8a5a3c', 4);
    tint(690, 685, 3, 7, 2.8, 0.75, '#c98a5c', '#6a4430', 1); tint(550, 632, 10, 11, 3.6, 0.25, '#e6dccd', '#7c5138', 5); tint(575, 692, 14, 12, 4.4, 0.25, '#ddd2c2', '#8b8178', 4);
    tint(440, 652, 21, 11, 3.5, 0.22, '#f0e8dc', '#9a9189', 7); tint(462, 712, 27, 7, 4.6, 0.22, '#e8dccb', '#9a9189', 8); tint(612, 768, 4, 9.5, 4, 0.2, '#e4d3b9', '#7c5138', 2);
    tint(680, 768, 5, 5, 3.2, 0.7, '#e8d9bf', '#7c5138', 2); tint(752, 738, 8, 3, 3, 0.75, '#e9ddc8', '#7c5138', 3);
    // Casas de la ciudad, muy simples, para rellenar el fondo
    for (let i = 0; i < 260; i++) { const x = 215 + r() * 260, z = 230 - r() * 880; const w = 10 + r() * 12, h = [3.2, 6.4, 9.6][Math.floor(r() * 3)], d = 10 + r() * 12, rot = 0.28 + (r() - 0.5) * 0.1, c = ['#f3dcc0', '#dcb795', '#f0e2cf', '#c99a7c', '#dfc3a6', '#b9c4bf'][Math.floor(r() * 6)]; walls.box(r() < 0.5 ? 'hotel' : 'gris', x, 0.6, z, w, h, d, rot, c); trim.box(x, 0.5 + h, z, w + 0.3, 0.5, d + 0.3, c, rot); if (r() < 0.8) g.box(x, 5 + r() * 6, z, 1.6, 1.2, 1.6, '#ffbf73'); }

    // Cerros del desierto: la gran pared de la cordillera de la Costa detrás de Iquique
    const nx = 40, nz = 150, pos: number[] = [], col: number[] = [], uvs: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, z = 900 - (j / nz) * 3000, q = j * 0.4, ridge = 265 + 55 * Math.sin(q * 0.31) + 38 * Math.sin(q * 0.83 + 1) + 18 * Math.sin(q * 2.1) + 7 * Math.sin(q * 5.3);
      const e = u < 0.62 ? (u / 0.62) ** 1.75 : 1, gully = (Math.abs(Math.sin(q * 1.35 + Math.sin(i * 0.26) * 1.1)) * 34 + Math.abs(Math.sin(q * 3.7 + i * 0.21)) * 13) * Math.sin(Math.min(1, u / 0.62) * Math.PI);
      const y = ridge * e - gully, x = 470 + u * 640 + Math.sin(q * 0.4) * 36 - Math.max(0, q - 26) * 9;
      pos.push(x, y - 3, z); c.set('#ffffff').lerp(new THREE.Color('#a98a7c'), r() * 0.12 + Math.min(1, gully / 40) * 0.45); uvs.push(z / 330, u * 1.55 + Math.sin(q * 0.7) * 0.05); col.push(c.r, c.g, c.b);
      if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); h.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); h.setIndex(idx); h.computeVertexNormals();
    return { tall: walls.build(), low: k.build(), trim: trim.build(), lowLights: g.build(), hills: h };
  }, []);
  return (
    <group>
      {tall.map((t) => <mesh key={t.style} geometry={t.geometry} material={facade(t.style)} />)}
      <mesh geometry={low} material={matte} />
      {/* losas, antepechos y balcones: en el reflejo del mar no se distinguen */}
      <mesh geometry={trim} material={matte} userData={{ sinReflejo: true }} />
      <mesh geometry={lowLights} material={glow} />
      <mesh geometry={hills}><meshStandardMaterial vertexColors map={photo('cerro')} roughness={1} side={THREE.DoubleSide} /></mesh>
    </group>
  );
}

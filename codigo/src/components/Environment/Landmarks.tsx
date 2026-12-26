import { useMemo } from 'react';
import * as THREE from 'three';
import { CASINO, CHIRINGUITO } from '../../world/geography';
import { glow, matte, rocky } from '../../world/materials';
import { Kit } from '../../utils/kit';
import { rng, signTexture } from '../../utils/textures';

function Built({ solid, lights, stones }: { solid: THREE.BufferGeometry; lights?: THREE.BufferGeometry; stones?: THREE.BufferGeometry }) {
  return (<>{stones && <mesh geometry={stones} material={rocky} receiveShadow />}<mesh geometry={solid} material={matte} castShadow={false} receiveShadow />{lights && <mesh geometry={lights} material={glow} />}</>);
}
function Sign({ text, w, h, position, rotY = 0, opts }: { text: string; w: number; h: number; position: [number, number, number]; rotY?: number; opts?: Parameters<typeof signTexture>[1] }) {
  const map = useMemo(() => signTexture(text, opts), [text, opts]);
  return <mesh position={position} rotation={[0, rotY, 0]}><planeGeometry args={[w, h]} /><meshBasicMaterial map={map} transparent alphaTest={0.02} depthWrite={false} toneMapped /></mesh>;
}
const CASINO_SIGN = { w: 640, h: 256, size: 118, arc: 46, bulbs: true, color: '#ff9b4d' };
const DREAMS_SIGN = { w: 512, h: 128, size: 78, color: '#eaf2ff' };
const CHIR_SIGN = { w: 1024, h: 160, size: 104, color: '#ffe9c4', font: 'Georgia, serif' };

/**
 * CASINO DREAMS (Av. Arturo Prat 2755): edificio blanco de dos pisos con galerías,
 * pórtico de columnas con frontón y cúpula en la esquina. Ocupa la posición real, al sureste de la arena.
 */
export function Casino() {
  const { a, b } = CASINO, dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  const { solid, lights } = useMemo(() => {
    const k = new Kit(), g = new Kit(), W = '#f1e8da', T = '#fff8ec', S = '#cfc4b4', R = '#8d8a88', half = len / 2 + 2;
    k.box(0, 0, -11, half * 2, 8.4, 20, W);
    k.box(0, 8.4, -11, half * 2 + 1.2, 0.5, 21.2, T).box(0, 8.9, -11, half * 2 - 1.5, 1.5, 18, R);
    k.box(0, 0, 1.4, half * 2, 0.35, 4.6, S);
    // galerías a ambos lados del pórtico
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const x = s * (6.9 + i * 2.32);
      if (Math.abs(x) > half - 0.6) continue;
      k.box(x, 0.3, 2.5, 0.42, 7.7, 0.42, T);
      const c = x + s * 1.16;
      if (Math.abs(c) < half - 0.6) {
        k.box(c, 0.4, -0.95, 1.5, 2.7, 0.12, '#5b6b78').box(c, 4.55, -0.95, 1.3, 2.5, 0.12, '#52626f');
        g.box(c, 0.9, -0.86, 1.2, 1.9, 0.06, i % 3 ? '#f0944a' : '#c97a45').box(c, 4.9, -0.86, 1.0, 1.8, 0.06, i % 2 ? '#e8a05c' : '#b9744a');
        k.box(c, 3.25, 2.5, 2.32, 0.35, 0.35, T).box(c, 7.4, 2.5, 2.32, 0.35, 0.35, T);
        k.box(c, 4.2, 2.5, 2.3, 0.12, 0.14, T); for (let j = -3; j <= 3; j++) k.box(c + j * 0.32, 3.6, 2.5, 0.1, 0.62, 0.1, T);
        g.box(c, 8.02, 2.72, 2.2, 0.08, 0.08, '#ffe3ad');
      }
    }
    // marcos y divisiones de ventanas, zócalo, cornisas y balaustrada de la azotea
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const c = s * (6.9 + i * 2.32) + s * 1.16; if (Math.abs(c) >= half - 0.6) continue; for (const [y, h, w] of [[0.9, 1.9, 1.2], [4.9, 1.8, 1.0]]) { k.box(c, y, -0.8, 0.06, h, 0.05, '#efe6d8').box(c, y + h * 0.62, -0.8, w, 0.06, 0.05, '#efe6d8').box(c, y + h + 0.08, -0.78, w + 0.5, 0.18, 0.3, T).box(c, y - 0.16, -0.78, w + 0.4, 0.12, 0.3, T); } }
    for (const s of [-1, 1]) { const L = half - 6.6, m = s * (6.6 + L / 2); k.box(m, 0.3, -0.95, L, 0.55, 0.24, '#b7aa99').box(m, 8.18, 2.55, L, 0.12, 0.3, T).box(m, 9.0, 2.55, L, 0.14, 0.34, T); for (let x = 0; x < L; x += 0.55) k.cyl(s * (6.75 + x), 8.28, 2.55, 0.09, 0.09, 0.73, T, 6); for (let x = 0; x <= L; x += 2.32) k.box(s * (6.9 + x), 8.18, 2.55, 0.4, 1.12, 0.42, T); }
    for (let i = 0; i < 34; i++) k.box(-6.3 + i * 0.382, 9.0, 6.12, 0.2, 0.22, 0.2, T); // dentículos
    for (const s of [-1, 1]) k.box(s * (half / 2 + 2.6), 3.5, 0.8, half - 5.4, 0.25, 3.8, S).box(s * (half / 2 + 2.6), 7.7, 0.8, half - 5.4, 0.5, 4.2, T);
    // pórtico
    k.box(0, 0, 3.2, 12.8, 0.5, 6.6, S).box(0, 0, 6.8, 11, 0.25, 1.4, S);
    for (const x of [-5.6, -4.6, -2.0, 2.0, 4.6, 5.6]) k.cyl(x, 0.5, 5.6, 0.34, 0.27, 8.6, T, 12).box(x, 0.5, 5.6, 0.85, 0.5, 0.85, T).box(x, 8.7, 5.6, 0.8, 0.4, 0.8, T);
    k.box(0, 9.1, 2.6, 12.8, 1.2, 7, W).box(0, 10.3, 2.6, 13.6, 0.3, 7.6, T).gable(0, 10.6, 2.6, 13.4, 3.5, 7.2, W);
    k.gable(0, 10.6, 6.25, 13.9, 3.75, 0.25, T).box(0, 14.2, 6.2, 0.16, 2.2, 0.16, S);
    g.box(0, 0.7, 0.6, 8.8, 7.6, 0.1, '#6f8fd0'); for (let i = -4; i <= 4; i++) k.box(i * 1.05, 0.6, 0.75, 0.1, 7.8, 0.12, '#303846');
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) g.box(i * 1.05 + 0.5, 2 + j * 2.2, 0.82, 0.14, 0.14, 0.05, '#ffffff');
    for (const s of [-1, 1]) g.box(s * 3.3, 9.45, 6.15, 4.4, 0.16, 0.06, '#5f8cff');
    // cúpula de la esquina
    const cx = -half + 1.4;
    k.cyl(cx, 0, 0.2, 3.6, 3.6, 9.2, W, 16).cyl(cx, 9.2, 0.2, 3.95, 3.95, 0.45, T, 16).cyl(cx, 9.65, 0.2, 2.2, 2.0, 2.0, W, 12);
    k.ball(cx, 11.6, 0.2, 2.15, '#b9b3aa', 0.85, 14).cyl(cx, 13.2, 0.2, 0.12, 0.03, 2.4, S, 6);
    for (let i = 0; i < 9; i++) { const t = -0.9 + i * 0.36, x = cx + Math.sin(t) * 3.62, z = 0.2 + Math.cos(t) * 3.62; g.box(x, 5, z, 0.85, 2.4, 0.06, '#ffd08a', t); k.box(x, 1.1, z, 0.85, 2.4, 0.06, '#5b6b78', t); }
    return { solid: k.build(), lights: g.build() };
  }, [len]);
  return (
    <group position={[(a[0] + b[0]) / 2, 1.0, (a[1] + b[1]) / 2]} rotation={[0, Math.atan2(dz, -dx), 0]}>
      <Built solid={solid} lights={lights} />
      <Sign text="CASINO" w={9.4} h={3.76} position={[0, 11.75, 6.55]} opts={CASINO_SIGN} />
      <Sign text="DREAMS" w={4.6} h={1.15} position={[0, 9.7, 6.14]} opts={DREAMS_SIGN} />
    </group>
  );
}

/**
 * CHIRINGUITO (Capitán Roberto Pérez 250): terrazas de madera con pérgola de caña y guirnaldas de luz
 * sobre el roquerío, en el arranque de la península. Al oeste de la arena, cruzando la poza.
 */
export function Chiringuito() {
  const { solid, lights, stones } = useMemo(() => {
    const k = new Kit(), g = new Kit(), rk = new Kit(), wood = '#4a2f1f', deck = '#7d4f33', reed = '#a3814f', r = rng(9);
    // local: +z mira a la bahía (norte-noreste)
    k.box(0, 0, 0, 30, 0.45, 9.5, deck);
    for (let i = 0; i <= 9; i++) for (const z of [-4.4, 0, 4.4]) k.box(-14.6 + i * 3.24, 0.4, z, 0.26, 3.5, 0.26, wood);
    for (const z of [-4.4, 0, 4.4]) k.box(0, 3.9, z, 30, 0.24, 0.2, wood);
    for (let i = 0; i <= 44; i++) k.box(-14.8 + i * 0.67, 4.13, 0, 0.3, 0.07, 9.6, i % 3 ? reed : '#8a6a3e');
    for (let i = 0; i < 9; i++) for (const z of [-2.3, 2.1]) {
      const x = -13 + i * 3.24; k.box(x, 0.45, z, 1.0, 0.72, 0.8, '#38261b').box(x, 1.17, z, 1.25, 0.06, 1.0, '#5d3d28');
      for (const s of [-1, 1]) { const c = r() < 0.55 ? '#c9252c' : '#2a2624'; k.box(x + s * 0.95, 0.45, z, 0.45, 0.5, 0.5, c).box(x + s * 1.15, 0.9, z, 0.07, 0.6, 0.5, c); }
      g.ball(x, 1.34, z, 0.09, '#ffc36b', 1, 6);
    }
    for (const z of [-4.3, -2.1, 0.1, 2.3, 4.5]) for (let i = 0; i < 26; i++) g.ball(-14.6 + i * 1.17, 3.62 - 0.26 * Math.sin(((i % 5) / 5) * Math.PI), z, 0.085, i % 7 === 3 ? '#ffb0c4' : '#ffd690', 1, 6);
    // casa y barra detrás
    k.box(-3, 0, -9.4, 22, 4.2, 6.5, '#ded0bd').box(-3, 4.2, -9.4, 23, 0.35, 7.4, '#5b4030').box(11.5, 0, -9, 5, 3.4, 5.5, '#c2573b');
    for (let i = 0; i < 7; i++) { g.box(-12 + i * 3, 1.0, -6.1, 1.9, 2.0, 0.08, '#ffb45e'); }
    k.cyl(9.4, 3.9, 1.2, 4.6, 0.12, 5.4, '#7d7f7c', 10).cyl(9.4, 9.2, 1.2, 0.05, 0.03, 1.3, '#4a4a48', 5); g.ball(9.4, 10.6, 1.2, 0.14, '#ffd690', 1, 6); // el quiosco de techo cónico
    for (const s of [-4.7, 4.7]) { k.box(0, 1.35, s, 30, 0.07, 0.07, wood); for (let i = 0; i <= 60; i++) k.box(-15 + i * 0.5, 0.45, s, 0.05, 0.9, 0.05, wood); }
    // cerco de postes y roquerío
    for (let i = 0; i < 24; i++) k.cyl(-16 + i * 1.45, -0.6, 7.4 + Math.sin(i * 0.7) * 0.3, 0.12, 0.11, 1.75, '#3a2a20', 6);
    for (let i = 0; i < 90; i++) { const s = 0.4 + r() * 1.0; rk.rock(-19 + r() * 40, -0.75 + r() * 0.35, 8.6 + r() * 3.2, s, ['#6a564b', '#7c6658', '#574740'][Math.floor(r() * 3)], i); }
    return { solid: k.build(), lights: g.build(), stones: rk.build() };
  }, []);
  return (
    <group position={[CHIRINGUITO[0] + 3, 1.5, CHIRINGUITO[1] - 0.2]} rotation={[0, Math.PI - 0.12, 0]}>
      <Built solid={solid} lights={lights} stones={stones} />
      <Sign text="CHIRINGUITO" w={14} h={2.2} position={[0, 5.45, 4.75]} opts={CHIR_SIGN} />
      <Sign text="CHIRINGUITO" w={9.4} h={1.75} position={[-15.4, 5.35, 0]} rotY={-Math.PI / 2} opts={CHIR_SIGN} />
    </group>
  );
}

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MASTS, OCTAGON, OCTAGON_R, P, PROMENADE } from '../../world/geography';
import { DRIFTWOOD } from '../../world/layout';
import { glow, matte, rocky } from '../../world/materials';
import { sandHeight } from '../../world/sdf';
import { U } from '../../world/uniforms';
import { Kit } from '../../utils/kit';
import { glowTexture, rng } from '../../utils/textures';

const H = (x: number, z: number) => sandHeight(x, z);

/** Límite norte: cuerda con farolitos. Cierra la zona sin un muro invisible evidente. */
const ROPE = [P(806, 148), P(850, 139), P(900, 129), P(950, 119), P(1003, 109), P(1040, 160), P(1078, 215), P(1108, 254)];

/** Quitasoles, salvavidas, mirador, tronco, rocas, postes y farolas. */
export function BeachProps() {
  const { solid, stones, bulbs, lamps } = useMemo(() => {
    const k = new Kit(), g = new Kit(), rk = new Kit(), r = rng(41), lamps: THREE.Vector3[] = [];
    { // mirador octogonal con banca
      const [x, z] = OCTAGON, y = H(x, z);
      k.cyl(x, y - 0.5, z, OCTAGON_R, OCTAGON_R, 0.62, '#b7a797', 8).cyl(x, y + 0.12, z, OCTAGON_R - 0.25, OCTAGON_R - 0.25, 0.04, '#8c6a4c', 8);
      k.box(x + 2.4, y + 0.16, z + 1.2, 0.55, 0.42, 2.4, '#6d4a31', 0.55).box(x + 2.62, y + 0.6, z + 1.35, 0.08, 0.5, 2.4, '#6d4a31', 0.55);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, X = x + Math.cos(a) * (OCTAGON_R - 0.3), Z = z + Math.sin(a) * (OCTAGON_R - 0.3); k.cyl(X, y, Z, 0.07, 0.07, 0.75, '#5a3f2c', 6); g.ball(X, y + 0.86, Z, 0.12, '#ffcf85', 1, 8); }
    }
    { const [x, z] = DRIFTWOOD, y = H(x, z); const t = new THREE.CylinderGeometry(0.17, 0.27, 2.6, 7, 4); t.rotateZ(Math.PI / 2); k.add(t, '#8b7560', new THREE.Matrix4().makeRotationY(0.7).setPosition(x, y + 0.17, z)); }
    for (const [x, z] of MASTS) { const y = H(x, z); k.cyl(x, y - 0.3, z, 0.17, 0.09, 12, '#b9b9b6', 8); for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28; k.box(x + Math.cos(a) * 0.55, y + 11.5, z + Math.sin(a) * 0.55, 0.42, 0.3, 0.42, '#8a8a88', a); g.box(x + Math.cos(a) * 0.55, y + 11.42, z + Math.sin(a) * 0.55, 0.36, 0.06, 0.36, '#fff2d6', a); } lamps.push(new THREE.Vector3(x, y + 11.3, z)); }
    // farolas del paseo (dobles)
    const curve = new THREE.CatmullRomCurve3(PROMENADE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = Math.floor(curve.getLength() / 10.5);
    for (let i = 1; i < n; i++) { const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), x = p.x + t.z * 2.1, z = p.z - t.x * 2.1, y = Math.max(0.5, H(x, z)); k.cyl(x, y, z, 0.09, 0.055, 4.3, '#3d4a50', 7).box(x, y + 4.2, z, 1.3, 0.07, 0.07, '#3d4a50', Math.atan2(t.x, t.z)); const a = Math.atan2(t.x, t.z); for (const s of [-0.62, 0.62]) { const X = x + Math.cos(a) * s, Z = z - Math.sin(a) * s; g.ball(X, y + 4.42, Z, 0.17, '#ffdca0', 1, 8); } lamps.push(new THREE.Vector3(x, y + 4.42, z)); }
    // cuerda con farolitos
    for (let i = 0; i < ROPE.length - 1; i++) { const A = ROPE[i], B = ROPE[i + 1], m = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 3)); for (let j = 0; j < m; j++) { const u = j / m, x = A[0] + (B[0] - A[0]) * u, z = A[1] + (B[1] - A[1]) * u, y = H(x, z), x2 = A[0] + (B[0] - A[0]) * (j + 1) / m, z2 = A[1] + (B[1] - A[1]) * (j + 1) / m; k.cyl(x, y - 0.3, z, 0.06, 0.05, 1.35, '#7a5a40', 6); for (let q = 1; q < 7; q++) { const v = q / 7, X = x + (x2 - x) * v, Z = z + (z2 - z) * v, Y = Math.max(0, H(X, Z)) + 0.98 - 0.22 * Math.sin(v * Math.PI); (q % 2 ? g : k).ball(X, Y, Z, q % 2 ? 0.055 : 0.02, q % 2 ? (q % 4 === 1 ? '#ffd08a' : '#ff9fb6') : '#cdb896', 1, 6); } } }
    // rocas entre la arena y las construcciones del suroeste, y conchitas
    for (let i = 0; i < 46; i++) { const u = r(), x = -39 + u * 20 + (r() - 0.5) * 3, z = 8 + u * 24 + (r() - 0.5) * 3; rk.rock(x, H(x, z) - 0.03, z, 0.25 + r() * 0.7, ['#8c7a6e', '#9b8778', '#766459'][Math.floor(r() * 3)], i); }
    for (let i = 0; i < 22; i++) { const u = r(), x = -37 + u * 6 + (r() - 0.5) * 5, z = 3 + (r() - 0.5) * 6; rk.rock(x, Math.min(0.2, H(x, z)) - 0.02, z, 0.3 + r() * 0.75, i % 2 ? '#5c4a42' : '#6b564b', i); }
    for (let i = 0; i < 90; i++) { const x = -30 + r() * 60, z = -50 + r() * 60, y = H(x, z); if (y > 0.12 && y < 0.6) k.ball(x, y + 0.01, z, 0.03 + r() * 0.035, ['#f3e3d2', '#e9c3ad', '#d9d0c6'][Math.floor(r() * 3)], 0.5, 5); }
    return { solid: k.build(), stones: rk.build(), bulbs: g.build(), lamps };
  }, []);
  return (<group>
    <mesh geometry={solid} material={matte} castShadow receiveShadow />
    <mesh geometry={stones} material={rocky} castShadow receiveShadow />
    <mesh geometry={bulbs} material={glow} />
    <Halos points={lamps} size={3.4} color="#ffb765" pool />
  </group>);
}

/** Halos aditivos (sprites) y manchas de luz sobre la arena: parecen luces reales sin costo de iluminación. */
export function Halos({ points, size, color, pool = false, poolSize = 5.5, flicker = false }: { points: THREE.Vector3[]; size: number; color: string; pool?: boolean; poolSize?: number; flicker?: boolean }) {
  const mat = useRef<THREE.PointsMaterial>(null), pm = useRef<THREE.MeshBasicMaterial>(null);
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  const pools = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), undefined, points.length), o = new THREE.Object3D();
    points.forEach((p, i) => { o.position.set(p.x, Math.max(0.55, H(p.x, p.z)) + 0.3 * Math.min(1, poolSize / 5), p.z); if (poolSize < 3) o.position.y = H(p.x, p.z) + 0.04; o.scale.setScalar(poolSize * 2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false; return m;
  }, [points, poolSize]);
  useFrame(() => {
    const n = THREE.MathUtils.smoothstep(U.uNight.value, 0, 0.7), f = flicker ? 0.86 + 0.14 * Math.sin(U.uTime.value * 7) * Math.sin(U.uTime.value * 3.1) : 1;
    if (mat.current) mat.current.opacity = (0.16 + n * 0.62) * f;
    if (pm.current) pm.current.opacity = (flicker ? 0.05 + n * 0.3 : n * 0.24) * f;
  });
  return (<>
    <points geometry={geo} renderOrder={6}><pointsMaterial ref={mat} map={glowTexture()} color={color} size={size} transparent depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation /></points>
    {pool && <primitive object={pools} renderOrder={3}><meshBasicMaterial ref={pm} attach="material" map={glowTexture()} color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} polygonOffset polygonOffsetFactor={-4} /></primitive>}
  </>);
}

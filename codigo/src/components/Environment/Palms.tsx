import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { runtime } from '../../systems/runtime';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALMS } from '../../world/geography';
import { frond, frondDepth, trunk, trunkDepth } from '../../world/materials';
import { sandHeight } from '../../world/sdf';
import { rng } from '../../utils/textures';

const BROWN = new THREE.Color('#5a3f28');
/** Palmera de abanico estilizada; todas comparten dos geometrías instanciadas. */
function buildPalm() {
  const r = rng(31), fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const g = new THREE.PlaneGeometry(2.7, 1.05, 7, 2), p = g.attributes.position as THREE.BufferAttribute, droop = i < 9 ? 0.35 : i < 18 ? 0.95 : 1.75, up = i < 9 ? 1.05 : i < 18 ? 0.45 : -0.15;
    for (let k = 0; k < p.count; k++) { const u = (p.getX(k) + 1.35) / 2.7, v = p.getY(k); p.setXYZ(k, u * 2.3 * (1 - 0.22 * u * droop), u * up * 1.5 - u * u * droop * 1.45 - Math.abs(v) * 0.35, v * (1 - 0.15 * u)); }
    g.computeVertexNormals();
    // normales hacia arriba: evita hojas negras a contraluz
    const n = g.attributes.normal as THREE.BufferAttribute; for (let k = 0; k < n.count; k++) { const q = new THREE.Vector3(n.getX(k), Math.abs(n.getY(k)), n.getZ(k)).lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize(); n.setXYZ(k, q.x, q.y, q.z); }
    g.applyMatrix4(new THREE.Matrix4().makeRotationY((i / 26) * Math.PI * 2 * 5.37 + r() * 0.4).setPosition(0, 9.4 + (i < 9 ? 0.12 : 0), 0)); fronds.push(g);
  }
  const parts: THREE.BufferGeometry[] = [], col = new THREE.Color();
  const t = new THREE.CylinderGeometry(0.13, 0.22, 9.5, 12, 48); t.translate(0, 4.75, 0);
  const p = t.attributes.position as THREE.BufferAttribute, c = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) { const y = p.getY(k), ring = Math.round(y / 0.198) % 2; const s = (ring ? 1.05 : 0.96) * (1 + 0.28 * Math.exp(-y * 1.6)); p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); col.set(ring ? '#8a7a68' : '#65574a').multiplyScalar(0.86 + r() * 0.24).lerp(BROWN, THREE.MathUtils.smoothstep(y, 6.6, 8.6)).toArray(c, k * 3); }
  t.setAttribute('color', new THREE.BufferAttribute(c, 3)); t.computeVertexNormals(); parts.push(t);
  // hojas secas que cuelgan bajo la copa
  for (let i = 0; i < 34; i++) { const a = r() * 6.283, l = 0.9 + r() * 1.1, g = new THREE.PlaneGeometry(0.2 + r() * 0.16, l, 1, 3), q = g.attributes.position as THREE.BufferAttribute, cc = new Float32Array(q.count * 3); g.translate(0, -l / 2, 0); for (let k = 0; k < q.count; k++) { const u = -q.getY(k) / l; q.setZ(k, 0.16 + Math.sin(u * 2.2) * 0.34); q.setX(k, q.getX(k) * (1.25 - u * 0.9)); col.set('#8a6a43').lerp(BROWN, r() * 0.7).multiplyScalar(1 - u * 0.25).toArray(cc, k * 3); } g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.computeVertexNormals(); g.applyMatrix4(new THREE.Matrix4().makeRotationY(a).setPosition(0, 9.35 - r() * 0.8, 0)); parts.push(g); }
  return { leaves: mergeGeometries(fronds, false)!, stem: mergeGeometries(parts, false)! };
}

export function Palms({ shadows }: { shadows: boolean }) {
  const { leaves, stem } = useMemo(buildPalm, []), a = useRef<THREE.InstancedMesh>(null), b = useRef<THREE.InstancedMesh>(null);
  const mats = useMemo(() => ({ f: frond(), t: trunk(), fd: frondDepth(), td: trunkDepth() }), []);
  useEffect(() => {
    const r = rng(8), o = new THREE.Object3D();
    PALMS.forEach(([x, z], i) => {
      const s = 0.86 + r() * 0.34; o.position.set(x, sandHeight(x, z), z); o.rotation.set((r() - 0.5) * 0.09, r() * 6.28, (r() - 0.5) * 0.09); o.scale.set(s * 0.95, s, s * 0.95); o.updateMatrix();
      a.current!.setMatrixAt(i, o.matrix); b.current!.setMatrixAt(i, o.matrix);
    });
    a.current!.instanceMatrix.needsUpdate = b.current!.instanceMatrix.needsUpdate = true;
    a.current!.computeBoundingSphere(); b.current!.computeBoundingSphere();
    return () => { mats.f.dispose(); mats.t.dispose(); mats.fd.dispose(); mats.td.dispose(); };
  }, [mats]);
  // sin palmeras cerca (por ejemplo, en la escena final) no se gasta en su sombra
  useFrame(() => { const f = runtime.focus, near = shadows && PALMS.some(([x, z]) => (x - f.x) ** 2 + (z - f.z) ** 2 < 32 * 32); if (a.current && b.current && a.current.castShadow !== near) a.current.castShadow = b.current.castShadow = near; });
  return (<>
    <instancedMesh ref={a} args={[leaves, mats.f, PALMS.length]} customDepthMaterial={mats.fd} castShadow={shadows} />
    <instancedMesh ref={b} args={[stem, mats.t, PALMS.length]} customDepthMaterial={mats.td} castShadow={shadows} />
  </>);
}

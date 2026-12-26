import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { heartPoint } from '../../world/layout';
import { drawnHeight } from '../../world/sdf';
import { SUN_AZ } from '../../world/geography';
import { U } from '../../world/uniforms';
import { glowTexture, petalTexture, rng } from '../../utils/textures';

/** cuánto se ahueca, cuánto se enrolla el borde de arriba, ondulación, y si cayó boca abajo */
const SHAPES = [
  { cup: 0.62, lip: 0.5, wave: 0.045, flip: false, share: 0.36 },
  { cup: 1.05, lip: 0.15, wave: 0.03, flip: false, share: 0.2 },
  { cup: 0.55, lip: 0.35, wave: 0.05, flip: true, share: 0.26 },
  { cup: 0.24, lip: 1.0, wave: 0.075, flip: false, share: 0.18 },
];

/** Pétalo de rosa: base angosta, parte alta ancha y redondeada con una leve hendidura, ahuecado y con el borde vuelto. */
function buildPetal(s: (typeof SHAPES)[number], nu: number, nv: number) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv; let low = 9;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i) * 2 - 1, v = uv.getY(i), w = 0.54 * Math.max(0.12, v) ** 0.62 * (1 - 0.13 * v ** 3), x = u * w;
    const y = v * (1 - 0.2 * u * u * v) - 0.05 * Math.exp(-((u / 0.3) ** 2)) * v ** 4 - 0.5, edge = Math.max(0, v - 0.72) / 0.28;
    let h = s.cup * (x * x * 0.62 + (y + 0.08) ** 2 * 0.34) - s.lip * edge * edge * 0.085 + s.wave * Math.sin(u * 4.6 + v * 3) * v * v; if (s.flip) h = -h;
    p.setXYZ(i, x, h, -y); low = Math.min(low, h);
  }
  g.translate(0, -low, 0); g.computeVertexNormals(); return g;
}

/**
 * PÉTALOS DE ROSA
 * El corazón se dibuja con pétalos sueltos: más juntos al centro del trazo y cada vez más escasos hacia los bordes,
 * con algunos que se fueron lejos. Cada uno sigue la inclinación de la arena y tiene su propio rojo.
 */
export function RosePetals({ detail }: { detail: number }) {
  const { group, dispose } = useMemo(() => {
    const r = rng(214), count = [620, 1000, 1350][detail], nu = detail ? 6 : 4, nv = detail ? 6 : 4, gauss = () => (r() + r() + r() + r() - 2) * 0.86;
    // recorrido parejo del contorno
    const line = Array.from({ length: 401 }, (_, i) => heartPoint(i / 400)), acc = [0]; for (let i = 1; i < line.length; i++) acc.push(acc[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const at = (s: number) => { let lo = 0, hi = 400; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= s) lo = m; else hi = m; } const k = (s - acc[lo]) / (acc[hi] - acc[lo] || 1), a = line[lo], b = line[hi], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [a[0] + dx * k, a[1] + dz * k, -dz / l, dx / l]; };

    const mat = new THREE.MeshStandardMaterial({ map: petalTexture(), roughness: 0.85, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: U.uTime, uNight: U.uNight, uSunDir: U.uSunDir });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vV;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vV = uv.y; { float ph = instanceMatrix[3].x * 9.0 + instanceMatrix[3].z * 13.0, gust = smoothstep(0.55, 1.0, sin(uTime * 0.7 + instanceMatrix[3].x * 0.8 + instanceMatrix[3].z * 0.5)); // la brisa pasa en ráfagas y apenas levanta las puntas
          transformed.y += smoothstep(0.35, 1.0, uv.y) * (0.012 + 0.07 * gust) * (0.5 + 0.5 * sin(uTime * 5.2 + ph)); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform vec3 uSunDir; varying float vV;').replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.22, 0.19), smoothstep(0.16, 0.0, vV) * 0.45); // base más clara
        diffuseColor.rgb *= 0.86 + 0.26 * vV;`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.18; // aterciopelado: casi sin reflejo')
        .replace('#include <emissivemap_fragment>', `
        { vec3 N = normalize(normal), V = normalize(vViewPosition); float velvet = pow(1.0 - abs(dot(N, V)), 2.4), back = max(-dot(N, normalize((viewMatrix * vec4(uSunDir.x, uSunDir.y + 0.15, uSunDir.z, 0.0)).xyz)), 0.0), night = smoothstep(0.1, 0.8, uNight);
          totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.30, 0.40) * back * 0.55 * (1.0 - night) + mix(0.08, 0.20, night)) + vec3(0.30, 0.050, 0.055) * velvet * mix(0.50, 0.16, night); }`);
    };
    const shade = new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#1a0a08', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    // la textura es blanca con alfa: solo oscurece la arena bajo cada pétalo
    const group = new THREE.Group(), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), c = new THREE.Color(), blobs: THREE.Matrix4[] = [];
    const total = acc[400], stops = SHAPES.map((s) => s.share);
    const lists: { m: THREE.Matrix4; c: THREE.Color }[][] = SHAPES.map(() => []);
    for (let i = 0; i < count; i++) {
      const stray = r(), s = ((i + r()) / count) * total, [x0, z0, nx, nz] = at(s), breathe = 0.75 + 0.45 * Math.sin(s * 2.1) * Math.sin(s * 0.83 + 1), off = gauss() * (stray < 0.06 ? 0.72 : stray < 0.26 ? 0.36 : 0.165) * breathe;
      const x = x0 + nx * off, z = z0 + nz * off, e = 0.12, y = drawnHeight(x, z, detail);
      n.set(drawnHeight(x - e, z, detail) - drawnHeight(x + e, z, detail), 2 * e, drawnHeight(x, z - e, detail) - drawnHeight(x, z + e, detail)).normalize();
      const size = 0.066 * (0.74 + r() * 0.5); let k = 0, a = r(); while (k < 3 && a > stops[k]) a -= stops[k++];
      const rest = Math.abs(off) < 0.12 ? r() * 0.012 : 0; // los del centro se apoyan unos en otros
      o.position.set(x, y + 0.0015 + rest, z); q.setFromUnitVectors(up, n); o.quaternion.setFromEuler(new THREE.Euler((r() - 0.5) * (0.24 + rest * 34), r() * 6.283, (r() - 0.5) * (0.24 + rest * 34), 'YXZ')).premultiply(q); o.scale.setScalar(size); o.updateMatrix();
      c.setHSL(0.968 + r() * 0.02, 0.88 + r() * 0.09, 0.215 + r() * 0.10); lists[k].push({ m: o.matrix.clone(), c: c.clone() });
      o.position.set(x - SUN_AZ[0] * 0.012, y + 0.004, z - SUN_AZ[1] * 0.012); o.quaternion.copy(q); o.scale.set(size * 2.1, 1, size * 2.1); o.updateMatrix(); blobs.push(o.matrix.clone());
    }
    const meshes: THREE.InstancedMesh[] = [];
    const ground = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade, blobs.length); blobs.forEach((m, i) => ground.setMatrixAt(i, m)); ground.renderOrder = 2; meshes.push(ground);
    SHAPES.forEach((s, k) => { const m = new THREE.InstancedMesh(buildPetal(s, nu, nv), mat, lists[k].length); lists[k].forEach((e, i) => { m.setMatrixAt(i, e.m); m.setColorAt(i, e.c); }); m.receiveShadow = true; meshes.push(m); });
    meshes.forEach((m) => { m.computeBoundingSphere(); group.add(m); });
    return { group, dispose: () => { meshes.forEach((m) => { m.geometry.dispose(); m.dispose(); }); mat.dispose(); shade.dispose(); } };
  }, [detail]);
  useEffect(() => dispose, [dispose]);
  return <primitive object={group} />;
}

import { useMemo } from 'react';
import * as THREE from 'three';
import { NOISE_GLSL } from '../../shaders/sky.glsl';
import { waterNoise } from '../../utils/textures';
import { photo } from '../../world/photos';
import { distanceToPolyline, farSdf, insidePolygon, NEAR, nearSdf, sandGrid, sandHeight } from '../../world/sdf';
import { LAWNS, OCTAGON_PATH, PARK, PROMENADE } from '../../world/geography';
import { U } from '../../world/uniforms';

/** Arena de la esquina (malla fina con humedad y espuma) y resto del litoral (malla gruesa). */
export function Terrain({ detail }: { detail: number }) {
  const near = useMemo(() => {
    const n = sandGrid(detail), g = new THREE.PlaneGeometry(NEAR.w - 4, NEAR.d - 4, n, n);
    g.rotateX(-Math.PI / 2); g.translate(NEAR.x + NEAR.w / 2, 0, NEAR.z + NEAR.d / 2);
    const p = g.attributes.position as THREE.BufferAttribute, z = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getZ(i); p.setY(i, sandHeight(x, y));
      // zona: 0 arena, 1 césped, 2 pavimento, 3 suelo urbano
      const prom = distanceToPolyline(x, y, PROMENADE);
      const inner = x > prom.x && prom.d > 1.6 && y > -130;
      z[i] = inner ? 3 : 0;
    }
    g.setAttribute('zone', new THREE.BufferAttribute(z, 1)); g.computeVertexNormals(); return g;
  }, [detail]);

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95 }); m.customProgramCacheKey = () => `arena-${detail}`;
    m.onBeforeCompile = (s) => {
      s.defines = { ...s.defines, ARENA: detail };
      Object.assign(s.uniforms, { uTime: U.uTime, uNight: U.uNight, uSunDir: U.uSunDir, tNear: { value: nearSdf.texture }, uNear: { value: new THREE.Vector4(nearSdf.min.x, nearSdf.min.y, nearSdf.size.x, nearSdf.size.y) }, tSand: { value: photo('arena') }, tRelief: { value: photo('relieve') }, tSlab: { value: photo('losas') }, tNoise: { value: waterNoise() } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float zone; varying float vZone; varying vec3 vWp; varying vec3 vNw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vZone = zone; vWp = position; vNw = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vZone; varying vec3 vWp; varying vec3 vNw; uniform float uTime, uNight; uniform vec3 uSunDir; uniform sampler2D tNear, tSand, tRelief, tSlab, tNoise; uniform vec4 uNear;
        float gWet, gPit; vec2 gTilt; ${NOISE_GLSL}
        const mat2 R1 = mat2(0.8192, 0.5736, -0.5736, 0.8192);
        // Derivadas calculadas una vez: así cada lectura puede saltarse donde no aporta, sin costuras.
        vec2 gX, gY;
        #define LEE(t, uv, k) textureGrad(t, uv, gX * (k), gY * (k))
        // dos capas de pisadas, giradas y a distinta escala, que se relevan para que nunca se note la repetición
        vec3 relief(vec2 p, float m) {
          vec3 a = vec3(0.0), b = vec3(0.0);
          if (m < 0.98) a = LEE(tRelief, p / 2.7, 0.37).rgb * 2.0 - 1.0;
          if (m > 0.02) { b = LEE(tRelief, R1 * p / 4.1 + 0.37, 0.244).rgb * 2.0 - 1.0; b.xy = b.xy * R1; }
          return mix(a, b, m);
        }`)
        .replace('#include <color_fragment>', `
          vec2 P = vWp.xz; float view = length(cameraPosition - vWp); gX = dFdx(P); gY = dFdy(P); gTilt = vec2(0.0); gPit = 0.0;
          float d = texture2D(tNear, (P - uNear.xy) / uNear.zw).r;
          vec2 nz = vec2(texture2D(tNoise, P * 0.013).b, texture2D(tNoise, P * 0.09).b); float mid = nz.y, big = nz.x * 0.7 + mid * 0.3;
          float reach = 2.3 + 1.0 * sin(uTime * 0.62 + vnoise(P * 0.045 + 3.0) * 5.0 + 0.4) + 0.7 * mid;
          gWet = 1.0 - smoothstep(reach - 0.4, reach + 1.3, d);
          float damp = 1.0 - smoothstep(2.5, 7.0, d + big * 2.0), trod = mix(0.25, 1.0, smoothstep(3.0, 9.0, d)) * mix(0.42, 1.0, smoothstep(0.38, 0.62, big)) * (1.0 - gWet);
          float tw = smoothstep(1.2, 2.4, vZone);
          // color: foto de arena a varias escalas (granos de cerca, manchas de lejos)
          vec3 c = LEE(tSand, P.yx / 7.3 + 0.21, 0.137).rgb;
          if (view < 60.0) c *= mix(LEE(tSand, R1 * P / 1.9, 0.526).rgb / vec3(0.434, 0.369, 0.292), vec3(1.0), smoothstep(38.0, 60.0, view));
          #if ARENA > 0
            if (view < 8.0) c *= mix(vec3(1.0), LEE(tSand, P / 0.42, 2.38).rgb / vec3(0.434, 0.369, 0.292), 0.55 * smoothstep(8.0, 2.5, view));
          #endif
          c *= vec3(1.50, 1.42, 1.10) * (0.90 + 0.22 * big);
          if (trod > 0.02 && view < 70.0 && tw < 0.99) {
            float mixer = smoothstep(0.42, 0.62, mid), fade = smoothstep(70.0, 45.0, view); vec3 rl = relief(P, mixer); gTilt = rl.xy * trod * fade * (1.0 - tw);
            c *= 1.0 + 0.30 * rl.z * trod * fade;                          // hoyos más oscuros, bordes más claros
            #if ARENA > 0
              // sombra propia de las pisadas con el sol bajo
              if (view < 26.0 && uNight < 0.7) { float h2 = relief(P + normalize(uSunDir.xz) * 0.13, mixer).z; gPit = smoothstep(0.10, 0.75, h2 - rl.z) * trod * (1.0 - smoothstep(0.1, 0.7, uNight)) * smoothstep(26.0, 9.0, view); c *= 1.0 - 0.36 * gPit; }
            #endif
          }
          vec3 wet = c * vec3(0.36, 0.33, 0.33);
          c = mix(c, c * vec3(0.72, 0.68, 0.66), damp); c = mix(c, wet, gWet * 0.92);
          // línea de algas y restos que deja la marea
          if (d < 7.5 && d > 1.5) { float line = d - (4.1 + 1.3 * mid + 0.5 * sin(P.x * 0.31 + P.y * 0.22)), weed = exp(-line * line * 3.2) * smoothstep(0.55, 0.66, LEE(tNoise, P * 0.21, 0.21).b * 0.42 + LEE(tNoise, P * 1.15, 1.15).b * 0.33 + LEE(tNoise, P.yx * 3.7, 3.7).b * 0.25);
            c = mix(c, vec3(0.060, 0.046, 0.030), weed * 0.6 * (1.0 - gWet)); }
          if (tw > 0.0) c = mix(c, LEE(tSlab, P / 6.0, 0.1667).rgb * vec3(0.62, 0.56, 0.50) * (0.75 + 0.4 * big), tw);
          diffuseColor.rgb = c;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.42, gWet);')
        .replace('#include <normal_fragment_maps>', `
          { vec3 nw = normalize(normalize(vNw) + vec3(gTilt.x, 0.0, gTilt.y) * 1.25 / (1.0 + view * 0.035)); normal = normalize(mat3(viewMatrix) * nw); }`)
        .replace('#include <emissivemap_fragment>', `
          { vec3 V = normalize(cameraPosition - vWp); float fr = pow(1.0 - max(V.y, 0.0), 4.0);
            // película de agua: devuelve el cielo
            totalEmissiveRadiance += mix(vec3(0.62, 0.34, 0.33), vec3(0.030, 0.030, 0.070), smoothstep(0.0, 0.8, uNight)) * gWet * fr * 0.42;
            #if ARENA > 0
              // granos de cuarzo que destellan mirando hacia el sol
              float near1 = smoothstep(7.0, 2.0, view); if (near1 > 0.0) { vec2 g = floor(P * 150.0); float k = hash21(g); totalEmissiveRadiance += vec3(1.0, 0.78, 0.5) * 0.65 * step(0.9984, k) * near1 * (1.0 - gWet) * (1.0 - uNight) * (0.25 + pow(max(dot(-V, normalize(uSunDir)), 0.0), 3.0) * 1.3) * (1.0 - gPit); }
            #endif
          }`);
    };
    return m;
  }, [detail]);

  const far = useMemo(() => {
    const step = detail > 1 ? 11 : 15, x0 = -480, z0 = -940, nx = Math.floor(1080 / step), nz = Math.floor(1240 / step);
    const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, d = farSdf.sample(x, z);
      const inNear = x > NEAR.x + 6 && x < NEAR.x + NEAR.w - 8 && z > NEAR.z + 6 && z < NEAR.z + NEAR.d - 8;
      const rocky = x < -45 && z > -110;
      let y = d < 0 ? Math.max(-4, d * 0.2) : Math.min(rocky ? 2.2 : 1.25, d * (rocky ? 0.35 : 0.06));
      if (rocky && d > 0 && d < 16) y += Math.abs(Math.sin(x * 0.9) * Math.cos(z * 1.1)) * 1.1;
      if (inNear) y = -5;
      pos.push(x, y, z);
      if (rocky) c.set(d < 14 ? '#43352f' : '#a8937c'); else if (d < 42) c.set('#c9b79d'); else if (d < 66) c.set('#6b7a48'); else c.set('#8b7763');
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }, [detail]);

  const lawn = useMemo(() => [...LAWNS, PARK].map((poly) => {
    const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    let g: THREE.BufferGeometry = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);
    g = subdivide(subdivide(subdivide(g)));
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, sandHeight(p.getX(i), p.getZ(i)) + (insidePolygon(p.getX(i), p.getZ(i), PARK) ? 0.16 : 0.09));
    g.computeVertexNormals(); return g;
  }), []);
  const lawnMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    m.onBeforeCompile = (s) => {
      s.uniforms.tGrass = { value: photo('pasto') };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform sampler2D tGrass; ${NOISE_GLSL}`)
        .replace('#include <color_fragment>', 'float a = vnoise(vWp.xz * 0.35); vec3 g1 = texture2D(tGrass, vWp.xz / 1.7).rgb, g2 = texture2D(tGrass, vWp.zx / 5.9 + 0.3).rgb; diffuseColor.rgb = g1 * (g2 / vec3(0.18, 0.205, 0.09)) * mix(vec3(0.62, 0.92, 0.42), vec3(1.05, 1.08, 0.62), a);');
    };
    return m;
  }, []);

  return (
    <group>
      <mesh geometry={near} material={material} receiveShadow />
      <mesh geometry={far}><meshStandardMaterial vertexColors roughness={1} /></mesh>
      {lawn.map((g, i) => <mesh key={i} geometry={g} material={lawnMat} receiveShadow />)}
      <Ribbon points={PROMENADE} width={3.4} color="#e8ddd0" lift={0.22} paved />
      <Ribbon points={PROMENADE} width={1.5} offset={2.6} color="#3f6f8f" lift={0.2} />
      <Ribbon points={OCTAGON_PATH} width={1.9} color="#e2d3c0" lift={0.1} paved />
    </group>
  );
}

function subdivide(g: THREE.BufferGeometry) {
  const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position.array, out: number[] = [];
  for (let i = 0; i < p.length; i += 9) {
    const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], c = [p[i + 6], p[i + 7], p[i + 8]];
    const m = (u: number[], v: number[]) => u.map((q, k) => (q + v[k]) / 2), ab = m(a, b), bc = m(b, c), ca = m(c, a);
    out.push(...a, ...ab, ...ca, ...ab, ...b, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca);
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return r;
}

/** Cinta de pavimento que sigue una curva y se apoya en la arena. */
function Ribbon({ points, width, color, lift, offset = 0, paved = false }: { paved?: boolean; points: readonly (readonly [number, number])[]; width: number; color: string; lift: number; offset?: number }) {
  const g = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const n = Math.max(12, Math.ceil(curve.getLength() / 1.6)), pos: number[] = [], uv: number[] = [], idx: number[] = [], len = curve.getLength();
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), nx = -t.z, nz = t.x;
      const cx = p.x + nx * offset, cz = p.z + nz * offset, y = Math.max(0.5, sandHeight(cx, cz)) + lift;
      for (const [s, dy] of [[-1, -0.6], [-1, 0], [1, 0], [1, -0.6]]) uv.push(s * width / 2 + dy * Math.sign(s) * -1, (i / n) * len), pos.push(cx + nx * s * width / 2, y + dy, cz + nz * s * width / 2);
      if (i < n) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 4; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const flat = geo.toNonIndexed(); flat.computeVertexNormals(); return flat;
  }, [points, width, lift, offset]);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }); if (!paved) return m;
    m.map = photo('losas'); m.customProgramCacheKey = () => 'paseo';
    m.onBeforeCompile = (s) => {
      // losas de 85 cm; cada 7 m, una franja de adoquín gris con borde rojizo, como en el paseo de Cavancha
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', 'vMapUv = uv / 3.4;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        vec2 q = vMapUv * 3.4; float k = abs(fract(q.y / 7.0) - 0.5) * 7.0; vec4 sampledDiffuseColor = texture2D(map, vMapUv); vec3 t = sampledDiffuseColor.rgb;
        if (k < 0.62) { vec2 c = fract(q / 0.155); float j = smoothstep(0.0, 0.10, min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y))); t = texture2D(map, q / 0.9).rgb * vec3(0.44, 0.45, 0.44) * mix(0.45, 1.0, j); }
        else if (k < 0.80) t = texture2D(map, q / 1.1).rgb * vec3(0.62, 0.30, 0.25);
        diffuseColor.rgb *= t;`);
    };
    return m;
  }, [color, paved]);
  return <mesh geometry={g} material={mat} receiveShadow />;
}

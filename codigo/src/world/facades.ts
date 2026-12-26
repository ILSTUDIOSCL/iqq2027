import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL } from '../shaders/sky.glsl';
import { photo } from './photos';
import { U } from './uniforms';

export type Style = 'franjas' | 'grilla' | 'terracota' | 'gris' | 'hotel';
/** pisos y módulos que trae cada textura, tamaño real de un módulo y dónde está la ventana dentro de él [x0, x1, y0, y1] */
export const STYLES: Record<Style, { cols: number; rows: number; bay: number; floor: number; win: [number, number, number, number] }> = {
  franjas: { cols: 4, rows: 5, bay: 4.4, floor: 3, win: [0.09, 0.91, 0.17, 0.69] },
  grilla: { cols: 6, rows: 5, bay: 3.2, floor: 3, win: [0.26, 0.79, 0.30, 0.57] },
  terracota: { cols: 4, rows: 5, bay: 4.4, floor: 3, win: [0.30, 0.70, 0.70, 0.94] },
  gris: { cols: 5, rows: 5, bay: 3.9, floor: 3, win: [0.09, 0.91, 0.22, 0.88] },
  hotel: { cols: 6, rows: 3, bay: 3.2, floor: 3.2, win: [0.235, 0.80, 0.27, 0.89] },
};

const cache = new Map<Style, THREE.MeshStandardMaterial>();
/** Fachada: foto repetida por módulos, ventanas que se encienden una a una y vidrios que devuelven el atardecer. */
export function facade(style: Style) {
  let m = cache.get(style); if (m) return m; const s = STYLES[style], w = s.win.map((v) => v.toFixed(3));
  m = new THREE.MeshStandardMaterial({ vertexColors: true, map: photo(style), roughness: 0.82 }); m.customProgramCacheKey = () => `fachada-${style}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight; sh.uniforms.uSunDir = U.uSunDir;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; flat varying float vSeed; varying vec2 vCell; varying vec3 vWn; varying float vHigh;')
      .replace('#include <uv_vertex>', `vCell = uv; vSeed = seed; vMapUv = uv / vec2(${s.cols.toFixed(1)}, ${s.rows.toFixed(1)});`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWn = normalize(mat3(modelMatrix) * normal); vHigh = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        flat varying float vSeed; varying vec2 vCell; varying vec3 vWn; varying float vHigh; uniform float uNight; uniform vec3 uSunDir; float gLit; float gGlass; ${NOISE_GLSL}
        float rnd(vec3 p){ uvec3 v = uvec3(p) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; return float((v.x ^ v.y) >> 8u) / 16777216.0; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // Todo lo que decide si una ventana está encendida sale de números enteros (edificio, piso, módulo):
        // el valor es idéntico en cada pixel y en cada cuadro, así ninguna luz titila.
        vec2 cell = floor(vCell), f = fract(vCell); float lum = dot(sampledDiffuseColor.rgb, vec3(0.33));
        vec2 id = floor(mod(cell + 0.5, 64.0)); float r1 = rnd(vec3(id, vSeed)), r2 = rnd(vec3(id.yx + 71.0, vSeed + 13.0));
        // bordes del ancho de un pixel; a lo lejos, cuando no caben, la fachada tiende a su brillo promedio
        vec2 px = fwidth(vCell), lo = vec2(${w[0]}, ${w[2]}), hi = vec2(${w[1]}, ${w[3]}), e = max(px, vec2(0.004));
        vec2 cover = clamp((f - lo) / e + 0.5, 0.0, 1.0) * clamp((hi - f) / e + 0.5, 0.0, 1.0); float win = cover.x * cover.y, far = smoothstep(0.30, 0.75, max(px.x, px.y));
        gGlass = win * smoothstep(0.30, 0.10, lum); 
        // cada departamento enciende a su hora
        float on = step(r1, 0.50) * smoothstep(0.02 + 0.55 * r2, 0.16 + 0.55 * r2, uNight * 0.9 + 0.05);
        gLit = mix(win * on * (0.16 + 2.3 * lum + 0.24 * smoothstep(${w[2]}, ${w[3]}, f.y)) * (0.55 + 0.75 * rnd(vec3(id + 31.0, vSeed + 3.0))), 0.17 * smoothstep(0.05, 0.6, uNight), far);
        // suciedad y variación entre edificios; zócalo más oscuro
        diffuseColor.rgb *= 0.90 + 0.16 * vnoise(vec2(vCell.x * 1.3 + vSeed * 9.0, vCell.y * 0.35)); diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 7.0, vHigh));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.35, gGlass);')
      .replace('#include <emissivemap_fragment>', `
        { vec3 warm = mix(mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.74, 0.44), rnd(vec3(id + 9.0, vSeed + 5.0))), vec3(0.62, 0.78, 1.0), step(0.9, r2));
          totalEmissiveRadiance += warm * gLit * 0.72;
          // reflejo del cielo en los vidrios, con cada ventana apuntando apenas distinto
          vec3 V = normalize(cameraPosition - vWp3), n = normalize(vWn + vec3(r1 - 0.5, (r2 - 0.5) * 0.5, r2 - r1) * 0.10), R = reflect(-V, n);
          float sun = pow(max(dot(R, normalize(vec3(uSunDir.x, uSunDir.y + 0.08, uSunDir.z))), 0.0), 10.0), up = clamp(R.y * 1.6 + 0.35, 0.0, 1.0);
          vec3 sky = mix(vec3(0.80, 0.42, 0.34), vec3(0.24, 0.20, 0.42), up) + vec3(2.6, 1.25, 0.45) * sun;
          totalEmissiveRadiance += gGlass * mix(sky, vec3(0.02, 0.022, 0.05), smoothstep(0.0, 0.75, uNight)) * (0.30 + 0.5 * pow(1.0 - abs(dot(V, n)), 3.0)) * (1.0 - min(gLit, 1.0)); }`);
    sh.vertexShader = sh.vertexShader.replace('varying float vHigh;', 'varying float vHigh; varying vec3 vWp3;').replace('vHigh = position.y;', 'vHigh = position.y; vWp3 = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('varying float vHigh;', 'varying float vHigh; varying vec3 vWp3;');
  };
  cache.set(style, m); return m;
}

/** compensa lo claro u oscuro de cada foto bajo la luz del atardecer */
const GAIN: Record<Style, number> = { franjas: 1.12, grilla: 1.05, terracota: 1.7, gris: 1.45, hotel: 1.15 };
/** Junta los muros de muchos edificios: una malla por estilo. */
export class Walls {
  private parts: Record<Style, THREE.BufferGeometry[]> = { franjas: [], grilla: [], terracota: [], gris: [], hotel: [] };
  private n = 0;
  private push(style: Style, g: THREE.BufferGeometry, tint: string) {
    const c = new THREE.Color(tint).multiplyScalar(GAIN[style]), k = g.attributes.position.count, col = new Float32Array(k * 3), sd = new Float32Array(k); this.n++;
    for (let i = 0; i < k; i++) { c.toArray(col, i * 3); sd[i] = (this.n * 37) % 251; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('seed', new THREE.BufferAttribute(sd, 1)); this.parts[style].push(g);
  }
  /** Cuatro muros de una torre rectangular apoyada en y. */
  box(style: Style, x: number, y: number, z: number, w: number, h: number, d: number, rot: number, tint = '#ffffff') {
    const s = STYLES[style], fl = Math.max(1, Math.round(h / s.floor)), P: number[] = [], N: number[] = [], T: number[] = [], cs = Math.cos(rot), sn = Math.sin(rot);
    const off = Math.floor(((this.n * 7) % 5));
    for (const [nx, nz, len, dep] of [[0, 1, w, d], [1, 0, d, w], [0, -1, w, d], [-1, 0, d, w]] as const) {
      const tx = nz, tz = -nx, b = Math.max(1, Math.round(len / s.bay)), pt = (u: number, v: number) => { const lx = nx * dep / 2 + tx * (u - 0.5) * len, lz = nz * dep / 2 + tz * (u - 0.5) * len; P.push(x + lx * cs + lz * sn, y + v * h, z - lx * sn + lz * cs); N.push(nx * cs + nz * sn, 0, -nx * sn + nz * cs); T.push(u * b + off, v * fl + off); };
      pt(0, 0); pt(1, 0); pt(1, 1); pt(0, 0); pt(1, 1); pt(0, 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); this.push(style, g, tint);
  }
  /** Torre cilíndrica. */
  drum(style: Style, x: number, y: number, z: number, r: number, h: number, tint = '#ffffff', seg = 28) {
    const s = STYLES[style], g = new THREE.CylinderGeometry(r, r, h, seg, 1, true).toNonIndexed(), uv = g.attributes.uv as THREE.BufferAttribute, b = Math.round((Math.PI * 2 * r) / s.bay), fl = Math.round(h / s.floor);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * b, uv.getY(i) * fl); g.translate(x, y + h / 2, z); this.push(style, g, tint);
  }
  build() { return (Object.keys(this.parts) as Style[]).filter((s) => this.parts[s].length).map((style) => { const geometry = mergeGeometries(this.parts[style], false)!; this.parts[style].forEach((g) => g.dispose()); return { style, geometry }; }); }
}

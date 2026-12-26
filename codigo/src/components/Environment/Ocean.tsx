import { useMemo } from 'react';
import * as THREE from 'three';
import { CAUSTICS_GLSL } from '../../shaders/caustics.glsl';
import { NOISE_GLSL, SKY_GLSL } from '../../shaders/sky.glsl';
import { waterNoise } from '../../utils/textures';
import { farSdf, nearSdf } from '../../world/sdf';
import { MAX_FLASHES, U } from '../../world/uniforms';

/** Malla polar: densa junto a la orilla y gruesa en el horizonte. */
function polarGrid(rings: number, segs: number, cx: number, cz: number, rMax: number) {
  const pos: number[] = [cx, 0, cz], idx: number[] = [];
  for (let i = 1; i <= rings; i++) {
    const t = i / rings, r = 62 * t + rMax * Math.pow(t, 7);
    for (let s = 0; s < segs; s++) { const a = (s / segs) * Math.PI * 2; pos.push(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r); }
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let i = 1; i < rings; i++) for (let s = 0; s < segs; s++) {
    const a = 1 + (i - 1) * segs + s, b = 1 + (i - 1) * segs + ((s + 1) % segs), c = a + segs, d = b + segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

const COMMON = /* glsl */ `
uniform float uTime; uniform sampler2D tNear, tFar; uniform vec4 uNear, uFar;
float shore(vec2 p){
  vec2 a = (p - uNear.xy) / uNear.zw;
  if (a.x > 0.01 && a.x < 0.99 && a.y > 0.01 && a.y < 0.99) return texture2D(tNear, a).r;
  return texture2D(tFar, clamp((p - uFar.xy) / uFar.zw, 0.0, 1.0)).r;
}
`;

export function Ocean({ detail }: { detail: number }) {
  const geometry = useMemo(() => polarGrid(detail > 1 ? 130 : 90, detail > 1 ? 180 : 120, -22, -26, 2600), [detail]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, defines: { ESPEJO_TOMAS: detail > 1 ? 4 : detail > 0 ? 2 : 1, CAUSTICAS: 1, CAUSTICAS_ONDAS: detail > 1 ? 8 : detail > 0 ? 7 : 5 },
    uniforms: {
      ...U, tNear: { value: nearSdf.texture }, tFar: { value: farSdf.texture }, tNoise: { value: waterNoise() },
      uNear: { value: new THREE.Vector4(nearSdf.min.x, nearSdf.min.y, nearSdf.size.x, nearSdf.size.y) },
      uFar: { value: new THREE.Vector4(farSdf.min.x, farSdf.min.y, farSdf.size.x, farSdf.size.y) },
    },
    vertexShader: /* glsl */ `
      ${COMMON} ${NOISE_GLSL}
      varying vec3 vW; varying vec3 vN; varying float vOff; varying float vCrest;
      float height(vec2 p, out float crest){
        float off = -shore(p), o = max(off, 0.0), t = uTime;
        float swell = 0.15 * sin(dot(p, vec2(0.115, 0.075)) + t * 0.75) + 0.09 * sin(dot(p, vec2(-0.05, 0.19)) + t * 1.05) + 0.055 * sin(dot(p, vec2(0.33, 0.21)) + t * 1.6) + 0.035 * sin(dot(p, vec2(-0.41, 0.36)) + t * 2.1);
        // Rompientes que avanzan hacia la arena
        float n = vnoise(p * 0.045 + 3.0) * 5.0;
        float ph = sin(o * 0.42 + t * 0.62 + n);
        float zone = smoothstep(1.5, 7.0, o) * (1.0 - smoothstep(20.0, 40.0, o));
        crest = pow(max(ph, 0.0), 5.0) * zone;
        float wash = 0.055 * sin(t * 0.62 + n) * (1.0 - smoothstep(0.0, 7.0, o));
        return swell * smoothstep(3.0, 42.0, o) + crest * 0.62 + wash;
      }
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0); float c, c1, c2; float e = 0.6;
        float h = height(w.xz, c), hx = height(w.xz + vec2(e, 0.0), c1), hz = height(w.xz + vec2(0.0, e), c2);
        w.y += h; vCrest = c; vOff = -shore(w.xz);
        vN = normalize(vec3(h - hx, e, h - hz)); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tNoise; uniform vec3 uFlashPos[${MAX_FLASHES}]; uniform vec3 uFlashCol[${MAX_FLASHES}];
      uniform sampler2D tMirror; uniform mat4 uMirror; uniform float uMirrorOn;
      ${COMMON} ${SKY_GLSL} ${NOISE_GLSL} ${CAUSTICS_GLSL}
      varying vec3 vW; varying vec3 vN; varying float vOff; varying float vCrest;
      // Estela luminosa que se estira hacia la cámara
      float streak(vec3 V, vec3 toL, vec3 N, float width){
        vec2 a = normalize(-V.xz), b = normalize(toL.xz);
        float side = a.x * b.y - a.y * b.x + N.x * 0.35 * b.y - N.z * 0.35 * b.x;
        return dot(a, b) > 0.0 ? exp(-side * side / (width * width)) : 0.0;
      }
      void main(){
        float off = shore(vW.xz) * -1.0;
        vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        float lod = 1.0 / (1.0 + dist * 0.012);
        vec3 n1 = texture2D(tNoise, vW.xz * 0.055 + uTime * vec2(0.012, 0.009)).rgb - 0.5;
        vec3 n2 = texture2D(tNoise, vW.xz * 0.021 + uTime * vec2(-0.007, 0.006)).rgb - 0.5;
        vec3 n3 = texture2D(tNoise, vW.xz * 0.19 + uTime * vec2(0.03, -0.02)).rgb - 0.5;
        vec2 rip = (n1.xy + n2.xy * 1.2 + n3.xy * 0.45 * lod);
        vec3 N = normalize(vN + vec3(rip.x, 0.0, rip.y) * mix(0.42, 0.16, lod));
        float ndv = max(dot(N, V), 0.02), F = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
        F = mix(F, 0.62, smoothstep(60.0, 700.0, dist) * 0.55);
        float day = 1.0 - smoothstep(0.0, 0.75, uNight);
        // Reflejo planar: se consulta el espejo con el rayo reflejado de esta ola
        vec3 R = reflect(-V, N); R.y = abs(R.y) * 0.9 + 0.02;
        vec3 sky = skyColor(normalize(R));
        vec3 base = vec3(vW.x, 0.0, vW.z), mir = vec3(0.0); float seen = 0.0;
        for (int i = 0; i < ESPEJO_TOMAS; i++) {
          float w = (float(i) + 0.6) / float(ESPEJO_TOMAS) * 1.35;   // varias inclinaciones: estira y suaviza el reflejo
          vec3 Nm = normalize(vec3(vN.x, vN.y * 1.25, vN.z) + vec3(rip.x, 0.0, rip.y) * mix(0.17, 0.085, lod) * w);
          vec3 r = reflect(-V, Nm); r.y = abs(r.y) + 0.004;
          vec4 q = uMirror * vec4(base + r * 170.0, 1.0); vec2 uv = q.xy / max(q.w, 1e-3), e = min(uv, 1.0 - uv);
          float ok = step(0.0, q.w) * smoothstep(0.0, 0.05, min(e.x, e.y));
          mir += min(texture2D(tMirror, clamp(uv, 0.002, 0.998), 0.6).rgb, vec3(mix(6.0, 1.5, day))) * ok; seen += ok;
        }
        float k = seen / float(ESPEJO_TOMAS) * uMirrorOn; sky = mix(sky, mir / max(seen, 1e-3), k);
        vec3 deep = mix(vec3(0.004, 0.010, 0.030), vec3(0.012, 0.070, 0.135), day);
        vec3 shal = mix(vec3(0.010, 0.030, 0.050), vec3(0.090, 0.255, 0.270), day);
        vec3 body = mix(shal, deep, smoothstep(1.0, 26.0, off)) + shal * vCrest * 0.6;
        // Fondo de arena visto a través del agua, con cáusticas
        float depth = max(vW.y + off * 0.085, 0.0);
        vec3 through = exp(-vec3(1.9, 0.62, 0.48) * depth * (1.0 + 0.7 / max(ndv, 0.35)));
        vec3 lightC = mix(vec3(0.55, 0.62, 0.95) * 0.10, vec3(1.0, 0.70, 0.44), day);
        for (int i = 0; i < ${MAX_FLASHES}; i++) lightC += uFlashCol[i] * 0.16;
        vec3 ca = vec3(0.0);
        #if CAUSTICAS
          float reach = (1.0 - smoothstep(24.0, 70.0, dist)) * smoothstep(0.03, 0.22, depth) * exp(-depth * 0.55);
          if (reach > 0.01) {
            vec2 bed = vW.xz - V.xz / max(V.y, 0.25) * depth * 0.55 + rip * 0.5 * depth + uSunDir.xz * depth * 1.4; // desvío por refracción
            float mod = 0.55 + 0.9 * vnoise(vW.xz * 0.23 + uTime * 0.03);                                        // zonas más y menos marcadas
            ca = caustics(bed * 1.7, depth, uTime * 0.85) * reach * mod;
          }
        #endif
        vec3 bedC = vec3(0.52, 0.395, 0.275) * (lightC * 0.62 + mix(vec3(0.010, 0.013, 0.030), vec3(0.15, 0.13, 0.17), day));
        bedC += vec3(0.62, 0.52, 0.40) * lightC * ca * 1.05;
        body = mix(bedC * through + shal * (1.0 - through), body, smoothstep(5.0, 24.0, off));
        body += lightC * vec3(0.30, 0.62, 0.60) * max(ca, 0.0) * (0.10 + 0.55 * vCrest);                          // luz que sube por la cara de la ola
        vec3 c = mix(body, sky, F);
        // Sol
        vec3 sun = normalize(uSunDir); float sp = clamp(0.5 + (n1.b + n3.b) * 3.4, 0.0, 1.8);
        c += vec3(2.3, 0.92, 0.32) * streak(V, sun, N, 0.085) * mix(1.0, 0.5, uMirrorOn) * sp * sp * day * day * smoothstep(2.0, 90.0, dist) * (0.25 + F);
        // Fuegos artificiales
        for (int i = 0; i < ${MAX_FLASHES}; i++) {
          vec3 L = uFlashPos[i] - vW; float s = streak(V, L, N, 0.12) * mix(1.0, 0.8, uMirrorOn);
          float along = smoothstep(8.0, 120.0, dist);
          c += uFlashCol[i] * (s * sp * sp * (0.12 + 0.8 * F) * along + 0.035 * F);
        }
        // Luces de la ciudad reflejadas (península y bahía norte)
        vec2 az = normalize(-V.xz); float ang = atan(az.y, az.x);
        float penin = smoothstep(2.95, 3.10, abs(ang)) * step(ang, 3.2), norte = smoothstep(-1.75, -1.55, ang) * (1.0 - smoothstep(-0.9, -0.6, ang));
        float col = pow(vnoise(vec2(ang * 95.0 + rip.x * 3.0, 1.0)), 3.0) * smoothstep(0.35, 0.95, uNight) * smoothstep(30.0, 200.0, dist);
        c += vec3(1.0, 0.62, 0.28) * col * (penin + norte) * (0.35 + sp * 0.6) * F * mix(1.5, 0.45, uMirrorOn);
        // Espuma
        float fn = texture2D(tNoise, vW.xz * 0.11 + vec2(uTime * 0.01, 0.0)).b, fd = texture2D(tNoise, vW.xz * 0.33 - uTime * 0.013).b;
        float lace = fn * 0.62 + fd * 0.38;
        float n = vnoise(vW.xz * 0.045 + 3.0) * 5.0;
        float back = max(sin(off * 0.42 + uTime * 0.62 + n - 0.75), 0.0);
        float foam = smoothstep(0.42, 0.62, lace + vCrest * 0.62 - 0.12) * smoothstep(0.12, 0.6, vCrest);
        foam += smoothstep(0.5, 0.66, lace + 0.10 * back) * back * 0.55 * (1.0 - smoothstep(8.0, 26.0, off)) * smoothstep(0.4, 3.0, off);
        float edge = vW.y + off * 0.085;                 // profundidad sobre la arena
        foam += smoothstep(0.17, 0.02, edge) * smoothstep(0.30, 0.52, lace + 0.12) * 0.9;
        vec3 foamC = mix(vec3(0.95, 0.78, 0.72), vec3(0.17, 0.19, 0.29), smoothstep(0.05, 0.85, uNight));
        for (int i = 0; i < ${MAX_FLASHES}; i++) foamC += uFlashCol[i] * 0.10;
        foam = clamp(foam, 0.0, 1.0); c = mix(c, foamC, foam * 0.9);
        // Bruma del horizonte
        vec3 hz = skyColor(normalize(vec3(-V.x, 0.015, -V.z)));
        c = mix(c, hz, smoothstep(350.0, 2300.0, dist) * 0.82);
        float alpha = max(smoothstep(0.0, 0.34, edge) * 0.93, foam) * smoothstep(-0.01, 0.02, edge);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [detail]);
  return <mesh geometry={geometry} material={material} renderOrder={2} frustumCulled={false} />;
}

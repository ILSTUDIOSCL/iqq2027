import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NOISE_GLSL, SKY_GLSL } from '../../shaders/sky.glsl';
import { U } from '../../world/uniforms';

/** Cúpula: degradado, nubes rosadas, sol que se pone, estrellas y luna. */
export function Sky() {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uNight: U.uNight, uSunDir: U.uSunDir, uTime: U.uTime },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform float uTime; ${SKY_GLSL} ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir); vec3 c = skyColor(d);
        float up = max(d.y, 0.0);
        // Sol: baja con la noche
        vec3 sd = normalize(uSunDir - vec3(0.0, uNight * 0.42, 0.0));
        float sa = max(dot(d, sd), 0.0), vis = smoothstep(-0.012, 0.004, d.y);
        float dusk = 1.0 - smoothstep(0.1, 0.55, uNight);
        c += vis * dusk * (vec3(7.0, 3.4, 1.1) * smoothstep(0.99965, 0.99982, sa) + vec3(1.3, 0.55, 0.16) * pow(sa, 420.0) + vec3(0.42, 0.17, 0.07) * pow(sa, 24.0));
        // Nubes en bandas, iluminadas desde abajo
        vec2 q = d.xz / (up + 0.16);
        float n = fbm(q * vec2(0.9, 2.1) + vec2(uTime * 0.004, 0.0)), m = fbm(q * vec2(2.3, 5.2) + 7.0 + uTime * 0.006);
        float cl = smoothstep(0.50, 0.80, n * 0.72 + m * 0.36) * smoothstep(0.015, 0.12, up) * (1.0 - smoothstep(0.55, 0.95, up));
        float toSun = pow(dot(normalize(d.xz), normalize(uSunDir.xz)) * 0.5 + 0.5, 2.0);
        vec3 lit = mix(vec3(0.62, 0.27, 0.42), vec3(1.55, 0.62, 0.36), toSun);
        lit = mix(lit, mix(vec3(0.10, 0.07, 0.19), vec3(0.34, 0.12, 0.17), toSun), smoothstep(0.05, 0.5, uNight));
        lit = mix(lit, vec3(0.022, 0.024, 0.06), smoothstep(0.45, 0.95, uNight));
        c = mix(c, lit, cl * 0.72);
        // Estrellas
        float st = smoothstep(0.45, 1.0, uNight) * smoothstep(0.03, 0.3, up) * (1.0 - cl);
        if (st > 0.0) {
          vec3 a = abs(d); vec2 uv = (a.y > a.x && a.y > a.z) ? d.xz / a.y : (a.x > a.z ? d.yz / a.x + 3.0 : d.xy / a.z + 6.0);
          uv *= 70.0; vec2 id = floor(uv), f = fract(uv) - 0.5; float h = hash21(id);
          vec2 o = vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5;
          float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h * 3.0) + h * 60.0);
          c += st * step(0.83, h) * smoothstep(0.085, 0.0, length(f - o * 0.7)) * tw * mix(vec3(1.0, 0.83, 0.68), vec3(0.72, 0.84, 1.0), hash21(id + 1.7)) * (0.25 + 1.5 * pow(fract(h * 37.0), 4.0));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), []);
  useFrame(({ camera }) => ref.current?.position.copy(camera.position));
  return <mesh ref={ref} material={material} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[1, 48, 32]} /></mesh>;
}

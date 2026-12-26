import * as THREE from 'three';
import { frondTexture, waterNoise } from '../utils/textures';
import { photo } from './photos';
import { U } from './uniforms';

/** Materiales compartidos por el entorno. `glow` se enciende con la noche. */
export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
// estuco, madera y piedra con desgaste: manchas, chorreo vertical y suciedad cerca del suelo
matte.onBeforeCompile = (s) => {
  s.uniforms.tNoise = { value: waterNoise() };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWm; varying vec3 vNm;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWm = (modelMatrix * vec4(position, 1.0)).xyz; vNm = normalize(mat3(modelMatrix) * normal);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWm; varying vec3 vNm; uniform sampler2D tNoise;').replace('#include <color_fragment>', `#include <color_fragment>
    { vec2 q = abs(vNm.y) > 0.6 ? vWm.xz : vec2(abs(vNm.x) > abs(vNm.z) ? vWm.z : vWm.x, vWm.y);
      float a = texture2D(tNoise, q * 0.11).b, b = texture2D(tNoise, q * vec2(0.55, 0.07)).b, c = texture2D(tNoise, q * 1.7).b;
      diffuseColor.rgb *= 0.80 + 0.20 * a + 0.12 * b + 0.10 * c; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.02, 0.97, 0.90), a); }`);
};
/** Roca volcánica de la orilla, con la textura proyectada desde tres lados. */
export const rocky = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
rocky.onBeforeCompile = (s) => {
  s.uniforms.tRock = { value: photo('roca') };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWm; varying vec3 vNm;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWm = (modelMatrix * vec4(position, 1.0)).xyz; vNm = normalize(mat3(modelMatrix) * normal);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWm; varying vec3 vNm; uniform sampler2D tRock;').replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 w = pow(abs(vNm), vec3(3.0)); w /= w.x + w.y + w.z; vec3 t = texture2D(tRock, vWm.zy * 0.55).rgb * w.x + texture2D(tRock, vWm.xz * 0.55).rgb * w.y + texture2D(tRock, vWm.xy * 0.55).rgb * w.z;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.09, 0.07), 0.35) * (t * 9.5 + 0.12) * mix(0.55, 1.0, smoothstep(0.0, 0.5, vWm.y)); }`);
};

/** Ampolletas y ventanas: brillo = mezcla(atardecer, noche). */
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
glow.onBeforeCompile = (s) => {
  s.uniforms.uNight = U.uNight;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.6, 1.55, smoothstep(0.0, 0.7, uNight));');
};

/** Vaivén de las palmeras calculado en la GPU. */
export function withSway<M extends THREE.MeshStandardMaterial | THREE.MeshDepthMaterial>(m: M, amount: number) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.4; float k = max(position.y, 0.0) * 0.085; float tip = length(position.xz) * 0.16;
          transformed.x += (sin(uTime * 0.9 + ph) * k * k + sin(uTime * 2.1 + ph + position.x) * tip * 0.35) * ${amount.toFixed(2)};
          transformed.y += sin(uTime * 1.7 + ph + position.z * 0.8) * tip * 0.3 * ${amount.toFixed(2)}; }`);
  };
  return m;
}
export const frond = () => withSway(new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.75 }), 0.55);
export const trunk = () => withSway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 0.55);
/** Versión de profundidad: la sombra de las hojas se mece igual que las hojas. */
export const frondDepth = () => withSway(new THREE.MeshDepthMaterial({ map: frondTexture(), alphaTest: 0.35, side: THREE.DoubleSide }), 0.55);
export const trunkDepth = () => withSway(new THREE.MeshDepthMaterial(), 0.55);

/** Madera pintada: la foto aporta veta, grietas y pintura saltada; el color va por vértice. */
export const wood = memoMat(() => new THREE.MeshStandardMaterial({ vertexColors: true, map: photo('tabla'), color: new THREE.Color(1.38, 1.38, 1.4), roughness: 0.86 }));
/** Lona: se mueve con la brisa (atributo `wave`) y deja pasar el sol cuando está a contraluz. */
export const canvasCloth = memoMat(() => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: photo('lona'), color: new THREE.Color(1.3, 1.34, 1.5), roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNight: U.uNight, uSunDir: U.uSunDir });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wave; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * wave * (0.018 * sin(uTime * 2.6 + position.x * 5.0 + position.z * 4.0) + 0.010 * sin(uTime * 5.3 + position.z * 11.0 - position.x * 7.0));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform vec3 uSunDir;').replace('#include <emissivemap_fragment>', `
      { float back = max(-dot(normalize(normal), normalize((viewMatrix * vec4(uSunDir.x, uSunDir.y + 0.22, uSunDir.z, 0.0)).xyz)), 0.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.46) * back * 0.62 * (1.0 - smoothstep(0.0, 0.5, uNight)); }`);
  };
  return m;
});
export const towel = memoMat(() => new THREE.MeshStandardMaterial({ vertexColors: true, map: photo('toalla'), roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
function memoMat<T extends THREE.Material>(make: () => T) { let m: T | undefined; return () => (m ??= make()); }

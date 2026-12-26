import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useGame } from '../../store/gameStore';
import { interact } from '../../systems/InteractionSystem';
import { MEMORIES, type Memory } from '../../world/layout';
import { SPECIAL } from '../../world/geography';
import { groundAt } from '../../systems/CharacterController';
import { glowTexture } from '../../utils/textures';
import { runtime } from '../../systems/runtime';

const heart = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.9); s.bezierCurveTo(-0.35, -0.5, -1.05, -0.1, -1.05, 0.45); s.bezierCurveTo(-1.05, 0.95, -0.4, 1.15, 0, 0.62); s.bezierCurveTo(0.4, 1.15, 1.05, 0.95, 1.05, 0.45); s.bezierCurveTo(1.05, -0.1, 0.35, -0.5, 0, -0.9); return s; })();
const star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.44 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; })();
const puff = (s: THREE.Shape, d: number, b: number) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 14 }); g.center(); return g; };

/** Recuerdos por descubrir, el haz del punto especial y el rótulo INTERACTUAR. */
export function Memories() {
  const phase = useGame((s) => s.phase);
  return (<group visible={phase !== 'final'}>{MEMORIES.map((m) => <Item key={m.id} m={m} />)}<Beam /></group>);
}

function Item({ m }: { m: Memory }) {
  const found = useGame((s) => s.found.includes(m.id)), near = useGame((s) => s.near === m.id && !s.card && s.phase === 'explore'), g = useRef<THREE.Group>(null), sp = useRef<THREE.Sprite>(null), y = groundAt(m.p[0], m.p[1]), touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const geo = useMemo(() => (m.id === 'corazon' ? puff(heart, 0.25, 0.22) : m.id === 'estrella' ? puff(star, 0.18, 0.16) : m.id === 'manos' ? new THREE.ShapeGeometry(heart, 16) : null), [m.id]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime; if (m.id === 'estrella' && g.current) { g.current.rotation.y = t * 0.9; g.current.position.y = y + 0.85 + Math.sin(t * 1.6) * 0.09; }
    if (sp.current) { const p = runtime.actors[useGame.getState().me].pos, d = Math.hypot(p.x - m.p[0], p.z - m.p[1]); (sp.current.material as THREE.SpriteMaterial).opacity = (found ? 0.12 : 0.55 + 0.25 * Math.sin(t * 2.4 + m.p[0])) * THREE.MathUtils.smoothstep(d, 0.6, 3); sp.current.position.y = y + 1.45 + Math.sin(t * 1.3 + m.p[1]) * 0.08; }
  });
  return (<group>
    {m.id === 'corazon' && <group ref={g} position={[m.p[0], y + (found ? 0.34 : 0.13), m.p[1]]} rotation={[-0.42, -2.2, 0.22]}><mesh geometry={geo!} scale={0.27} castShadow><meshStandardMaterial color="#d81e42" roughness={0.32} emissive="#ff2f55" emissiveIntensity={found ? 0.75 : 0.28} /></mesh></group>}
    {m.id === 'estrella' && <group ref={g} position={[m.p[0], y + 0.85, m.p[1]]}><mesh geometry={geo!} scale={0.2}><meshStandardMaterial color="#ffd873" emissive="#ffb52e" emissiveIntensity={1.7} roughness={0.35} /></mesh><sprite scale={1.9}><spriteMaterial map={glowTexture()} color="#ffcf6b" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} /></sprite></group>}
    {m.id === 'botella' && <group position={[m.p[0], y + 0.1, m.p[1]]} rotation={[0.1, 0.8, 1.25]}>
      <mesh castShadow><cylinderGeometry args={[0.1, 0.1, 0.36, 14]} /><meshPhysicalMaterial color="#9ad6c4" transparent opacity={0.45} roughness={0.08} /></mesh><mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.035, 0.09, 0.15, 12]} /><meshPhysicalMaterial color="#9ad6c4" transparent opacity={0.5} roughness={0.08} /></mesh>
      <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.04, 0.032, 0.08, 10]} /><meshStandardMaterial color="#a9784c" /></mesh><mesh position={[0, -0.01, 0]}><cylinderGeometry args={[0.045, 0.045, 0.27, 10]} /><meshStandardMaterial color="#fff1d6" emissive="#ffdca0" emissiveIntensity={0.35} /></mesh></group>}
    {m.id === 'manos' && <mesh geometry={geo!} position={[m.p[0], y + 0.05, m.p[1]]} rotation={[-Math.PI / 2, 0, 2.1]} scale={0.95} renderOrder={3}><meshBasicMaterial color="#ff86a6" transparent opacity={found ? 0.22 : 0.34} depthWrite={false} polygonOffset polygonOffsetFactor={-4} /></mesh>}
    <sprite ref={sp} position={[m.p[0], y + 1.45, m.p[1]]} scale={0.5}><spriteMaterial map={glowTexture()} color="#ffd9a0" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
    {near && !touch && <Html position={[m.p[0], y + 1.25, m.p[1]]} center zIndexRange={[5, 0]}><button className="pill" onClick={interact}>INTERACTUAR <kbd>E</kbd></button></Html>}
  </group>);
}

/** Columna de luz que guía hacia el punto especial frente al mar. */
function Beam() {
  const phase = useGame((s) => s.phase), m = useRef<THREE.ShaderMaterial>(null), y = groundAt(SPECIAL[0], SPECIAL[1]), u = useMemo(() => ({ uTime: { value: 0 }, uK: { value: 0 } }), []);
  useFrame(({ clock }, dt) => { u.uTime.value = clock.elapsedTime; u.uK.value += ((phase === 'explore' ? 1 : 0) - u.uK.value) * Math.min(1, dt * 1.5); });
  return (<mesh visible={phase === 'explore' || phase === 'special'} position={[SPECIAL[0], y + 4.5, SPECIAL[1]]} renderOrder={6}><cylinderGeometry args={[1.25, 1.0, 9, 32, 1, true]} />
    <shaderMaterial ref={m} uniforms={u} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} vertexShader="varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }" fragmentShader="varying vec2 vU; varying float vF; uniform float uTime, uK; void main(){ float a = pow(max(1.0 - vU.y, 0.0), 2.2) * pow(max(vF, 0.001), 1.6) * (0.20 + 0.05 * sin(uTime * 1.8)); a *= 0.8 + 0.2 * sin(vU.x * 44.0 + uTime * 0.6); gl_FragColor = vec4(vec3(1.0, 0.62, 0.45) * a * uK, 1.0); }" /></mesh>);
}

import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { CharacterRig, RIGS } from '../../systems/CharacterRig';
import { applyCouplePoses, CLASP, HOLD, raised, REST, ROUTES } from '../../systems/CouplePoses';
import { audio } from '../../systems/AudioManager';
import { runtime } from '../../systems/runtime';
import { U } from '../../world/uniforms';
import { ModelLoader } from '../../utils/ModelLoader';
import { nearSdf, sandHeight } from '../../world/sdf';

useLoader.preload(ModelLoader, RIGS.el.url); useLoader.preload(ModelLoader, RIGS.ella.url);

/** Los dos protagonistas. Aquí solo se dibujan: quién los mueve está en systems/ y scenes/. */
export function Couple({ shadows }: { shadows: boolean }) {
  const a = useLoader(ModelLoader, RIGS.el.url), b = useLoader(ModelLoader, RIGS.ella.url);
  const el = useMemo(() => new CharacterRig('el', a, true), [a]), ella = useMemo(() => new CharacterRig('ella', b, true), [b]);
  // las sombras se encienden o apagan sin volver a construir a los personajes
  useEffect(() => { for (const r of [el, ella]) r.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.castShadow = shadows; }); }, [el, ella, shadows]);
  if (import.meta.env.DEV) runtime.rigs = { el, ella, routes: ROUTES, hold: HOLD, clasp: CLASP, rest: REST, raised };
  useEffect(() => () => el.dispose(), [el]); useEffect(() => () => ella.dispose(), [ella]);
  useFrame(() => {
    const dt = runtime.dt, r = runtime.actors, S = THREE.MathUtils.smoothstep, still = Math.max(S(runtime.hug, 0, 0.3), S(runtime.side, 0, 0.3));
    el.update(dt, r.el.pos, r.el.yaw, r.el.speed, r.el.look, r.el.lookWeight, still); ella.update(dt, r.ella.pos, r.ella.yaw, r.ella.speed, r.ella.look, r.ella.lookWeight, still);
    applyCouplePoses(el, ella, dt);
  }, -2);
  return (<>
    <primitive object={el.root} /><primitive object={ella.root} />
    <Footprints rigs={[el, ella]} />
    {!shadows && <><Blob rig={el} /><Blob rig={ella} /></>}
  </>);
}

/** Sombra de contacto barata para los equipos sin mapa de sombras. */
function Blob({ rig }: { rig: CharacterRig }) {
  const m = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(20,8,10,.55)'); q.addColorStop(1, 'rgba(20,8,10,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const o = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); o.renderOrder = 3; return o; }, []);
  useFrame(() => { m.position.copy(rig.root.position); m.position.y += 0.035; });
  return <primitive object={m} />;
}

const MAX = 90;
/** Huellas que quedan en la arena, se borran con el agua y con el tiempo. */
function Footprints({ rigs }: { rigs: CharacterRig[] }) {
  const { mesh, born, state } = useMemo(() => {
    const born = new THREE.InstancedBufferAttribute(new Float32Array(MAX).fill(-99), 1), g = new THREE.PlaneGeometry(0.13, 0.29).rotateX(-Math.PI / 2); g.setAttribute('born', born);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { uTime: U.uTime }, vertexShader: 'attribute float born; varying vec2 vU; varying float vA; uniform float uTime; void main(){ vU = uv; vA = 1.0 - smoothstep(14.0, 32.0, uTime - born); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; varying float vA; void main(){ vec2 p = (vU - 0.5) * 2.0; float a = smoothstep(1.0, 0.45, length(vec2(p.x * 1.15, (p.y - 0.34) * 1.55))); float b = smoothstep(1.0, 0.45, length(vec2(p.x * 1.4, (p.y + 0.55) * 2.3))); gl_FragColor = vec4(0.13, 0.075, 0.05, max(a, b) * 0.42 * vA); }' });
    const mesh = new THREE.InstancedMesh(g, m, MAX); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.count = MAX;
    return { mesh, born, state: { i: 0, prev: [0, 0], o: new THREE.Object3D() } };
  }, []);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  useFrame(() => {
    rigs.forEach((r, k) => {
      const a = runtime.actors[r.who], ph = (r.stepPhase * 2 + 2) % 2, half = Math.floor(ph), was = state.prev[k]; state.prev[k] = half; if (a.speed < 0.4 || half === was) return;
      const L = r.world('LeftFoot'), R = r.world('RightFoot'), f = L.y < R.y ? L : R, d = nearSdf.sample(f.x, f.z); if (r.who === 'el') audio.step(THREE.MathUtils.clamp(1 - d / 6, 0, 1)); if (d < 2.4) return;
      const o = state.o; o.position.set(f.x + Math.sin(a.yaw) * 0.05, sandHeight(f.x, f.z) + 0.022, f.z + Math.cos(a.yaw) * 0.05); o.rotation.set(0, a.yaw + Math.PI, 0); o.updateMatrix(); mesh.setMatrixAt(state.i, o.matrix); born.setX(state.i, U.uTime.value); state.i = (state.i + 1) % MAX; mesh.instanceMatrix.needsUpdate = born.needsUpdate = true;
    });
  });
  return <primitive object={mesh} />;
}

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SEA_DIR } from '../../world/geography';
import { MAX_FLASHES, U } from '../../world/uniforms';
import { runtime } from '../../systems/runtime';
import { installSoftShadows, SHADOW_BOX, SHADOW_FAR, SHADOW_NEAR } from '../../shaders/softShadows';
import { MIRROR_LAYER } from '../Effects/WaterReflection';

installSoftShadows();

const dir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), at = new THREE.Vector3();
const mix = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;
const C = (h: string) => new THREE.Color(h);
const SUN = C('#ffac63'), DUSK = C('#d97a83'), MOON = C('#8ea6e8'), SKYD = C('#a9a3d8'), SKYN = C('#3a4680'), GRD = C('#a07352'), GRN = C('#2a2433'), FOGD = C('#c98573'), FOGB = C('#4b2c4a'), FOGN = C('#120f22');

/** Sol → luna, luz de la ciudad y destellos de los fuegos sobre los personajes. */
export function Lighting({ shadowSize }: { shadowSize: number }) {
  const sun = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null), flash = useRef<THREE.DirectionalLight>(null), city = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  // las mismas luces iluminan la escena que se refleja en el mar
  useEffect(() => { for (const l of [sun, hemi, flash, city]) l.current?.layers.enable(MIRROR_LAYER); }, []);
  useFrame(() => {
    const n = U.uNight.value, s = sun.current!, f = runtime.focus, dusk = ss(n, 0, 0.45), night = ss(n, 0.4, 1);
    s.color.copy(SUN).lerp(DUSK, dusk).lerp(MOON, night);
    s.intensity = mix(mix(3.5, 1.1, dusk), 0.55, night);
    const d = U.uSunDir.value;
    // la luz avanza de a un texel: las sombras no tiemblan cuando la pareja camina
    dir.set(d.x * 40, mix(13, 26, night), d.z * 40); right.set(dir.z, 0, -dir.x).normalize(); up.crossVectors(dir, right).normalize();
    const px = SHADOW_BOX / (shadowSize || 512), ar = f.dot(right), au = f.dot(up); at.copy(f).addScaledVector(right, Math.round(ar / px) * px - ar).addScaledVector(up, Math.round(au / px) * px - au);
    s.position.copy(at).add(dir); s.target.position.copy(at); s.target.updateMatrixWorld();
    // al caer la noche la luz viene de más lados: sombras más tenues y difusas
    s.shadow.intensity = mix(mix(0.86, 0.66, dusk), 0.6, night); s.shadow.radius = mix(1, 2.1, ss(n, 0, 0.6));
    const h = hemi.current!; h.color.copy(SKYD).lerp(SKYN, ss(n, 0.1, 0.9)); h.groundColor.copy(GRD).lerp(GRN, ss(n, 0.1, 0.8)); h.intensity = mix(1.75, 0.85, ss(n, 0, 1));
    const c = city.current!; c.intensity = mix(0.55, 0.95, ss(n, 0.1, 0.7)); c.position.set(f.x + 30, f.y + 16, f.z + 26); c.target.position.copy(f); c.target.updateMatrixWorld();
    const l = flash.current!; let r = 0, g = 0, b = 0;
    for (let i = 0; i < MAX_FLASHES; i++) { const v = U.uFlashCol.value[i]; r += v.x; g += v.y; b += v.z; }
    const m = Math.max(r, g, b, 1e-4); l.color.setRGB(r / m, g / m, b / m); l.intensity = Math.min(1.25, m * 0.5);
    l.position.set(f.x + SEA_DIR[0] * 40, f.y + 24, f.z + SEA_DIR[1] * 40); l.target.position.copy(f); l.target.updateMatrixWorld();
    (scene.fog as THREE.Fog).color.copy(FOGD).lerp(FOGB, ss(n, 0, 0.5)).lerp(FOGN, ss(n, 0.4, 1));
  });
  return (<>
    <fog attach="fog" args={['#c98573', 90, 1900]} />
    <hemisphereLight ref={hemi} />
    <directionalLight ref={sun} castShadow={shadowSize > 0} shadow-mapSize={[shadowSize || 512, shadowSize || 512]} shadow-bias={-0.00012} shadow-normalBias={0.014}
      shadow-camera-left={-SHADOW_BOX / 2} shadow-camera-right={SHADOW_BOX / 2} shadow-camera-top={SHADOW_BOX / 2} shadow-camera-bottom={-SHADOW_BOX / 2} shadow-camera-near={SHADOW_NEAR} shadow-camera-far={SHADOW_FAR} />
    <directionalLight ref={city} color="#ffc48a" />
    <directionalLight ref={flash} intensity={0} />
  </>);
}

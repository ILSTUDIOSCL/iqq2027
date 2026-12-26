import { use, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BeachProps } from '../components/Environment/BeachProps';
import { BeachUmbrellas } from '../components/Environment/BeachUmbrellas';
import { City } from '../components/Environment/City';
import { Casino, Chiringuito } from '../components/Environment/Landmarks';
import { LifeguardHut } from '../components/Environment/LifeguardHut';
import { Lighting } from '../components/Environment/Lighting';
import { Memories } from '../components/Environment/Memories';
import { Ocean } from '../components/Environment/Ocean';
import { Palms } from '../components/Environment/Palms';
import { RosePetals } from '../components/Environment/RosePetals';
import { Sky } from '../components/Environment/Sky';
import { Terrain } from '../components/Environment/Terrain';
import { CameraRig } from '../components/Camera/CameraRig';
import { Couple } from '../components/Characters/Couple';
import { Fireworks } from '../components/Effects/Fireworks';
import { Reflected, WaterReflection } from '../components/Effects/WaterReflection';
import { PostFX } from '../components/Effects/PostFX';
import { game, useGame } from '../store/gameStore';
import { audio } from '../systems/AudioManager';
import { CharacterController, groundAt } from '../systems/CharacterController';
import { CompanionController } from '../systems/CompanionController';
import { distanceToSpecial, nearest, SPECIAL_RADIUS } from '../systems/InteractionSystem';
import { runtime, type Actor } from '../systems/runtime';
import { SEA_DIR, SPAWN, SPECIAL } from '../world/geography';
import { photosReady } from '../world/photos';
import { nearSdf } from '../world/sdf';
import { U } from '../world/uniforms';
import { mark, resetFinal, SEA_YAW, updateFinal, walkTo } from './FinalScene';

const place = (a: Actor, x: number, z: number, yaw: number) => { a.pos.set(x, groundAt(x, z), z); a.yaw = yaw; a.speed = 0; };
export function resetWalk() {
  const yaw = SEA_YAW, rx = -Math.cos(yaw), rz = Math.sin(yaw); place(runtime.actors.el, SPAWN[0] - rx * 0.42, SPAWN[1] - rz * 0.42, yaw); place(runtime.actors.ella, SPAWN[0] + rx * 0.42, SPAWN[1] + rz * 0.42, yaw);
  runtime.actors.el.yaw = runtime.actors.ella.yaw = yaw + 0.42; // en el plano de presentación miran hacia la cámara
  runtime.camYaw = yaw; runtime.camPitch = 0.17; resetFinal(); runtime.nightTarget = 0;
}
resetWalk();
const m0 = new THREE.Vector3();
/** El navegador entrega cuadros con duraciones disparejas; repartir esa diferencia evita micro tirones de cámara. */
const pace = { avg: 1 / 60, debt: 0 };
function steady(raw: number) { const d = Math.min(raw, 0.05); if (Math.abs(d - pace.avg) > 0.02) { pace.avg = d; pace.debt = 0; return d; } pace.avg += (d - pace.avg) * 0.12; pace.debt += d - pace.avg; const pay = pace.debt * 0.1; pace.debt -= pay; return Math.max(0.001, pace.avg + pay); }

/** Reglas del juego por cuadro: quién se mueve, qué está cerca y en qué momento del día estamos. */
function GameLoop() {
  const s = useMemo(() => ({ player: new CharacterController(), mate: new CompanionController(), walk: 0, arrived: 0, near: 0, bored: 0, armed: true, prev: 'loading' }), []);
  const phase = useGame((g) => g.phase), run = useGame((g) => g.run);
  useEffect(() => { if (phase === 'opening') { resetWalk(); audio.setMood('paseo', 4); } if (phase !== 'special') game().set({ ready: false }); if (phase === 'special') { s.arrived = 0; audio.setMood('emotivo', 3); } if (phase === 'explore') { s.player.reset(); s.mate.reset(s.mate.sideSign); audio.setMood('paseo', 3); } }, [phase, s]);
  useEffect(() => { if (phase === 'final') resetFinal(); }, [run, phase]);
  useFrame((_, raw) => {
    runtime.dt = steady(raw);
    const dt = runtime.dt, g = game(), me = runtime.actors[g.me], mate = runtime.actors[g.me === 'el' ? 'ella' : 'el']; U.uTime.value += dt;
    const { el, ella } = runtime.actors, k = (v: number, t: number, r: number) => v + (t - v) * (1 - Math.exp(-r * dt));
    if (s.prev !== g.phase) { if (g.phase === 'explore') s.armed = s.prev === 'opening'; s.prev = g.phase; }
    if (g.phase === 'explore') {
      const i = runtime.input; let ix = i.x, iy = i.y; const active = Math.hypot(ix, iy) > 0.08; if (active && g.gazing) g.set({ gazing: false, card: null }); if (g.gazing) ix = iy = 0;
      s.player.update(me, ix, iy, i.run, runtime.camYaw, dt, g.holding ? undefined : { x: mate.pos.x, z: mate.pos.z, r: 0.12 }); s.mate.update(mate, me, g.holding, dt);
      const sep = Math.hypot(el.pos.x - ella.pos.x, el.pos.z - ella.pos.z); runtime.hands = k(runtime.hands, g.holding && sep < 0.95 ? 1 : 0, 5); if (g.holding && sep > 3.2) g.set({ holding: false });
      runtime.hug = Math.max(0, runtime.hug - dt / 0.9); runtime.side = Math.max(0, runtime.side - dt / 0.9); runtime.kiss = k(runtime.kiss, 0, 5); runtime.kissFlow = 0;
      // quien espera mira a su pareja; al caminar se miran de vez en cuando
      s.walk = active ? s.walk + dt : 0; s.bored += dt; const glance = Math.sin(s.bored * 0.55) > 0.35;
      for (const [a, b, h] of [[el, ella, 1.48], [ella, el, 1.62]] as const) { if (g.gazing) { a.look.set(a.pos.x + SEA_DIR[0] * 60, 5, a.pos.z + SEA_DIR[1] * 60); a.lookWeight = 1; a.yaw += Math.atan2(Math.sin(SEA_YAW - a.yaw), Math.cos(SEA_YAW - a.yaw)) * (1 - Math.exp(-2.4 * dt)); } else { a.look.set(b.pos.x, b.pos.y + h, b.pos.z); a.lookWeight = !active || glance || a !== me ? 0.9 : 0; } }
      s.near -= dt; if (s.near <= 0) { s.near = 0.1; const n = g.gazing ? null : nearest(); if (n !== g.near) g.set({ near: n }); }
      const far = distanceToSpecial(); if (far > SPECIAL_RADIUS + 1.6) s.armed = true; // hay que alejarse para volver a activarlo
      if (s.armed && !g.card && far < SPECIAL_RADIUS) g.set({ phase: 'special', holding: false, near: null, gazing: false });
      if (runtime.nightTarget < 0.9) runtime.nightTarget = Math.min(0.12, runtime.nightTarget + dt * 0.0007);
    } else if (g.phase === 'special') {
      const d1 = walkTo(el, mark('el', 1.05, m0), SEA_YAW, dt), d2 = walkTo(ella, mark('ella', 1.05, m0), SEA_YAW, dt); s.arrived = d1 < 0.12 && d2 < 0.12 ? s.arrived + dt : 0;
      runtime.hands = k(runtime.hands, 0, 5); if (g.ready !== s.arrived > 1.2) g.set({ ready: s.arrived > 1.2 });
      for (const a of [el, ella]) { a.look.set(SPECIAL[0] + SEA_DIR[0] * 100, 9, SPECIAL[1] + SEA_DIR[1] * 100); a.lookWeight = 1; }
      if (Math.hypot(runtime.input.x, runtime.input.y) > 0.5 && s.arrived > 1) g.set({ phase: 'explore' });
    } else if (g.phase === 'final') updateFinal(dt);
    else for (const [a, b, h] of [[el, ella, 1.48], [ella, el, 1.62]] as const) { a.look.set(b.pos.x, b.pos.y + h, b.pos.z); a.lookWeight = 0.85; }
    U.uNight.value = k(U.uNight.value, runtime.nightTarget, g.phase === 'final' ? 2.4 : 0.9);
    runtime.focus.copy(el.pos).add(ella.pos).multiplyScalar(0.5); const n = nearSdf.sample(runtime.focus.x, runtime.focus.z); audio.updateSea(U.uTime.value * 0.62, THREE.MathUtils.clamp(1 - n / 45, 0, 1));
  }, -3);
  return null;
}

/** Tope de píxeles por nivel: en pantallas muy grandes o muy densas, dibujar más no se nota y sí se traba. */
const BUDGET = [0.95e6, 1.8e6, 3.4e6], CAP = [1, 1.5, 2];
/**
 * RENDIMIENTO SIN TIRONES
 * El nivel (sombras, resplandor, mallas) solo se elige en la portada o caminando, porque cambiarlo obliga a
 * rehacer materiales y congela la imagen. Durante la sorpresa solo se ajusta la nitidez, que es instantáneo.
 */
function QualityGovernor() {
  const setDpr = useThree((s) => s.setDpr), w = useThree((s) => s.size.width), h = useThree((s) => s.size.height), q = useGame((s) => s.quality), show = useGame((s) => s.phase === 'special' || s.phase === 'final');
  const st = useRef({ fps: 60, t: 0, n: 0, warm: 0, slow: 0, res: 1, before: 0, fails: 0, from: 1, locked: false });
  const apply = () => {
    const base = Math.min(window.devicePixelRatio || 1, CAP[q], Math.sqrt(BUDGET[q] / Math.max(1, w * h)));
    // al llegar al punto especial (la imagen está quieta) se reserva margen para el abrazo y los fuegos
    setDpr(base * Math.min(st.current.res, show && (base > 1.3 || st.current.fps < 56) ? 0.88 : 1));
  };
  useEffect(() => { Object.assign(st.current, { t: 0, n: 0, warm: 0, slow: 0, res: 1, before: 0, fails: 0, locked: false }); }, [q]);
  useEffect(apply, [q, w, h, show, setDpr]);
  useFrame((_, dt) => {
    const s = st.current, g = game(); if (document.hidden || dt > 0.6 || g.phase === 'loading' || location.hash === '#calidad') return;
    s.warm += dt; if (s.warm < 0.8) return; s.t += dt; s.n++; if (s.t < 1.1) return;
    const fps = s.n / s.t; s.t = s.n = 0; s.fps = fps; const calm = g.phase === 'intro' || g.phase === 'explore';
    if (g.phase === 'intro' && ((q === 2 && fps < 40) || (q === 1 && fps < 24))) { if (++s.slow > 1) g.set({ quality: (q - 1) as 0 | 1 }); return; }
    if (s.locked) return;
    if (s.before) { // ¿sirvió bajar la nitidez? si el límite es otro (por ejemplo, ahorro de batería a 30 Hz), se devuelve
      if (fps < s.before * 1.07) { if (++s.fails > 1) { s.res = s.from; s.locked = true; s.before = 0; apply(); return; } } else s.fails = 0; s.before = 0;
    }
    s.slow = fps < 47 ? s.slow + 1 : 0; if (s.slow < 2) return;
    if (s.res > 0.62) { if (!s.fails) s.from = s.res; s.before = fps; s.res = Math.max(0.6, s.res - 0.13); s.slow = 1; apply(); }
    else if (calm && fps < 27 && q > 0) g.set({ quality: (q - 1) as 0 | 1 });
  });
  return null;
}
/** Solo en desarrollo: adelanta el reloj sin dibujar, para revisar cualquier momento del juego. */
function DevStepper() {
  const get = useThree((s) => s.get);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const step = (n: number, dt = 0.05, each?: (i: number, ms: number) => void) => { const s = get(), r = s.gl.render; s.setFrameloop('never'); s.gl.render = () => {}; let t = s.clock.elapsedTime; for (let i = 0; i < n; i++) { const a = performance.now(); s.advance((t += dt), true); each?.(i, performance.now() - a); } s.gl.render = r; if (!each) s.advance((t += 0.02), true); };
    Object.assign((window as unknown as { anc: object }).anc ?? {}, { step, get });
  }, [get]);
  return null;
}
/**
 * Calentamiento detrás de la pantalla de carga: compila todos los materiales, sube texturas y mallas y dibuja un par
 * de cuadros con todo visible. Así nada se prepara por primera vez en medio de una animación.
 */
function Ready() {
  const get = useThree((s) => s.get);
  useEffect(() => {
    let off = false; const { gl, scene, camera } = get(), hidden: THREE.Object3D[] = [];
    (async () => {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      try { gl.setRenderTarget(rt); const a = gl.compileAsync(scene, camera); gl.setRenderTarget(null); const b = gl.compileAsync(scene, camera); await Promise.race([Promise.all([a, b]), new Promise((r) => setTimeout(r, 9000))]); } catch { /* se compilan al dibujar */ }
      if (off) return; rt.dispose();
      scene.traverse((o) => { if (o.frustumCulled && (o as THREE.Mesh).isMesh) { o.frustumCulled = false; hidden.push(o); } });
      await new Promise((r) => setTimeout(r, 350)); hidden.forEach((o) => (o.frustumCulled = true));
      if (!off && game().phase === 'loading') game().set({ phase: 'intro' });
    })();
    return () => { off = true; hidden.forEach((o) => (o.frustumCulled = true)); };
  }, [get]);
  return null;
}

export function BeachScene() {
  use(photosReady);
  const q = useGame((s) => s.quality);
  return (<>
    <GameLoop /><CameraRig /><Lighting shadowSize={[0, 1024, 2048][q]} />
    <Reflected><Sky /><City /><Casino /><Chiringuito /></Reflected><Reflected when={q > 1}><Palms shadows={q > 0} /></Reflected><Ocean detail={q} /><Terrain detail={q} /><BeachProps /><BeachUmbrellas /><LifeguardHut /><RosePetals detail={q} /><Memories />
    <Couple shadows={q > 0} /><Reflected><Fireworks quality={q} /></Reflected><WaterReflection quality={q} />{q === 2 && <PostFX />}<QualityGovernor /><DevStepper /><Ready />
  </>);
}

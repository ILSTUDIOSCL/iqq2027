import * as THREE from 'three';
import { audio } from '../systems/AudioManager';
import { dampAngle, groundAt } from '../systems/CharacterController';
import { FREE_GAP, HOLD, SIDE_GAP, SIDE_SLIP } from '../systems/CouplePoses';
import { runtime, type Actor } from '../systems/runtime';
import { game } from '../store/gameStore';
import { SEA_DIR, SPECIAL } from '../world/geography';
import type { Shot } from './IntroScene';
import { SHOW } from './timeline';

const clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
export const SEA_YAW = Math.atan2(SEA_DIR[0], SEA_DIR[1]);
/** derecha de alguien que mira al mar */
const RX = -SEA_DIR[1], RZ = SEA_DIR[0];

/** Marcas donde se detiene cada uno (él a la izquierda, ella a la derecha). */
export function mark(who: 'el' | 'ella', gap: number, out: THREE.Vector3) { const s = who === 'el' ? -gap / 2 : gap / 2; return out.set(SPECIAL[0] + RX * s, 0, SPECIAL[1] + RZ * s); }

const t0 = new THREE.Vector3();
/** Camina solo hasta un punto y se orienta al llegar. Devuelve la distancia restante. */
export function walkTo(a: Actor, target: THREE.Vector3, yaw: number, dt: number, speed = 1.35) {
  t0.copy(target).sub(a.pos).setY(0); const d = t0.length(), v = Math.min(speed, d * 2.2 + 0.05), step = Math.min(d, v * dt);
  if (d > 0.012) a.pos.addScaledVector(t0.normalize(), step);
  a.speed += ((d > 0.03 ? v : 0) - a.speed) * (1 - Math.exp(-9 * dt)); if (a.speed < 0.03) a.speed = 0;
  a.yaw = dampAngle(a.yaw, d > 0.35 ? Math.atan2(t0.x, t0.z) : yaw, d > 0.35 ? 7 : 4, dt); a.pos.y = groundAt(a.pos.x, a.pos.z); return d;
}

const moods = { last: '' };
export function resetFinal() { runtime.finalTime = 0; runtime.kissFlow = 0; runtime.hug = runtime.side = runtime.kiss = runtime.hands = 0; moods.last = ''; }

/** Coreografía: posiciones, abrazo, beso, cielo, música y texto, todo en función de un solo reloj. */
export function updateFinal(dt: number) {
  const t = (runtime.finalTime += dt), { el, ella } = runtime.actors, g = game();
  runtime.nightTarget = mix(0.12, 1, ss(t, SHOW.night[0], SHOW.night[1]));
  const lin = (a: number, b: number) => clamp((t - a) / (b - a), 0, 1), [H0, H1] = SHOW.hug, [S0, S1] = SHOW.side;
  // Primero se giran con espacio entre ambos, después abren los brazos, se acercan y recién ahí se rodean.
  // Para quedar de costado es al revés: sueltan, se separan apenas, se giran y vuelven a abrazarse.
  const hug = lin(H0 + 0.5, H1 + 0.5) * (1 - lin(S0, S0 + 2.1)), side = lin(S0 + 2.7, S1 + 1.7), turn = ss(t, H0 - 0.3, H0 + 1.3) * (1 - ss(t, S0 + 1.5, S0 + 3.1));
  const near = ss(t, SHOW.closer[0], SHOW.closer[1]);
  // de la mano mientras cae la noche; luego se sueltan para abrazarse
  runtime.hands = near * (1 - ss(t, H0 - 1.1, H0 - 0.2));
  // beso: k reparte el movimiento completo cuando parten de costado; abrazados, solo acercan los rostros
  const beside = t > S1 + 1.8, want = g.kiss && (hug > 0.97 || beside); runtime.kissFlow = clamp(runtime.kissFlow + (want ? dt : -dt) / (beside ? 3.8 : 1.3), 0, 1);
  const k = runtime.kissFlow, go = (a: number, b: number) => clamp((k - a) / (b - a), 0, 1); runtime.kiss = beside ? ss(k, 0.80, 1) : ss(k, 0, 1) * ss(hug, 0.8, 1);
  runtime.side = side * (beside ? 1 - go(0, 0.36) : 1); runtime.hug = beside ? go(0.38, 0.90) : hug; const face = beside ? ss(k, 0.22, 0.46) : turn;
  const apart = mix(1.05, FREE_GAP, near), gap = mix(mix(apart, SIDE_GAP, ss(runtime.side, 0.12, 0.72)), mix(HOLD.gap, HOLD.kiss.gap, runtime.kiss), ss(runtime.hug, 0.24, 0.82));
  const slip = (mix(HOLD.slip, HOLD.kiss.slip, runtime.kiss) * ss(runtime.hug, 0.24, 0.82) + SIDE_SLIP * ss(runtime.side, 0.12, 0.72)) / 2;
  // abrazados se mecen juntos, como un solo cuerpo
  const rock = Math.sin(t * 0.85) * 0.022 * ss(runtime.hug, 0.85, 1), place = 1 - Math.exp(-9 * dt);
  for (const [who, a] of [['el', el], ['ella', ella]] as const) { mark(who, gap, t0); const m = who === 'el' ? -slip : slip; t0.x += SEA_DIR[0] * m; t0.z += SEA_DIR[1] * m; a.pos.x += (t0.x - a.pos.x) * place; a.pos.z += (t0.z - a.pos.z) * place; a.pos.y = groundAt(a.pos.x, a.pos.z); a.speed = 0; }
  { const m = (el.pos.y + ella.pos.y) / 2, q = ss(runtime.hug, 0.3, 1); el.pos.y = mix(el.pos.y, m, q); ella.pos.y = mix(ella.pos.y, m, q); }
  const toElla = Math.atan2(RX, RZ), kk = 1 - Math.exp(-9 * dt), half = (((toElla - SEA_YAW + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * face, half2 = (((toElla + Math.PI - SEA_YAW + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * face;
  // de costado, ella se vuelve un poco hacia él
  const cuddle = 0.15 * ss(runtime.side, 0.2, 0.9) * Math.sign(half2 || (((toElla + Math.PI - SEA_YAW + Math.PI * 3) % (Math.PI * 2)) - Math.PI)); const y1 = SEA_YAW + half + rock, y2 = SEA_YAW + half2 + cuddle + rock;
  el.yaw += Math.atan2(Math.sin(y1 - el.yaw), Math.cos(y1 - el.yaw)) * kk; ella.yaw += Math.atan2(Math.sin(y2 - ella.yaw), Math.cos(y2 - ella.yaw)) * kk;
  // miradas: al cielo cuando estalla, entre ellos antes del abrazo
  const eachOther = (t > SHOW.hug[0] - 2.2 && t < SHOW.hug[0] + 1.6) || (t > 5.5 && t < 7.6);
  for (const [a, b] of [[el, ella], [ella, el]] as const) { if (eachOther) a.look.set(b.pos.x, b.pos.y + (b === el ? 1.6 : 1.48), b.pos.z); else a.look.set(SPECIAL[0] + SEA_DIR[0] * 100, t > SHOW.first ? 34 : 6, SPECIAL[1] + SEA_DIR[1] * 100); a.lookWeight = 1 - ss(runtime.hug, 0, 0.45); }
  const mood = t > SHOW.climax ? (t > 62 ? 'emotivo' : 'climax') : 'emotivo'; if (mood !== moods.last) { moods.last = mood; audio.setMood(mood, t > 60 ? 6 : 2.2); }
  const r = t < SHOW.title ? 0 : t < SHOW.lines[0] ? 1 : t >= SHOW.buttons ? 6 : 1 + SHOW.lines.filter((x) => t >= x).length; if (r !== g.reveal) g.set({ reveal: r });
}

/** Cámara: se aleja, da una vuelta completa alrededor del abrazo y se queda detrás, frente al mar. */
export function finalShot(portrait: boolean, start: Shot, out: Shot) {
  const t = runtime.finalTime, cx = SPECIAL[0], cz = SPECIAL[1], y0 = groundAt(cx, cz);
  const o = clamp((t - SHOW.orbit[0]) / (SHOW.orbit[1] - SHOW.orbit[0]), 0, 1), turn = o * o * (3 - 2 * o), back = SEA_YAW + Math.PI, settle = ss(t, SHOW.orbit[1] - 3, SHOW.orbit[1] + 5);
  const far = portrait ? 12.5 : 11, closeR = portrait ? 3.7 : 2.9, end = portrait ? 10.4 : 7.2;
  const pull = ss(t, 0, 11), into = ss(t, SHOW.orbit[0] - 2.5, SHOW.orbit[0] + 3.5);
  const rad = mix(mix(mix(5.6, far, pull), closeR, into), end, settle), h = mix(mix(mix(2.1, 3.7, pull), 1.55, into), portrait ? 2.1 : 1.75, settle), ang = back + 0.10 + turn * Math.PI * 2 + 0.22 * settle;
  out.p.set(cx + Math.sin(ang) * rad, y0 + h, cz + Math.cos(ang) * rad); out.p.y = Math.max(out.p.y, groundAt(out.p.x, out.p.z) + 0.7, 0.75);
  // la mirada pasa de la pareja al cielo cuando la cámara está detrás de ellos
  const behind = Math.max(0, Math.cos(ang - back)), lift = mix(mix(1.35, mix(2.6, portrait ? 5 : 4.2, pull), 1 - into), portrait ? 7.4 : 6.3, settle), reachOut = mix(mix(0, 26, 1 - into), 26, settle) * behind;
  const ax = (cx - out.p.x) / rad, az = (cz - out.p.z) / rad; // la pareja siempre queda en el eje del encuadre
  out.l.set(cx + ax * reachOut, y0 + mix(1.35, lift, Math.max(1 - into, settle)), cz + az * reachOut);
  const b = ss(t, 0, 2.6); if (b < 1) { out.p.lerpVectors(start.p, out.p, b); out.l.lerpVectors(start.l, out.l, b); }
  return out;
}
/** Desplazamiento del encuadre para dejarle espacio al mensaje (fracción de pantalla). */
export function finalShift(portrait: boolean) { const k = ss(runtime.finalTime, SHOW.orbit[1] - 1, SHOW.orbit[1] + 4); return portrait ? { x: 0, y: 0.265 * k } : { x: -0.16 * k, y: 0.035 * k }; }

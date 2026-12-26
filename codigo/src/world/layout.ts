import { MASTS, OCTAGON, PALMS, PLAY_AREA, SPECIAL, type V2 } from './geography';
import { insidePolygon } from './sdf';

/** Objetos sobre la arena y sus colisiones (círculos). */
export interface Circle { x: number; z: number; r: number }

/** dibujo de la lona: gajos alternados, anillos, un solo color con ribete, o franjas finas */
export type Cloth = 'gajos' | 'anillos' | 'liso' | 'franjas';
export const UMBRELLAS: { p: V2; colors: [string, string]; cloth: Cloth; open: boolean; lean: number }[] = [
  { p: [6, 9], colors: ['#c9452f', '#f7efe0'], cloth: 'gajos', open: true, lean: 0.16 }, { p: [8.5, 19], colors: ['#dba02c', '#fbf3e2'], cloth: 'anillos', open: true, lean: 0.1 }, { p: [3.5, 14], colors: ['#1f7f8c', '#f4ecdc'], cloth: 'gajos', open: false, lean: 0.04 },
  { p: [24, -20], colors: ['#2a5f96', '#f8f1e4'], cloth: 'franjas', open: true, lean: 0.13 }, { p: [28.5, -17.5], colors: ['#7fae9f', '#f6eddc'], cloth: 'liso', open: true, lean: 0.12 }, { p: [14, -24], colors: ['#b83a55', '#f6e9dc'], cloth: 'gajos', open: false, lean: 0.05 },
];
/** sillas de playa junto a dos quitasoles, mirando al mar */
export const CHAIRS: V2[] = [[4.9, 10.1], [27.2, -16.6]];
export const LIFEGUARD: V2 = [8, -27];
export const DRIFTWOOD: V2 = [-17, 4.5];

/** Interacciones: todas dentro de la arena de la esquina. */
export type MemoryId = 'corazon' | 'estrella' | 'botella' | 'mirador' | 'manos';
export interface Memory { id: MemoryId; p: V2; r: number; title: string; text: string }
export const MEMORIES: Memory[] = [
  { id: 'corazon', p: [-1, 9.5], r: 2.1, title: 'Un corazón en la arena', text: 'Dejé mi corazón escondido en esta playa. Sabía que lo ibas a encontrar tú.' },
  { id: 'manos', p: [7.5, -7], r: 2.1, title: 'De la mano', text: 'Así quiero caminar contigo siempre: sin apuro y sin soltarte.' },
  { id: 'botella', p: [3.2, -23.5], r: 2.1, title: 'Un mensaje en la botella', text: 'Eres una mujer increíble, llena de luz y mereces todo lo bonito.' },
  { id: 'estrella', p: [21, -33], r: 2.1, title: 'Una estrella para ti', text: 'Se cayó del cielo de Iquique y brilla igual que tus ojos cuando te ríes.' },
  { id: 'mirador', p: [OCTAGON[0] - 1.2, OCTAGON[1]], r: 3.2, title: 'Mirar el mar', text: 'Aunque estemos lejos, miramos el mismo cielo. Y hoy, también el mismo mar.' },
];

/** Punto del corazón que rodea el lugar especial, con t de 0 a 1 (la punta mira a la arena). */
export function heartPoint(t: number): V2 {
  const w = t * Math.PI * 2, x = 16 * Math.sin(w) ** 3, y = 13 * Math.cos(w) - 5 * Math.cos(2 * w) - 2 * Math.cos(3 * w) - Math.cos(4 * w);
  const u = x * 0.21, v = (y + 2) * 0.21, a = Math.atan2(-0.857, -0.515); // gira el corazón hacia el mar
  return [SPECIAL[0] + u * Math.cos(a) + v * Math.sin(a), SPECIAL[1] - u * Math.sin(a) + v * Math.cos(a)];
}

export const COLLIDERS: Circle[] = [
  ...PALMS.filter(([x, z]) => insidePolygon(x, z, PLAY_AREA)).map(([x, z]) => ({ x, z, r: 0.55 })),
  ...MASTS.map(([x, z]) => ({ x, z, r: 0.6 })),
  ...UMBRELLAS.map(({ p }) => ({ x: p[0], z: p[1], r: 0.5 })),
  { x: LIFEGUARD[0], z: LIFEGUARD[1], r: 2.0 },
  ...CHAIRS.map(([x, z]) => ({ x, z, r: 0.5 })),
  { x: DRIFTWOOD[0], z: DRIFTWOOD[1], r: 1.0 },
  { x: OCTAGON[0] + 2.4, z: OCTAGON[1] + 1.2, r: 1.0 },
];

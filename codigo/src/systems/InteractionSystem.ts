import { MEMORIES, type MemoryId } from '../world/layout';
import { SPECIAL } from '../world/geography';
import { game } from '../store/gameStore';
import { audio } from './AudioManager';
import { runtime } from './runtime';

/** Detección real de proximidad: distancia en metros entre quien juega y cada objeto. */
export function nearest(): MemoryId | null {
  const g = game(), p = runtime.actors[g.me].pos; let best: MemoryId | null = null, bd = Infinity;
  for (const m of MEMORIES) { if (g.found.includes(m.id) && m.id !== 'mirador' && m.id !== 'manos') continue; const d = Math.hypot(p.x - m.p[0], p.z - m.p[1]); if (d < m.r && d < bd) { bd = d; best = m.id; } }
  return best;
}
export const SPECIAL_RADIUS = 2.1;
export const distanceToSpecial = () => { const p = runtime.actors[game().me].pos; return Math.hypot(p.x - SPECIAL[0], p.z - SPECIAL[1]); };

/** Ejecuta la acción del objeto cercano. */
export function interact() {
  const g = game(); if (g.phase !== 'explore' || !g.near || g.card) return; const m = MEMORIES.find((x) => x.id === g.near)!;
  audio.chime(); const found = g.found.includes(m.id) ? g.found : [...g.found, m.id];
  g.set({ found, card: m, near: null, holding: m.id === 'manos' ? true : g.holding, gazing: m.id === 'mirador' });
}
export function toggleHands() { const g = game(); if (g.phase !== 'explore') return; const a = runtime.actors, near = Math.hypot(a.el.pos.x - a.ella.pos.x, a.el.pos.z - a.ella.pos.z) < 2.4; if (g.holding) g.set({ holding: false }); else if (near) { audio.chime(); g.set({ holding: true, found: g.found.includes('manos') ? g.found : [...g.found, 'manos'] }); } }
export function closeCard() { game().set({ card: null, gazing: false }); }

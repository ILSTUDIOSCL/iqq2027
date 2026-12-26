import { create } from 'zustand';
import type { Memory, MemoryId } from '../world/layout';
import type { Who } from '../systems/runtime';

export type Phase = 'loading' | 'intro' | 'opening' | 'explore' | 'special' | 'final';
export type Near = MemoryId | null;

interface GameState {
  phase: Phase;
  /** personaje que controla quien juega */
  me: Who;
  near: Near;
  found: MemoryId[];
  card: Memory | null;
  holding: boolean;
  /** contemplando el mar desde el mirador */
  gazing: boolean;
  /** líneas del mensaje final ya reveladas: 0 nada, 1 título, 2..5 párrafos, 6 botones */
  reveal: number;
  /** cambia en cada repetición de la escena final */
  run: number;
  kiss: boolean;
  /** ambos llegaron a sus marcas en el punto especial: recién ahí se habilita la sorpresa */
  ready: boolean;
  volume: number;
  muted: boolean;
  /** 2 alta, 1 media, 0 baja */
  quality: 0 | 1 | 2;
  set: (p: Partial<Omit<GameState, 'set'>>) => void;
}

const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(`anc:${k}`); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } };
export const save = (k: string, v: unknown) => { try { localStorage.setItem(`anc:${k}`, JSON.stringify(v)); } catch { /* modo privado */ } };

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;

export const useGame = create<GameState>((set) => ({
  phase: 'loading', me: 'ella', near: null, found: [], card: null, holding: false, gazing: false,
  reveal: 0, run: 0, kiss: false, ready: false,
  volume: load('volume', 0.8), muted: load('muted', false),
  quality: touch || cores <= 4 ? 1 : 2,
  set: (p) => set(p),
}));
export const game = () => useGame.getState();

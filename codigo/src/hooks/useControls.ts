import { useEffect } from 'react';
import { game } from '../store/gameStore';
import { closeCard, interact, toggleHands } from '../systems/InteractionSystem';
import { runtime } from '../systems/runtime';

const MOVE: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

/** Teclado (WASD, Shift, E, M) y giro de cámara arrastrando con el mouse o con el dedo. */
export function useControls(surface: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const keys = new Set<string>(), sync = () => { let x = 0, y = 0; keys.forEach((k) => { const m = MOVE[k]; if (m) { x += m[0]; y += m[1]; } }); runtime.input.x = Math.max(-1, Math.min(1, x)); runtime.input.y = Math.max(-1, Math.min(1, y)); runtime.input.run = keys.has('ShiftLeft') || keys.has('ShiftRight'); };
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return; if (MOVE[e.code]) e.preventDefault();
      if (!e.repeat) { if (e.code === 'KeyE' || (e.code === 'Enter' && document.activeElement === document.body)) { if (game().card) closeCard(); else interact(); } if (e.code === 'Escape' && game().card) closeCard(); if (e.code === 'KeyM') toggleHands(); }
      if (MOVE[e.code] || e.code.startsWith('Shift')) { keys.add(e.code); sync(); }
    };
    const up = (e: KeyboardEvent) => { if (keys.delete(e.code)) sync(); }, clear = () => { keys.clear(); sync(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear);

    const el = surface.current; let id = -1, lx = 0, ly = 0, pinch = 0; const pts = new Map<number, [number, number]>();
    const pd = (e: PointerEvent) => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (id < 0) { id = e.pointerId; lx = e.clientX; ly = e.clientY; } };
    const pm = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) runtime.camDist = Math.max(3.2, Math.min(8.5, runtime.camDist * (pinch / d))); pinch = d; return; }
      if (e.pointerId !== id) return; const k = e.pointerType === 'mouse' ? 0.0042 : 0.0062; runtime.camYaw -= (e.clientX - lx) * k; runtime.camPitch = Math.max(-0.08, Math.min(0.85, runtime.camPitch + (e.clientY - ly) * k * 0.7)); runtime.camIdle = 0; lx = e.clientX; ly = e.clientY;
    };
    const pu = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; if (e.pointerId === id) id = -1; };
    const wh = (e: WheelEvent) => { if (game().phase === 'explore') { e.preventDefault(); runtime.camDist = Math.max(3.2, Math.min(8.5, runtime.camDist * (1 + e.deltaY * 0.0009))); } };
    el?.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu); el?.addEventListener('wheel', wh, { passive: false });
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); el?.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); el?.removeEventListener('wheel', wh); };
  }, [surface]);
}

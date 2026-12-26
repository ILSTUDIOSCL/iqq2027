import { useEffect, useRef } from 'react';
import { runtime } from '../../systems/runtime';

const R = 56;
/** Joystick táctil: el centro se acomoda donde cae el pulgar y, a fondo, corre. */
export function Joystick() {
  const zone = useRef<HTMLDivElement>(null), base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const z = zone.current!; let id = -1, cx = 0, cy = 0;
    const put = (x: number, y: number) => { knob.current!.style.transform = `translate(${x}px, ${y}px)`; };
    const start = (e: PointerEvent) => { if (id >= 0) return; id = e.pointerId; z.setPointerCapture(id); const b = z.getBoundingClientRect(); cx = Math.max(R + 6, Math.min(b.width - R - 6, e.clientX - b.left)); cy = Math.max(R + 6, Math.min(b.height - R - 6, e.clientY - b.top)); base.current!.style.left = `${cx}px`; base.current!.style.top = `${cy}px`; base.current!.dataset.on = '1'; move(e); };
    const move = (e: PointerEvent) => { if (e.pointerId !== id) return; const b = z.getBoundingClientRect(); let x = e.clientX - b.left - cx, y = e.clientY - b.top - cy; const d = Math.hypot(x, y), over = d / R; if (d > R) { x *= R / d; y *= R / d; } put(x, y); const m = Math.min(1, over), dead = m < 0.12 ? 0 : (m - 0.12) / 0.88, a = Math.atan2(x, -y); runtime.input.x = Math.sin(a) * dead; runtime.input.y = Math.cos(a) * dead; runtime.input.run = over > 1.28; base.current!.dataset.run = runtime.input.run ? '1' : ''; };
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; runtime.input.x = runtime.input.y = 0; runtime.input.run = false; put(0, 0); const s = base.current!; s.dataset.on = s.dataset.run = ''; s.style.left = s.style.top = ''; };
    z.addEventListener('pointerdown', start); z.addEventListener('pointermove', move); z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end);
    return () => { z.removeEventListener('pointerdown', start); z.removeEventListener('pointermove', move); z.removeEventListener('pointerup', end); z.removeEventListener('pointercancel', end); runtime.input.x = runtime.input.y = 0; runtime.input.run = false; };
  }, []);
  return (<div className="joy-zone" ref={zone} aria-label="Joystick de movimiento"><div className="joy" ref={base}><div className="knob" ref={knob} /></div></div>);
}

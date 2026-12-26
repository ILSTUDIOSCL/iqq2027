import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DEFAULT_SHOW, FireworksSystem, type Shape } from '../../systems/FireworksSystem';
import { audio } from '../../systems/AudioManager';
import { runtime } from '../../systems/runtime';
import { useGame } from '../../store/gameStore';
import { SEA_DIR, SPECIAL } from '../../world/geography';
import { SHOW } from '../../scenes/timeline';

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const SHAPES: Shape[] = ['esfera', 'doble', 'dorado', 'anillo', 'palmera', 'crepitante', 'esfera', 'doble'];

/** Dirige el espectáculo: primero luces lejanas en el horizonte, luego el show y al final salvas suaves. */
export function Fireworks({ quality }: { quality: number }) {
  const system = useMemo(() => new FireworksSystem([5000, 10000, 17000][quality]), [quality]);
  const size = useThree((s) => s.size), camera = useThree((s) => s.camera), dpr = useThree((s) => s.viewport.dpr), next = useRef(0), cues = useRef(0), run = useGame((s) => s.run), phase = useGame((s) => s.phase);
  useEffect(() => {
    system.options = { ...DEFAULT_SHOW, intensity: [0.5, 0.8, 1.1][quality] };
    system.onLaunch = (d, p) => audio.launch(d, p); system.onBurst = (s, k, p) => audio.boom(k, s === 'dorado' || s === 'crepitante', p);
    return () => system.dispose();
  }, [system, quality]);
  useEffect(() => { if (phase === 'final') { system.clear(); next.current = 0; cues.current = 0; } }, [run, phase, system]);

  const at = (dist: number, side: number, h: number) => {
    const ar = size.width / size.height, spread = Math.min(1, 0.3 + ar * 0.42); if (ar < 0.85 && dist < 400) h *= 0.74; // en vertical el cielo visible es más bajo
    return new THREE.Vector3(SPECIAL[0] + SEA_DIR[0] * dist + SEA_DIR[1] * -side * spread, h, SPECIAL[1] + SEA_DIR[1] * dist + SEA_DIR[0] * side * spread);
  };
  useFrame(() => {
    system.setViewport(size.height * dpr, (camera as THREE.PerspectiveCamera).fov);
    if (phase === 'final') {
      const t = runtime.finalTime, o = system.options;
      if (t >= next.current) {
        if (t < SHOW.first) next.current = SHOW.first;
        else if (t < SHOW.main) { system.launch(at(620, (Math.random() - 0.5) * 520, 34 + Math.random() * 34), 'esfera', pick(o.colors), 0.9, 1.3); next.current = t + 0.55; }
        else {
          const u = (t - SHOW.main) / o.duration, finale = u > 0.36 && u < 0.52, k = u > 1 ? 0.5 : finale ? 1.7 : 0.62 + 0.38 * Math.sin(u * 9);
          system.launch(at(150 + Math.random() * 75, (Math.random() - 0.5) * 190, 46 + Math.random() * 50), pick(SHAPES), pick(o.colors), 0.85 + Math.random() * 0.5, 1.25 + Math.random() * 0.5);
          next.current = t + (0.7 + Math.random() * 0.7) / (o.rate * k);
        }
      }
      // corazones sincronizados con el abrazo, el mensaje y la despedida
      const marks = SHOW.hearts; if (cues.current < marks.length && t >= marks[cues.current]) { system.launch(at(165, (cues.current % 2 ? 1 : -1) * 14, 82), 'corazon', cues.current % 2 ? '#ff8fbd' : '#ff3f74', 1.25, 1.5); cues.current++; }
    }
    system.update();
  });
  return <primitive object={system.points} />;
}

import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Overlay } from './components/UI/Overlay';
import { useControls } from './hooks/useControls';
import { BeachScene } from './scenes/BeachScene';
import { audio } from './systems/AudioManager';

class Guard extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(e: Error) { return { error: e.message }; }
  render() { return this.state.error ? <div className="loading" role="alert">{this.state.error.includes('MODELO') ? <><p>No pudimos cargar a los personajes.</p><span>Revisa tu conexión y vuelve a abrir el enlace.</span></> : <><p>No pudimos abrir la playa en este navegador.</p><span>Prueba con Chrome o Safari actualizados.</span></>}<small>{this.state.error.slice(0, 160)}</small></div> : this.props.children; }
}

export default function App() {
  const stage = useRef<HTMLDivElement>(null), [awake, setAwake] = useState(true);
  useControls(stage);
  // pausa total (dibujo y sonido) cuando la pestaña no está a la vista
  useEffect(() => { const f = () => { setAwake(!document.hidden); audio.pause(document.hidden); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  return (<Guard>
    <div className="stage" ref={stage}>
      <Canvas frameloop={awake ? 'always' : 'never'} shadows="percentage" gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }} camera={{ fov: 44, near: 0.2, far: 4200, position: [29, 6.6, 6] }}>
        <Suspense fallback={null}><BeachScene /></Suspense>
      </Canvas>
    </div>
    <Overlay />
  </Guard>);
}

import { useEffect, useState } from 'react';
import { save, useGame } from '../../store/gameStore';
import { audio } from '../../systems/AudioManager';

/** Silencio y volumen general. */
export function SoundControl() {
  const { volume, muted, set } = useGame(), [open, setOpen] = useState(false);
  useEffect(() => { audio.setVolume(volume, muted); save('volume', volume); save('muted', muted); }, [volume, muted]);
  const off = muted || volume === 0;
  return (<div className="sound" data-open={open}>
    <button className="round" aria-label="Volumen" aria-expanded={open} onClick={() => { audio.unlock(); setOpen(!open); }}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />{off ? <path d="M15.5 9.5l5 5m0-5l-5 5" /> : <><path d="M15 9.2a4 4 0 010 5.6" />{volume > 0.45 && <path d="M17.6 6.8a7.4 7.4 0 010 10.4" />}</>}</svg>
    </button>
    {open && <div className="sound-panel"><input type="range" min={0} max={1} step={0.02} value={muted ? 0 : volume} aria-label="Volumen general" onChange={(e) => set({ volume: +e.target.value, muted: false })} /><button onClick={() => set({ muted: !muted })}>{muted ? 'Activar sonido' : 'Silenciar'}</button></div>}
  </div>);
}

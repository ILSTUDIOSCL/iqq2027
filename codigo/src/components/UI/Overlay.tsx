import { useEffect, useState, type ReactNode } from 'react';
import { useProgress } from '@react-three/drei';
import { useGame } from '../../store/gameStore';
import { audio } from '../../systems/AudioManager';
import { closeCard, interact, toggleHands } from '../../systems/InteractionSystem';
import { runtime } from '../../systems/runtime';
import { MEMORIES } from '../../world/layout';
import { Joystick } from '../Controls/Joystick';
import { SoundControl } from '../Audio/SoundControl';

const useTouch = () => { const [t, s] = useState(() => matchMedia('(pointer: coarse)').matches); useEffect(() => { const f = (e: PointerEvent) => s(e.pointerType !== 'mouse'); window.addEventListener('pointerdown', f); return () => window.removeEventListener('pointerdown', f); }, []); return t; };

/** Toda la interfaz. Cada fase muestra solo lo que se necesita. */
export function Overlay() {
  const phase = useGame((s) => s.phase);
  return (<div className="ui" data-phase={phase}>
    <div className="vignette" />
    {phase === 'loading' && <Loading />}
    {phase === 'intro' && <Title />}
    {phase === 'opening' && <div className="bars" />}
    {phase === 'explore' && <Hud />}
    {phase === 'special' && <Special />}
    {phase === 'final' && <Final />}
    {phase !== 'loading' && <SoundControl />}
  </div>);
}

function Loading() { const { progress } = useProgress(), p = Math.max(6, Math.min(100, progress)); return (<div className="loading" role="status"><p>Preparando nuestra playa</p><div className="meter"><i style={{ width: `${p}%` }} /></div></div>); }

function Title() {
  const { me, set } = useGame();
  const start = () => { audio.unlock(); runtime.finalTime = 0; set({ phase: 'opening', found: [], card: null, holding: false, gazing: false }); };
  return (<div className="title">
    <h1>UN AÑO NUEVO <span>CONTIGO</span></h1>
    <p className="lead">Aunque estemos lejos, quiero que vivamos este momento juntos. <Heart /></p>
    <button className="cta" onClick={start}>COMENZAR NUESTRA AVENTURA</button>
    <div className="who" role="radiogroup" aria-label="¿A quién quieres mover?"><span>Quiero caminar como</span>{(['ella', 'el'] as const).map((w) => <button key={w} role="radio" aria-checked={me === w} onClick={() => set({ me: w })}>{w === 'ella' ? 'Ella' : 'Él'}</button>)}</div>
    <p className="place">Playa Cavancha, Iquique</p>
  </div>);
}

function Hud() {
  const { near, card, found, holding } = useGame(), touch = useTouch(), [hint, setHint] = useState(true), [goal, setGoal] = useState(true);
  useEffect(() => { const i = setInterval(() => { if (runtime.input.x || runtime.input.y) { clearInterval(i); setTimeout(() => setHint(false), 2600); } }, 200), t = setTimeout(() => setGoal(false), 11000); return () => { clearInterval(i); clearTimeout(t); }; }, []);
  return (<>
    <div className="count" aria-label={`Recuerdos encontrados: ${found.length} de ${MEMORIES.length}`}><Heart /> {found.length} de {MEMORIES.length}</div>
    {found.length === MEMORIES.length && !card && <p className="goal">Encontraste todos los recuerdos. La luz de la orilla te espera.</p>}
    {goal && found.length === 0 && !card && <p className="goal">Busca los recuerdos escondidos en la arena y luego sigue la luz hasta la orilla.</p>}
    {hint && !card && (touch ? <p className="hint">Mueve el joystick para caminar. Desliza la pantalla para mirar alrededor.</p> : <p className="hint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> caminar <kbd>Shift</kbd> correr <kbd>M</kbd> tomarse de la mano. Arrastra para mirar.</p>)}
    {touch && !card && <Joystick />}
    {!card && <div className="actions" data-touch={touch}>
      {touch && near && !card && <button className="act main" onClick={interact}>INTERACTUAR</button>}
      <button className="act" aria-pressed={holding} onClick={toggleHands}>{holding ? 'Soltar la mano' : 'Tomarse de la mano'}</button>
    </div>}
    {card && <div className="card" role="dialog" aria-label={card.title}><h2>{card.title}</h2><p>{card.text}</p><button onClick={closeCard} autoFocus>Seguir caminando</button></div>}
  </>);
}

function Special() {
  const { ready, set, run } = useGame();
  return (<div className="special"><p>Quería preparar algo especial para ti...</p><button className="cta" disabled={!ready} onClick={() => { audio.unlock(); set({ phase: 'final', run: run + 1, reveal: 0, kiss: false }); }}>DESCUBRIR MI SORPRESA <Heart /></button></div>);
}

const LINES: ReactNode[] = [
  'Aunque hoy nos separen los kilómetros, siempre voy a encontrar la manera de estar cerca de ti.',
  'Quiero seguir compartiendo momentos, aventuras, risas y sueños contigo.',
  'Ojalá este nuevo año nos regale muchos momentos juntos y que pronto podamos volver a abrazarnos.',
  <>Te amo muchísimo. <Heart /></>,
];
function Final() {
  const { reveal, run, kiss, set } = useGame();
  return (<div className="final" key={run} data-reveal={reveal}>
    {reveal > 0 && <div className="letter"><h2><Words text="¡FELIZ AÑO NUEVO, MI AMOR!" /> <Heart /></h2>{LINES.slice(0, Math.max(0, reveal - 1)).map((l, i) => <p key={i} className={i === 3 ? 'love' : ''}>{typeof l === 'string' ? <Words text={l} /> : <span className="w">{l}</span>}</p>)}
      {reveal >= 6 && <div className="end"><button className="cta small" onClick={() => set({ run: run + 1, reveal: 0, kiss: false })}>VOLVER A VIVIR ESTE MOMENTO</button><button className="quiet" aria-pressed={kiss} onClick={() => set({ kiss: !kiss })}>{kiss ? 'Mirar el mar' : 'Darle un beso'}</button><button className="quiet" onClick={() => set({ phase: 'explore', kiss: false })}>Pasear de noche</button></div>}</div>}
  </div>);
}
/** Aparición palabra por palabra. */
function Words({ text }: { text: string }) { return <>{text.split(' ').map((w, i) => <span className="w" key={i} style={{ animationDelay: `${i * 0.13}s` }}>{w}{' '}</span>)}</>; }
function Heart() { return <svg className="heart" viewBox="0 0 24 24" role="img" aria-label="corazón"><path d="M12 20.6C6 16 2.8 12.8 2.8 8.9A4.9 4.9 0 017.7 4c1.8 0 3.3.9 4.3 2.4C13 4.900 14.500 4 16.300 4a4.900 4.900 0 014.900 4.900c0 3.900-3.200 7.100-9.200 11.700z" /></svg>; }

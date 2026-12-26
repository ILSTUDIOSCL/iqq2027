import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/main.css';
import { runtime } from './systems/runtime';
import { audio } from './systems/AudioManager';
import { useGame } from './store/gameStore';

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.DEV) Object.assign(window, { anc: { runtime, useGame, audio } });

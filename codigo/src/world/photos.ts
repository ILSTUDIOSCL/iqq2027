import * as THREE from 'three';
import arena from '../assets/texturas/arena.webp?url';
import relieve from '../assets/texturas/arena-relieve.webp?url';
import cerro from '../assets/texturas/cerro.webp?url';
import franjas from '../assets/texturas/fachada-franjas.webp?url';
import grilla from '../assets/texturas/fachada-grilla.webp?url';
import gris from '../assets/texturas/fachada-gris.webp?url';
import hotel from '../assets/texturas/fachada-hotel.webp?url';
import terracota from '../assets/texturas/fachada-terracota.webp?url';
import lona from '../assets/texturas/lona.webp?url';
import losas from '../assets/texturas/losas.webp?url';
import pasto from '../assets/texturas/pasto.webp?url';
import roca from '../assets/texturas/roca.webp?url';
import tabla from '../assets/texturas/tabla.webp?url';
import toalla from '../assets/texturas/toalla.webp?url';

/**
 * TEXTURAS REALISTAS
 * Generadas para este juego a partir de cómo se ve la playa de verdad. `arena-relieve` no es una foto:
 * rojo y verde guardan la inclinación de la arena y azul su altura.
 */
const files = { arena, relieve, cerro, franjas, grilla, gris, hotel, terracota, losas, pasto, roca, lona, tabla, toalla };
export type Photo = keyof typeof files;
const map = {} as Record<Photo, THREE.Texture>;
export const photo = (n: Photo) => map[n];

const loader = new THREE.TextureLoader();
function load(name: Photo) {
  return new Promise<void>((done) => {
    const ready = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = name === 'arena' || name === 'losas' || name === 'pasto' ? 4 : name === 'relieve' || name === 'roca' || name === 'cerro' ? 2 : 4; t.colorSpace = name === 'relieve' ? THREE.NoColorSpace : THREE.SRGBColorSpace; map[name] = t; done(); };
    const attempt = (n: number) => loader.load(files[name], ready, undefined, () => {
      if (n < 3) { setTimeout(() => attempt(n + 1), 700 * n); return; }
      // sin esta textura el juego sigue: se usa un tono liso
      const t = new THREE.DataTexture(new Uint8Array(name === 'relieve' ? [128, 128, 128, 255] : [190, 178, 160, 255]), 1, 1); t.needsUpdate = true; ready(t);
    });
    attempt(1);
  });
}
export const photosReady = Promise.all((Object.keys(files) as Photo[]).map(load));

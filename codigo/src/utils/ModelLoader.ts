import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Carga un GLB desde una dirección normal o incrustado como data URI, sin depender de fetch para lo segundo. */
export class ModelLoader extends THREE.Loader<GLTF> {
  load(url: string, onLoad: (g: GLTF) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const gltf = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder);
    // texturas con <img>: funciona también donde fetch(blob:) está restringido
    gltf.register((parser) => { (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(this.manager); return { name: 'ANC_img' }; });
    if (!url.startsWith('data:')) {
      // hasta tres intentos: una caída breve de la red no deja el juego detenido en la carga
      const intento = (n: number) => gltf.load(url, onLoad, onProgress, (e) => { if (n < 3) setTimeout(() => intento(n + 1), 700 * n); else onError?.(new Error(`MODELO ${url.split('/').pop()}: ${e instanceof Error ? e.message : 'no se pudo descargar'}`)); });
      intento(1); return;
    }
    this.manager.itemStart(url.slice(0, 40));
    try {
      const bin = atob(url.slice(url.indexOf(',') + 1)), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      gltf.parse(bytes.buffer, '', (g) => { onLoad(g); this.manager.itemEnd(url.slice(0, 40)); }, (e) => onError?.(e));
    } catch (e) { this.manager.itemError(url.slice(0, 40)); this.manager.itemEnd(url.slice(0, 40)); onError?.(e); }
  }
}

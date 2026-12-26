import * as THREE from 'three';
import { MAX_FLASHES, U } from '../world/uniforms';

/**
 * Fuegos artificiales en la GPU: un solo THREE.Points con un búfer circular.
 * La CPU solo escribe las partículas al nacer; su trayectoria se calcula en el shader.
 */
export type Shape = 'esfera' | 'dorado' | 'anillo' | 'corazon' | 'palmera' | 'crepitante' | 'doble';
export interface ShowOptions {
  /** segundos que dura el espectáculo principal */
  duration: number;
  /** explosiones por segundo en el punto más alto */
  rate: number;
  /** multiplicador de partículas por explosión */
  intensity: number;
  colors: string[];
}
export const DEFAULT_SHOW: ShowOptions = {
  duration: 52, rate: 1.5, intensity: 1,
  colors: ['#ff5f9e', '#ff9ec4', '#ffcf6b', '#ffe9b0', '#ff7a4d', '#8fb7ff', '#c79bff', '#ffffff'],
};

const STRIDE = 16; // origen3 vel3 nace vida color3 tamaño arrastre retraso tipo gravedad

export class FireworksSystem {
  readonly points: THREE.Points;
  private data: Float32Array; private buffer: THREE.InterleavedBuffer; private head = 0; private pending = 0;
  private flashes = Array.from({ length: MAX_FLASHES }, () => ({ t: -99, life: 1, c: new THREE.Color(), p: new THREE.Vector3(), power: 0 }));
  private flashHead = 0;
  private queue: { at: number; pos: THREE.Vector3; shape: Shape; color: string; scale: number }[] = [];
  onLaunch?: (delay: number, pan: number) => void;
  onBurst?: (shape: Shape, scale: number, pan: number) => void;
  options: ShowOptions = { ...DEFAULT_SHOW };

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * STRIDE);
    for (let i = 0; i < capacity; i++) this.data[i * STRIDE + 6] = -999;
    this.buffer = new THREE.InterleavedBuffer(this.data, STRIDE); this.buffer.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry(), at = (n: string, s: number, o: number) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, s, o));
    at('position', 3, 0); at('aVel', 3, 3); at('aTime', 2, 6); at('aCol', 3, 8); at('aMisc', 4, 11); at('aGrav', 1, 15);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uScale: U.uPointScale },
      vertexShader: /* glsl */ `
        attribute vec3 aVel, aCol; attribute vec2 aTime; attribute vec4 aMisc; attribute float aGrav;
        uniform float uTime, uScale; varying vec3 vC; varying float vA;
        float h1(float n){ return fract(sin(n) * 43758.5453); }
        void main(){
          float t = uTime - aTime.x - aMisc.z, L = aTime.y;
          if (t < 0.0 || t > L) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
          float k = aMisc.y, u = t / L;
          vec3 p = position + aVel * (1.0 - exp(-k * t)) / k; p.y -= aGrav * (t - (1.0 - exp(-k * t)) / k) / k;
          p.x += u * u * 2.5;
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          float a = pow(1.0 - u, 1.35) * mix(0.05, 1.0, smoothstep(0.02, 0.34, t)), seed = aVel.x * 13.1 + aVel.z * 7.7, kind = aMisc.w;
          if (kind > 0.5 && kind < 1.5) a *= smoothstep(0.42, 0.55, u) * step(0.55, h1(seed + floor(uTime * 22.0))) * 2.6 + 0.5 * (1.0 - smoothstep(0.0, 0.5, u));
          if (kind > 1.5 && kind < 2.5) a *= 0.72 + 0.28 * h1(seed + floor(uTime * 16.0));
          vC = mix(aCol, vec3(1.0, 0.96, 0.88), smoothstep(0.10, 0.0, u) * 0.55) * (1.0 + 0.8 * smoothstep(0.2, 0.05, u)); vA = a * (1.0 / (1.0 + aMisc.z * 9.0));
          gl_PointSize = clamp(aMisc.x * uScale * (0.55 + 0.45 * (1.0 - u)) / -mv.z, 1.0, 46.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          float g = exp(-d * d * 5.5) + 0.9 * smoothstep(0.34, 0.0, d); gl_FragColor = vec4(vC * g * vA * 1.7, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }

  setViewport(height: number, fovDeg: number) { U.uPointScale.value = height / (2 * Math.tan((fovDeg * Math.PI) / 360)); }

  private emit(o: THREE.Vector3, vx: number, vy: number, vz: number, birth: number, life: number, c: THREE.Color, size: number, drag: number, lag: number, kind: number, grav: number) {
    const i = this.head * STRIDE, d = this.data;
    d[i] = o.x; d[i + 1] = o.y; d[i + 2] = o.z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz; d[i + 6] = birth; d[i + 7] = life; d[i + 8] = c.r; d[i + 9] = c.g; d[i + 10] = c.b; d[i + 11] = size; d[i + 12] = drag; d[i + 13] = lag; d[i + 14] = kind; d[i + 15] = grav;
    this.pending++; this.head = (this.head + 1) % this.capacity;
  }

  /** Cohete con estela que explota en `pos` tras `rise` segundos. */
  launch(pos: THREE.Vector3, shape: Shape, color: string, scale = 1, rise = 1.5) {
    const now = U.uTime.value, c = new THREE.Color('#ffc27a'), o = new THREE.Vector3(), from = new THREE.Vector3(pos.x + (Math.random() - 0.5) * 14, 1, pos.z + (Math.random() - 0.5) * 10), n = 34;
    for (let i = 0; i < n; i++) { const u = i / n, e = 1 - (1 - u) ** 1.7; o.lerpVectors(from, pos, e); o.x += Math.sin(u * 9) * 0.35; this.emit(o, (Math.random() - 0.5) * 0.8, -1.2, (Math.random() - 0.5) * 0.8, now + u * rise, 0.55 + Math.random() * 0.4, c, 0.95, 1.5, 0, 2, 2); }
    this.queue.push({ at: now + rise, pos: pos.clone(), shape, color, scale }); this.onLaunch?.(rise, THREE.MathUtils.clamp(pos.x / 160, -0.7, 0.7));
  }

  burst(pos: THREE.Vector3, shape: Shape, color: string, scale = 1) {
    const now = U.uTime.value, c = new THREE.Color(color), alt = new THREE.Color(this.options.colors[Math.floor(Math.random() * this.options.colors.length)]), gold = new THREE.Color('#ffb84d'), v = new THREE.Vector3(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 + Math.random() * 0.8, Math.random() * 3, 0)), K = this.options.intensity;
    const dir = (i: number, n: number) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + Math.random() * 0.12; return v.set(Math.cos(a) * r, y, Math.sin(a) * r); };
    const tail = (vx: number, vy: number, vz: number, n: number, life: number, col: THREE.Color, size: number, drag: number, grav: number, gap: number) => { for (let k = 0; k < n; k++) this.emit(pos, vx, vy, vz, now, life - k * gap, col, size * (1 - k / (n * 1.6)), drag, k * gap, k ? 2 : 0, grav); };
    if (shape === 'esfera' || shape === 'doble' || shape === 'crepitante') {
      const n = Math.round(190 * K);
      for (let i = 0; i < n; i++) { const s = 24 * scale * (0.9 + Math.random() * 0.14); dir(i, n).multiplyScalar(s); if (shape === 'crepitante') this.emit(pos, v.x, v.y, v.z, now, 2.5 + Math.random() * 0.9, i % 3 ? gold : alt, 1.9 * scale, 1.55, 0, 1, 5); else tail(v.x, v.y, v.z, i % 2 ? 2 : 1, 1.9 + Math.random() * 0.6, c, 2.0 * scale, 1.5, 6, 0.06); }
      if (shape === 'doble') { const m = Math.round(90 * K); for (let i = 0; i < m; i++) { dir(i, m).multiplyScalar(12.5 * scale); this.emit(pos, v.x, v.y, v.z, now, 1.9 + Math.random() * 0.5, alt, 2.1 * scale, 1.4, 0, 0, 5); } }
    } else if (shape === 'dorado') {
      const n = Math.round(78 * K); for (let i = 0; i < n; i++) { dir(i, n).multiplyScalar(21 * scale * (0.75 + Math.random() * 0.3)); tail(v.x, v.y + 3, v.z, 7, 3.7 + Math.random() * 0.8, gold, 1.75 * scale, 1.15, 9.5, 0.085); }
    } else if (shape === 'palmera') {
      const n = Math.round(15); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; v.set(Math.cos(a), 0.55 + Math.random() * 0.4, Math.sin(a)).multiplyScalar(21 * scale); tail(v.x, v.y, v.z, Math.round(16 * Math.min(1, K)), 2.9, c, 2.9 * scale, 1.1, 10, 0.05); }
    } else if (shape === 'anillo') {
      const n = Math.round(76 * K); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; v.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q).multiplyScalar(24 * scale); tail(v.x, v.y, v.z, 2, 2.0, c, 2.3 * scale, 1.45, 5, 0.06); }
      const m = Math.round(70 * K); for (let i = 0; i < m; i++) { dir(i, m).multiplyScalar(10 * scale); this.emit(pos, v.x, v.y, v.z, now, 1.8, alt, 1.9 * scale, 1.4, 0, 0, 5); }
    } else {
      // corazón: plano, de cara a la playa
      const n = Math.round(150 * K), right = new THREE.Vector3(0.515, 0, -0.857);
      for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); v.copy(right).multiplyScalar(x * 1.42 * scale); v.y = (y + 2) * 1.42 * scale; tail(v.x, v.y, v.z, 2, 2.9 + Math.random() * 0.3, c, 2.7 * scale, 1.35, 1.6, 0.05); }
    }
    const f = this.flashes[this.flashHead]; f.t = now; f.life = shape === 'dorado' ? 2.8 : 1.7; f.c.copy(shape === 'dorado' || shape === 'crepitante' ? gold : c); f.p.copy(pos); f.power = 1.25 * scale; this.flashHead = (this.flashHead + 1) % MAX_FLASHES;
    this.onBurst?.(shape, scale, THREE.MathUtils.clamp(pos.x / 160, -0.7, 0.7));
  }

  update() {
    const now = U.uTime.value;
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].at <= now) { const b = this.queue.splice(i, 1)[0]; this.burst(b.pos, b.shape, b.color, b.scale); }
    this.flashes.forEach((f, i) => { const u = (now - f.t) / f.life, k = u < 0 || u > 1 ? 0 : f.power * Math.min(1, u * 24) * (1 - u) ** 2; U.uFlashPos.value[i].copy(f.p); U.uFlashCol.value[i].set(f.c.r * k, f.c.g * k, f.c.b * k); });
    if (this.pending) {
      // sube a la GPU solo lo que nació en este cuadro (uno o dos tramos del búfer circular)
      const n = Math.min(this.pending, this.capacity), from = (this.head - n + this.capacity) % this.capacity, tail = Math.min(n, this.capacity - from); this.pending = 0;
      this.buffer.addUpdateRange(from * STRIDE, tail * STRIDE); if (n > tail) this.buffer.addUpdateRange(0, (n - tail) * STRIDE); this.buffer.needsUpdate = true;
    }
  }
  clear() { this.queue.length = 0; this.pending = 0; for (let i = 0; i < this.capacity; i++) this.data[i * STRIDE + 6] = -999; this.buffer.clearUpdateRanges(); this.buffer.needsUpdate = true; this.flashes.forEach((f) => (f.t = -99)); }
  dispose() { this.clear(); this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}

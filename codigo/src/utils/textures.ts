import * as THREE from 'three';

/** Texturas dibujadas por código. Las fotográficas están en world/photos.ts. */
function mulberry(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rng = mulberry;

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };

const cache = new Map<string, THREE.Texture>();
function memo<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key) as T | undefined;
  if (!t) { t = make(); cache.set(key, t); }
  return t;
}
export function disposeTextures() { cache.forEach((t) => t.dispose()); cache.clear(); }

/** Ruido teselable: R,G = normal; B = altura. */
export const waterNoise = () => memo('water', () => {
  const n = 256, r = mulberry(7), waves: number[][] = [];
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, f = 2 + Math.floor(r() ** 1.6 * 26); waves.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 6.283, 1 / (f + 1.5)]); }
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [a, b, p, m] of waves) v += Math.sin(((a * x + b * y) / n) * 6.283 + p) * m; h[y * n + x] = v; }
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    out[i * 4] = 128 + Math.max(-127, Math.min(127, dx * 330)); out[i * 4 + 1] = 128 + Math.max(-127, Math.min(127, dy * 330)); out[i * 4 + 2] = 128 + Math.max(-127, Math.min(127, h[i] * 62)); out[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
});

/** Hoja de palmera con folíolos recortados. */
export const frondTexture = () => memo('frond', () => {
  const [c, g] = canvas(256, 128), r = mulberry(3);
  g.lineCap = 'round';
  for (let i = 0; i < 74; i++) {
    const x = 10 + (i / 74) * 236, len = 62 * Math.sin(Math.min(1, (i + 6) / 34) * 1.57) * (1 - Math.max(0, (i - 52) / 24) * 0.72);
    for (const s of [-1, 1]) {
      const g1 = 92 + r() * 60; g.strokeStyle = `rgb(${g1 * 0.62},${g1},${g1 * 0.36})`; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 14, 64 + s * len * 0.55, x + 26 + r() * 6, 64 + s * len); g.stroke();
    }
  }
  g.strokeStyle = '#8f8a4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 64); g.lineTo(250, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
});

/** Fachada de torre: una celda por departamento (balcón, ventanal, losa). */
export const glowTexture = () => memo('glow', () => {
  const [c, g] = canvas(64, 64), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.18, 'rgba(255,255,255,.55)'); q.addColorStop(0.5, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
});

/** Letrero con ampolletas: tipografía genérica, solo como referencia del lugar. */
export function signTexture(text: string, o: { w?: number; h?: number; size?: number; color?: string; bulbs?: boolean; arc?: number; font?: string } = {}) {
  const { w = 512, h = 128, size = 88, color = '#ffd9a0', bulbs = false, arc = 0, font = 'Georgia, serif' } = o;
  return memo(`sign:${text}`, () => {
    const [c, g] = canvas(w, h);
    g.font = `700 ${size}px ${font}`; g.textBaseline = 'middle'; g.textAlign = 'center';
    const widths = [...text].map((ch) => g.measureText(ch).width + size * 0.08), total = widths.reduce((a, b) => a + b, 0);
    let x = w / 2 - total / 2;
    [...text].forEach((ch, i) => {
      const cx = x + widths[i] / 2, u = (cx - w / 2) / (total / 2); x += widths[i];
      g.save(); g.translate(cx, h / 2 + arc * u * u - arc * 0.4); g.rotate((u * arc * 2) / (total / 2));
      g.lineJoin = 'round'; g.strokeStyle = bulbs ? '#7a2f1c' : 'rgba(40,20,10,.55)'; g.lineWidth = size * 0.1; g.strokeText(ch, 0, 0);
      g.fillStyle = color; g.fillText(ch, 0, 0);
      if (bulbs) { g.setLineDash([0.1, size * 0.1]); g.lineCap = 'round'; g.strokeStyle = '#fffbe8'; g.lineWidth = size * 0.055; g.strokeText(ch, 0, 0); g.setLineDash([]); }
      g.restore();
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}

/** Superficie de un pétalo de rosa: nervaduras en abanico desde la base, aterciopelada. Se multiplica por el rojo de cada pétalo. */
export const petalTexture = () => memo('petal', () => {
  const [c, g] = canvas(256, 256), r = mulberry(61); g.fillStyle = '#e9e4e4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const x = r() * 256, y = r() * 256, s = 4 + r() * 16, q = g.createRadialGradient(x, y, 0, x, y, s), l = r() < 0.5 ? '255,250,250' : '196,176,180'; q.addColorStop(0, `rgba(${l},.10)`); q.addColorStop(1, `rgba(${l},0)`); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
  g.lineCap = 'round';
  const vein = (x: number, y: number, a: number, len: number, w: number, depth: number) => { for (let k = 0; k < len; k++) { const nx = x + Math.cos(a) * 4, ny = y + Math.sin(a) * 4; g.strokeStyle = `rgba(150,96,108,${0.20 * (1 - k / len) + 0.05})`; g.lineWidth = w * (1 - (k / len) * 0.75); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (r() - 0.5) * 0.09; if (depth && r() < 0.075) vein(x, y, a + (r() < 0.5 ? -1 : 1) * (0.22 + r() * 0.25), (len - k) * 0.7, w * 0.6, depth - 1); } };
  for (let i = 0; i < 17; i++) { const u = (i / 16) * 2 - 1; vein(128 + u * 26, 256, -Math.PI / 2 + u * 0.72, 58, 1.7, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
});

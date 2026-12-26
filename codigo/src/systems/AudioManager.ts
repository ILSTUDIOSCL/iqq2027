/**
 * Todo el audio se sintetiza con Web Audio: olas, viento, fuegos artificiales y una pieza original
 * para piano y cuerdas en re mayor. No hay archivos ni derechos de terceros.
 */
type Mood = 'calma' | 'paseo' | 'emotivo' | 'climax';
const N: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const midi = (s: string) => N[s.slice(0, -1)] + 12 * (Number(s.slice(-1)) + 1);
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

// Progresión de ocho compases: bajo, arpegio y cuerdas
const BARS = [
  { bass: 'D2', arp: ['D3', 'A3', 'D4', 'F#4', 'A4', 'F#4', 'D4', 'A3'], pad: ['F#3', 'A3', 'D4'] },
  { bass: 'C#2', arp: ['C#3', 'A3', 'C#4', 'E4', 'A4', 'E4', 'C#4', 'A3'], pad: ['E3', 'A3', 'C#4'] },
  { bass: 'B1', arp: ['B2', 'F#3', 'B3', 'D4', 'F#4', 'D4', 'B3', 'F#3'], pad: ['D3', 'F#3', 'B3'] },
  { bass: 'G1', arp: ['G2', 'D3', 'B3', 'D4', 'F#4', 'D4', 'B3', 'D3'], pad: ['D3', 'G3', 'B3'] },
  { bass: 'F#1', arp: ['F#2', 'D3', 'A3', 'D4', 'F#4', 'D4', 'A3', 'D3'], pad: ['D3', 'F#3', 'A3'] },
  { bass: 'G1', arp: ['G2', 'D3', 'G3', 'B3', 'D4', 'B3', 'G3', 'D3'], pad: ['D3', 'G3', 'B3'] },
  { bass: 'E2', arp: ['E3', 'B3', 'E4', 'G4', 'B4', 'G4', 'E4', 'B3'], pad: ['G3', 'B3', 'E4'] },
  { bass: 'A1', arp: ['A2', 'E3', 'A3', 'C#4', 'E4', 'D4', 'C#4', 'A3'], pad: ['E3', 'A3', 'C#4'] },
];
// Melodía original: [compás, tiempo, nota, duración en tiempos]
const MELODY: [number, number, string, number][] = [
  [0, 0, 'F#5', 1.5], [0, 1.5, 'E5', 0.5], [0, 2, 'D5', 2], [1, 0, 'E5', 1.5], [1, 1.5, 'C#5', 0.5], [1, 2, 'A4', 2],
  [2, 0, 'D5', 1], [2, 1, 'F#5', 1], [2, 2, 'B5', 2], [3, 0, 'A5', 1.5], [3, 1.5, 'G5', 0.5], [3, 2, 'F#5', 2],
  [4, 0, 'A5', 1.5], [4, 1.5, 'F#5', 0.5], [4, 2, 'D5', 1], [4, 3, 'E5', 1], [5, 0, 'G5', 2], [5, 2, 'B5', 1], [5, 3, 'A5', 1],
  [6, 0, 'G5', 1.5], [6, 1.5, 'F#5', 0.5], [6, 2, 'E5', 2], [7, 0, 'E5', 1], [7, 1, 'F#5', 1], [7, 2, 'E5', 2],
];

class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private fx!: GainNode; private amb!: GainNode; private rev!: ConvolverNode;
  private pianoG!: GainNode; private melG!: GainNode; private padG!: GainNode; private bellG!: GainNode;
  private waveG!: GainNode; private waveF!: BiquadFilterNode; private windG!: GainNode;
  private piano = new Map<number, AudioBuffer>(); private noise!: AudioBuffer; private crackle!: AudioBuffer;
  private timer = 0; private nextBeat = 0; private beat = 0; private mood: Mood = 'calma'; private volume = 0.8; private muted = false;

  /** Solo para pruebas. */
  get debug() { return { ctx: this.ctx, out: this.master }; }
  get ready() { return !!this.ctx; }

  /** Se llama dentro del primer toque: así lo permiten iOS y Chrome. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC()); void c.resume();
    const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
    this.master = g(0, comp); this.setVolume(this.volume, this.muted);
    this.music = g(0.92, this.master); this.fx = g(0.8, this.master); this.amb = g(0.7, this.master);
    // reverberación generada
    const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const u = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.42 * u); d[i] = lp * (1 - u) ** 2.6; } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const wet = g(0.55, this.master); this.rev.connect(wet);
    const bus = (v: number, send: number) => { const n = g(v, this.music), s = g(send, this.rev); n.connect(s); return n; };
    this.pianoG = bus(0.5, 0.3); this.melG = bus(0, 0.45); this.padG = bus(0.1, 0.5); this.bellG = bus(0, 0.7);
    this.noise = this.makeNoise(6); this.crackle = this.makeCrackle();
    this.ambience();
    this.nextBeat = c.currentTime + 0.35; this.beat = 0; this.timer = window.setInterval(() => this.schedule(), 90); this.setMood(this.mood, 2.5);
    // prepara las notas de a una para no trabar la animación
    const all = [...new Set([...BARS.flatMap((b) => [b.bass, ...b.arp]), ...MELODY.map((m) => m[2])].flatMap((x) => [midi(x), midi(x) + 12]).map((m) => Math.round(m / 3) * 3))]; const warm = () => { const m = all.shift(); if (m === undefined || !this.ctx) return; this.pianoBuffer(m); window.setTimeout(warm, 45); }; warm();
  }

  private makeNoise(sec: number) {
    const c = this.ctx!, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let a = 0, e = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.985 * a + 0.12 * w; e = 0.8 * e + 0.2 * w; d[i] = a * 0.55 + e * 0.35; } const f = Math.floor(c.sampleRate * 0.4); for (let i = 0; i < f; i++) { const u = i / f; d[i] = d[i] * u + d[n - f + i] * (1 - u); } }
    return b;
  }
  private makeCrackle() { const c = this.ctx!, n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let k = 0; k < 150; k++) { const p = Math.floor((Math.random() ** 0.8) * (n - 900)), a = (0.25 + Math.random() * 0.75) * (1 - p / n); for (let i = 0; i < 700; i++) d[p + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 70); } return b; }

  private ambience() {
    const c = this.ctx!, loop = (rate: number, len: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopEnd = len; s.playbackRate.value = rate; s.start(); return s; };
    this.waveF = c.createBiquadFilter(); this.waveF.type = 'lowpass'; this.waveF.frequency.value = 700; this.waveG = c.createGain(); this.waveG.gain.value = 0.2; loop(1, 5.6).connect(this.waveF).connect(this.waveG).connect(this.amb);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6; this.windG = c.createGain(); this.windG.gain.value = 0.05; loop(0.62, 5.5).connect(f).connect(this.windG).connect(this.amb);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 180; lfo.connect(lg).connect(f.frequency); lfo.start();
  }
  /** `phase` es la misma onda que mueve la rompiente en pantalla; `near` 0..1 = cercanía a la orilla. */
  updateSea(phase: number, near: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime, s = (Math.sin(phase) * 0.5 + 0.5) ** 1.6;
    this.waveG.gain.setTargetAtTime((0.10 + 0.34 * s) * (0.4 + 0.6 * near), t, 0.25); this.waveF.frequency.setTargetAtTime(420 + 1500 * s * (0.4 + 0.6 * near), t, 0.25); this.windG.gain.setTargetAtTime(0.045 + 0.02 * Math.sin(phase * 0.31), t, 0.6);
  }

  private pianoBuffer(m: number) {
    let b = this.piano.get(m); if (b) return b;
    const c = this.ctx!, sr = c.sampleRate, f = hz(m), dur = Math.min(4.2, 5.4 - m / 28), n = Math.floor(sr * dur), d = new Float32Array(n), H = m > 76 ? 5 : m > 60 ? 8 : 11;
    for (let h = 1; h <= H; h++) { const fh = f * h * Math.sqrt(1 + 0.00042 * h * h); if (fh > 9000) break; const amp = (h === 1 ? 1 : 0.62 / h ** 1.15) * (h % 7 === 0 ? 0.3 : 1), dec = (0.95 + h * 0.62) * (0.55 + m / 95), w = (2 * Math.PI * fh) / sr, w2 = w * 1.0007; const k1 = Math.exp(-dec / sr); let e = amp, a1 = 0, a0 = Math.sin(-w), b1 = 0, b0 = Math.sin(-w2); const ca = 2 * Math.cos(w), cb = 2 * Math.cos(w2); // osciladores por recurrencia: diez veces más rápidos que Math.sin
      for (let i = 0; i < n; i++) { d[i] += e * (a1 + 0.6 * b1); e *= k1; const x = ca * a1 - a0; a0 = a1; a1 = x; const y = cb * b1 - b0; b0 = b1; b1 = y; } }
    let pk = 0; for (let i = 0; i < n; i++) { const a = Math.min(1, i / (sr * 0.006)), r = Math.min(1, (n - i) / (sr * 0.25)); d[i] = (d[i] + (i < sr * 0.02 ? (Math.random() - 0.5) * 0.12 : 0)) * a * r; pk = Math.max(pk, Math.abs(d[i])); }
    for (let i = 0; i < n; i++) d[i] /= pk; b = c.createBuffer(1, n, sr); b.copyToChannel(d, 0); this.piano.set(m, b); return b;
  }
  private note(name: string, t: number, vel: number, to: AudioNode, oct = 0) {
    const m = midi(name) + 12 * oct, base = Math.round(m / 3) * 3, s = this.ctx!.createBufferSource(), g = this.ctx!.createGain(), f = this.ctx!.createBiquadFilter();
    s.buffer = this.pianoBuffer(base); s.playbackRate.value = 2 ** ((m - base) / 12); f.type = 'lowpass'; f.frequency.value = 1100 + vel * 4200; g.gain.value = vel; s.connect(f).connect(g).connect(to); s.start(t); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  }
  private pad(notes: string[], t: number, dur: number) {
    const c = this.ctx!, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(this.mood === 'climax' ? 2600 : 1250, t + dur * 0.6); f.frequency.linearRampToValueAtTime(600, t + dur * 1.2);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + dur * 0.35); g.gain.setValueAtTime(0.11, t + dur * 0.85); g.gain.linearRampToValueAtTime(0, t + dur * 1.35); f.connect(g).connect(this.padG); let last: OscillatorNode | null = null;
    for (const n of notes) for (const [o, det] of [[0, -7], [0, 6], [12, 2]] as const) { const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = hz(midi(n) + o); s.detune.value = det; const q = c.createGain(); q.gain.value = o ? 0.35 : 1; s.connect(q).connect(f); s.start(t); s.stop(t + dur * 1.4); last = s; }
    if (last) last.onended = () => { f.disconnect(); g.disconnect(); };
  }
  private bell(name: string, t: number) { const c = this.ctx!, f = hz(midi(name) + 12), g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4); g.connect(this.bellG); for (const [r, a] of [[1, 1], [2.76, 0.25], [5.4, 0.08]]) { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f * r; q.gain.value = a; o.connect(q).connect(g); o.start(t); o.stop(t + 2.5); } }

  private schedule() {
    const c = this.ctx!; if (c.state !== 'running') return;
    if (this.nextBeat < c.currentTime - 1) this.nextBeat = c.currentTime + 0.1;
    while (this.nextBeat < c.currentTime + 0.35) {
      const bpm = this.mood === 'climax' ? 76 : this.mood === 'emotivo' ? 70 : 64, spb = 60 / bpm, bi = Math.floor(this.beat / 4) % 8, b = this.beat % 4, bar = BARS[bi], t = this.nextBeat, round = Math.floor(this.beat / 32), full = this.mood === 'emotivo' || this.mood === 'climax';
      const hum = () => (Math.random() - 0.5) * 0.014;
      if (b === 0) { this.note(bar.bass, t, 0.42, this.pianoG); if (full) this.note(bar.bass, t + 0.01, 0.3, this.pianoG, 1); this.pad(bar.pad, t, spb * 4); }
      for (const k of [0, 1]) { const i = b * 2 + k; if (this.mood === 'calma' && i % 2) continue; this.note(bar.arp[i], t + k * spb * 0.5 + Math.abs(hum()), (i === 0 ? 0.34 : 0.22) + Math.random() * 0.05, this.pianoG); }
      const sing = full || (this.mood === 'paseo' && round % 2 === 0);
      if (sing) for (const [mb, mt, n] of MELODY) if (mb === bi && Math.floor(mt) === b) { const at = t + (mt - b) * spb + 0.012 + Math.abs(hum()); this.note(n, at, full ? 0.6 : 0.42, this.melG); if (this.mood === 'climax') { this.note(n, at, 0.34, this.melG, 1); this.bell(n, at); } }
      this.nextBeat += spb; this.beat++;
    }
  }

  setMood(m: Mood, ramp = 3) {
    const changed = this.mood !== m; this.mood = m; if (!this.ctx) return; const t = this.ctx.currentTime, k = ramp / 3;
    const L = { calma: [0.34, 0, 0.32, 0], paseo: [0.5, 0.42, 0.4, 0], emotivo: [0.55, 0.62, 0.85, 0.1], climax: [0.62, 0.72, 1.35, 0.5] }[m];
    [this.pianoG, this.melG, this.padG, this.bellG].forEach((g, i) => g.gain.setTargetAtTime(L[i], t, k));
    if (changed && m === 'climax') this.beat = Math.ceil(this.beat / 32) * 32; // el tema entra desde el comienzo
  }
  setVolume(v: number, muted: boolean) { this.volume = v; this.muted = muted; if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : v * v * 1.15, this.ctx.currentTime, 0.08); }
  pause(p: boolean) { if (this.ctx) void (p ? this.ctx.suspend() : this.ctx.resume()); }

  private burstNoise(t: number, f0: number, f1: number, dur: number, vol: number, pan: number, buf = this.noise, type: BiquadFilterType = 'lowpass') {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = buf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(this.fx); const send = c.createGain(); send.gain.value = 0.35; p.connect(send).connect(this.rev); s.start(t, buf === this.noise ? Math.random() * 3 : 0); s.stop(t + dur + 0.05); s.onended = () => { p.disconnect(); send.disconnect(); };
  }
  launch(_rise: number, pan: number) { if (!this.ctx || Math.random() < 0.45) return; this.burstNoise(this.ctx.currentTime, 900, 2600, 0.9, 0.028, pan, this.noise, 'bandpass'); }
  /** El sonido llega medio segundo después del destello, como en la playa. */
  boom(scale: number, crackle: boolean, pan: number) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + 0.42 + Math.random() * 0.15; this.burstNoise(t, 1500, 90, 1.3, 0.5 * scale, pan);
    const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.45); g.gain.setValueAtTime(0.34 * scale, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.65);
    if (crackle) this.burstNoise(t + 0.55, 6500, 3800, 1.9, 0.16, pan, this.crackle, 'highpass');
  }
  /** Campanita al descubrir un recuerdo. */
  chime() { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.bellG.gain.value; if (g < 0.35) { this.bellG.gain.setTargetAtTime(0.5, t, 0.02); this.bellG.gain.setTargetAtTime(this.mood === 'climax' ? 0.5 : 0.05, t + 2.6, 0.5); } ['D5', 'F#5', 'A5', 'D6'].forEach((n, i) => this.bell(n, t + i * 0.11)); }
  step(near: number) { if (!this.ctx) return; this.burstNoise(this.ctx.currentTime, 1100 + near * 500, 380, 0.15, 0.035, 0, this.noise, 'bandpass'); }
  dispose() { clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; this.piano.clear(); }
}
export const audio = new AudioManager();
export type { Mood };

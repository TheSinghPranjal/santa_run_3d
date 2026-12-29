import { clamp, damp } from '../util.js';

const midi = n => 440 * Math.pow(2, (n - 69) / 12);
// "Jingle Bells" (J. Pierpont, 1857, public domain) and an original verse, as [beat, note, length]
const CHORUS = [[0, 64, 1], [1, 64, 1], [2, 64, 2], [4, 64, 1], [5, 64, 1], [6, 64, 2], [8, 64, 1], [9, 67, 1], [10, 60, 1.5], [11.5, 62, .5], [12, 64, 4], [16, 65, 1], [17, 65, 1], [18, 65, 1.5], [19.5, 65, .5], [20, 65, 1], [21, 64, 1], [22, 64, 1], [23, 64, .5], [23.5, 64, .5], [24, 67, 1], [25, 67, 1], [26, 65, 1], [27, 62, 1], [28, 60, 4]];
const VERSE = [[0, 67, 1.5], [1.5, 72, .5], [2, 71, 1], [3, 67, 1], [4, 69, 1.5], [5.5, 72, .5], [6, 67, 2], [8, 65, 1.5], [9.5, 69, .5], [10, 67, 1], [11, 64, 1], [12, 62, 1], [13, 64, 1], [14, 67, 2], [16, 72, 1.5], [17.5, 74, .5], [18, 76, 1], [19, 72, 1], [20, 69, 1], [21, 71, 1], [22, 72, 2], [24, 65, 1], [25, 69, 1], [26, 67, .5], [26.5, 65, .5], [27, 62, 1], [28, 60, 3]];
const CH = { a: [48, 48, 48, 48, 53, 48, 50, 55], b: [48, 53, 53, 48, 48, 53, 50, 48] };

/** All sound is synthesised, so nothing has to stream or decode. */
export class AudioEngine {
  constructor() { this.vol = { music: 0.55, sfx: 0.9 }; this.on = { music: true, sfx: true }; this.ctx = null; this.want = false; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume(); return; } const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    try { this.init(new AC({ latencyHint: 'interactive' })); } catch { this.ctx = null; }
  }
  init(c) {
    this.ctx = c; const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination); this.master = G(0.9, comp); this.music = G(0, this.master); this.sfx = G(0, this.master);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    // small synthetic room for the bells
    const ir = c.createBuffer(2, c.sampleRate * 1.5, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = G(0.22, this.master); this.rev.connect(rg);
    const loop = (type, f, q, to) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = G(0, to); s.connect(b); b.connect(g); s.start(0, Math.random()); return { b, g }; };
    this.wind = loop('bandpass', 420, 0.7, this.sfx); this.roll = loop('bandpass', 180, 0.9, this.sfx); this.skid = loop('bandpass', 2400, 0.8, this.sfx); this.water = loop('lowpass', 900, 0.4, this.sfx); this.fire = loop('lowpass', 320, 1.2, this.sfx); this.apply(); this.beat = 0; this.next = c.currentTime + 0.1; this.bpm = 118;
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(this.on.music ? this.vol.music * 0.5 : 0, t, 0.08); this.sfx.gain.setTargetAtTime(this.on.sfx ? this.vol.sfx : 0, t, 0.05); }
  settings(s) { if ('music' in s) this.on.music = !!s.music; if ('sfx' in s) this.on.sfx = !!s.sfx; if ('musicVolume' in s) this.vol.music = s.musicVolume; if ('sfxVolume' in s) this.vol.sfx = s.sfxVolume; this.apply(); }
  pause(p) { this.paused = p; if (!this.ctx) return; p ? this.ctx.suspend() : this.ctx.resume(); if (!p) this.next = this.ctx.currentTime + 0.08; }
  tone(f, t, len, { type = 'sine', v = 0.2, to = this.sfx, a = 0.004, slide = 0, rev = 0 } = {}) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(to); if (rev) g.connect(this.rev); o.start(t); o.stop(t + len + 0.02); }
  hiss(t, len, { f = 2000, q = 0.8, v = 0.3, type = 'bandpass', slide = 0, to = this.sfx } = {}) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.setValueAtTime(f, t); if (slide) b.frequency.exponentialRampToValueAtTime(slide, t + len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + len + 0.02); }
  bell(n, t, len, v, snow) { const f = midi(n), P = snow ? [[1, 1], [2.76, 0.42], [5.4, 0.16]] : [[1, 1], [2, 0.62], [3.01, 0.26], [4.1, 0.1]]; for (const [k, a] of P) this.tone(f * k, t, (snow ? 1.3 : 0.75) * Math.max(0.5, len * 0.45) / Math.sqrt(k), { v: v * a, to: this.music, rev: 1, a: 0.003 }); }
  play(name, o = {}) {
    if (!this.ctx || !this.on.sfx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime + 0.002;
    switch (name) {
      case 'coin': { const n = 84 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, Math.floor((o.chain || 0) / 2))]; this.tone(midi(n), t, 0.10, { v: 0.12, type: 'triangle' }); this.tone(midi(n + 7), t + 0.055, 0.26, { v: 0.13, type: 'triangle', rev: 1 }); break; }
      case 'gift': [72, 76, 79, 84].forEach((n, i) => this.tone(midi(n + (o.rare ? 5 : 0)), t + i * 0.055, 0.35, { v: 0.14, type: 'triangle', rev: 1 })); this.hiss(t, 0.18, { f: 5200, v: 0.07 }); break;
      case 'jump': this.tone(o.super ? 260 : 210, t, 0.24, { v: 0.2, slide: o.super ? 980 : 520, type: 'sine' }); this.hiss(t, 0.2, { f: 700, slide: 2600, v: 0.16 }); this.hiss(t, 0.05, { f: 1500, v: 0.35, q: 2 }); break;
      case 'land': this.tone(120, t, 0.18, { v: 0.36 * clamp((o.impact || 8) / 9, 0.4, 1.2), slide: 45 }); this.hiss(t, 0.24, { f: 1400, slide: 300, v: 0.30 }); break;
      case 'crash': this.tone(150, t, 0.4, { v: 0.5, slide: 38, type: 'triangle' }); this.hiss(t, 0.42, { f: 1800, slide: 240, v: 0.6, q: 0.5 }); this.tone(430, t + 0.02, 0.12, { v: 0.12, type: 'square', slide: 170 }); break;
      case 'shieldHit': this.hiss(t, 0.5, { f: 6000, slide: 1800, v: 0.3, q: 3 }); [90, 95, 99].forEach((n, i) => this.tone(midi(n), t + i * 0.03, 0.5, { v: 0.08, rev: 1 })); break;
      case 'pickup': [67, 74, 79, 86].forEach((n, i) => this.tone(midi(n), t + i * 0.045, 0.3, { v: 0.12, type: 'sawtooth', rev: 1 })); break;
      case 'power': [55, 62, 67, 71, 74, 79].forEach((n, i) => this.tone(midi(n), t + i * 0.035, 0.55, { v: 0.10, type: 'triangle', rev: 1 })); this.hiss(t, 0.5, { f: 500, slide: 6000, v: 0.2 }); break;
      case 'expire': this.tone(660, t, 0.35, { v: 0.12, slide: 220, type: 'triangle' }); break;
      case 'warn': this.tone(880, t, 0.08, { v: 0.08, type: 'square' }); break;
      case 'drift': this.hiss(t, 0.25, { f: 3000, v: 0.2 }); break;
      case 'boost': this.hiss(t, 0.45, { f: 500, slide: 3400, v: 0.28 }); this.tone(180, t, 0.4, { v: 0.16, slide: 520, type: 'sawtooth' }); break;
      case 'combo': [79, 83, 86].forEach((n, i) => this.tone(midi(n + 2 * ((o.n || 2) - 2)), t + i * 0.05, 0.22, { v: 0.1, type: 'triangle', rev: 1 })); break;
      case 'near': this.hiss(t, 0.28, { f: 900, slide: 260, v: 0.24, q: 1.4 }); break;
      case 'slip': this.tone(520, t, 0.5, { v: 0.12, slide: 180 }); this.hiss(t, 0.4, { f: 4200, v: 0.12 }); break;
      case 'gameOver': [67, 64, 60, 55].forEach((n, i) => this.tone(midi(n), t + i * 0.17, 0.6, { v: 0.16, type: 'triangle', rev: 1 })); break;
      case 'start': [60, 64, 67, 72, 76].forEach((n, i) => this.tone(midi(n), t + i * 0.08, 0.5, { v: 0.12, type: 'triangle', rev: 1 })); break;
      case 'thud': this.tone(90, t, 0.3, { v: 0.4, slide: 40 }); this.hiss(t, 0.3, { f: 600, v: 0.3 }); break;
    }
  }
  /** Continuous sounds follow the ride; the music is scheduled a little ahead. */
  update(dt, s) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime, k = clamp(s.speed / 30, 0, 1.4), set = (n, v, f) => { n.g.gain.setTargetAtTime(v, t, 0.06); if (f) n.b.frequency.setTargetAtTime(f, t, 0.06); };
    set(this.wind, s.playing ? 0.05 + 0.20 * k + 0.05 * s.gust : 0.03 + 0.03 * s.gust, 320 + 620 * k); set(this.roll, s.playing && s.grounded ? 0.10 + 0.16 * k : 0, 130 + 260 * k); set(this.skid, s.playing && s.drift ? 0.17 : s.playing && s.grounded ? 0.035 * Math.abs(s.steer) : 0, s.snow ? 3000 : 2100); set(this.water, 0.03 + 0.16 * s.fall, 700 + 900 * s.fall); set(this.fire, s.boost ? 0.5 : 0);
    if (!this.on.music) { this.next = t + 0.1; return; } const spb = 60 / (this.bpm + 22 * clamp((s.speed - 12) / 19, 0, 1));
    if (this.next < t - 0.5) this.next = t + 0.05; while (this.next < t + 0.22) { this.#beat(this.beat, this.next, spb, s.snow); this.beat = (this.beat + 0.5) % 128; this.next += spb * 0.5; }
  }
  #beat(b, t, spb, snow) {
    const sec = Math.floor(b / 32), q = b % 32, mel = sec % 2 ? CHORUS : VERSE, ch = (sec % 2 ? CH.a : CH.b)[Math.floor(q / 4)], half = q % 1; const sw = half ? spb * 0.06 : 0; t += sw;
    for (const [at, n, l] of mel) if (Math.abs(at - q) < 0.01) { this.bell(n + (snow ? 12 : 5), t, l * spb, 0.15, snow); if (sec === 3) this.bell(n + (snow ? 16 : 9), t, l * spb, 0.05, snow); }
    if (q % 2 === 0) this.tone(midi(ch - 12 + 5), t, spb * 0.9, { v: 0.30, type: 'triangle', to: this.music }); if (q % 2 === 1.5) this.tone(midi(ch - 5 + 5), t, spb * 0.4, { v: 0.2, type: 'triangle', to: this.music });
    if (half || q % 2 === 1) for (const o of [0, 4, 7]) this.tone(midi(ch + 12 + 5 + (o === 4 && ch % 12 === 2 ? 3 : o)), t, 0.13, { v: 0.045, type: snow ? 'triangle' : 'sawtooth', to: this.music });
    this.hiss(t, half ? 0.05 : 0.09, { f: snow ? 8200 : 6400, q: 2.5, v: half ? 0.10 : 0.17, to: this.music }); if (q % 4 === 0) this.tone(110, t, 0.2, { v: 0.5, slide: 45, to: this.music }); if (q % 4 === 2) { this.hiss(t, 0.12, { f: 1900, v: 0.22, to: this.music }); this.tone(330, t, 0.09, { v: 0.12, slide: 220, to: this.music }); } if (!snow && (q % 4 === 1.5 || q % 4 === 3.5)) this.tone(q % 4 > 2 ? 392 : 523, t, 0.09, { v: 0.11, slide: 300, to: this.music });
  }
}
export { damp };

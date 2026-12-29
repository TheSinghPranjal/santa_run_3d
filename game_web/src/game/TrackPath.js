import { WORLD } from '../config.js';
import { rng, smooth, noise2, clamp, hash, lerp } from '../util.js';

/**
 * The mountain itself, as pure maths. Every height, bend and creek is a
 * continuous function of the distance `s`, so neighbouring chunks share exactly
 * the same edge and the run never ends.
 *
 *   s    distance down the mountain (m)
 *   lat  sideways offset from the centre line (m, + is right)
 */
export class TrackPath {
  constructor(seed = 1) {
    this.seed = seed;
    const r = rng(hash(seed, 77)), T = Math.PI * 2;
    this.bends = [[20, T / 540, r() * T], [8, T / 233, r() * T], [2.6, T / 118, r() * T]];
    this.humps = [[0.055, T / 176, r() * T], [0.038, T / 92, r() * T]];
    this.grade = 0.135;
    this.origin = { x: 0, y: 0, z: 0 };
  }
  setOrigin(s) { this.origin.z = -s; this.origin.y = this.cy(s); }
  cx(s) { let x = 0; for (const [a, k, p] of this.bends) x += a * (Math.sin(k * s + p) - Math.sin(p)); return x * this.#ease(s); }
  #ease(s) { return 1; }
  cy(s) { let y = -this.grade * s; for (const [a, k, p] of this.humps) y += (a / k) * (Math.cos(k * s + p) - Math.cos(p)); return y; }
  slope(s) { let y = -this.grade; for (const [a, k, p] of this.humps) y -= a * Math.sin(k * s + p); return y; }
  /** d(cx)/ds — the heading of the track. */
  yawT(s) { let x = 0; for (const [a, k, p] of this.bends) x += a * k * Math.cos(k * s + p); return x; }
  curvature(s) { let x = 0; for (const [a, k, p] of this.bends) x -= a * k * k * Math.sin(k * s + p); return x; }

  chunk(i) {
    // deterministic per-chunk scenery decisions, needed by the height function
    const r = rng(hash(this.seed, i * 13 + 5)), L = WORLD.chunkLength;
    const creek = i > 0 && i % 3 === 1, s0 = i * L;
    return { creek, creekS: s0 + L * (0.42 + 0.16 * r()), broken: r() < 0.5, narrow: !creek && i > 3 && r() < 0.2, cliff: r(), hut: r(), arch: i % 4 === 2 };
  }
  /** Half-width of the rideable track (narrow passages squeeze it smoothly). */
  half(s) {
    const L = WORLD.chunkLength, i = Math.floor(s / L), c = this.#c(i);
    if (!c.narrow) return WORLD.trackHalf;
    const t = (s - i * L) / L; return lerp(WORLD.trackHalf, WORLD.narrowHalf, smooth(0.12, 0.3, t) * smooth(0.88, 0.7, t));
  }
  #cache = new Map();
  #c(i) { let c = this.#cache.get(i); if (!c) { if (this.#cache.size > 40) this.#cache.clear(); this.#cache.set(i, c = this.chunk(i)); } return c; }
  info(i) { return this.#c(i); }
  /** 0..1 how deep inside a creek bed this point is. */
  creek(s) { const i = Math.floor(s / WORLD.chunkLength), c = this.#c(i); if (!c.creek) return 0; const d = Math.abs(s - c.creekS); return smooth(6.4, 3.4, d); }

  riverWidth(s) { return 15 + 4 * Math.sin(s * 0.0131 + this.seed) + 2 * Math.sin(s * 0.041); }
  riverStart(s) { return this.half(s) + 4.6 + 1.2 * Math.sin(s * 0.052 + 2); }
  static WATER = -1.45;

  /** Ground height relative to the centre line. `deck` = what the board rides on (bridges included). */
  ground(s, lat, deck = false) {
    const hw = this.half(s), a = Math.abs(lat), n = noise2(lat * 0.21 + 31, s * 0.21);
    let h = 0.30 * Math.pow(clamp(a / hw, 0, 1.25), 4) + 0.035 * noise2(lat * 0.55, s * 0.4) * smooth(hw + 2, hw - 1, a);
    if (lat < -hw) {                                   // hillside and cliffs
      const l = -lat - hw, cl = 0.55 + 0.45 * Math.sin(s * 0.017 + this.seed * 1.7) + 0.25 * noise2(s * 0.03, 9);
      h += 0.55 * smooth(0, 1.6, l) + 0.16 * l * smooth(1, 6, l) + n * 0.45 * smooth(1, 5, l);
      h += clamp(cl, 0, 1.2) * 13 * smooth(7.5 + 2 * n, 13 + 2.4 * n, l) + 0.42 * Math.max(0, l - 9);
      h += 3.2 * noise2(lat * 0.07, s * 0.05) * smooth(6, 16, l);
    } else if (lat > hw) {                             // bank, river, far shore, then the drop to the sea
      const l = lat - hw, r0 = this.riverStart(s) - hw, rw = this.riverWidth(s), far = r0 + rw;
      h += 0.38 * smooth(0, 1.2, l) * smooth(r0 - 0.6, r0 - 2.6, l);
      h = lerp(h, -3.1 + 0.5 * n, smooth(r0 - 2.3, r0 + 1.9, l));
      h = lerp(h, 0.9 + 1.4 * noise2(s * 0.035, 3) + n * 0.5, smooth(far - 2.4, far + 2.2, l));
      const o = l - far - 9; if (o > 0) h += -o * 0.62 - o * o * 0.006 + 4 * noise2(lat * 0.05, s * 0.04) * smooth(0, 12, o);
    }
    const c = this.creek(s);
    if (c > 0 && !deck) { const d = -2.9 + 0.3 * n; h = lerp(h, Math.min(h, d + 12.5 * smooth(11.2, 12.8, -lat - hw) + Math.max(0, -lat - hw - 13) * 0.3), c); }
    return h;
  }
  /** Path coordinates -> world position (relative to the floating origin). */
  place(s, lat, h, out) {
    const near = clamp(lat, -26, 26), t = this.yawT(s), l = 1 / Math.sqrt(1 + t * t);
    out.x = this.cx(s) + near * l + (lat - near) - this.origin.x;
    out.z = -s + near * t * l - this.origin.z;
    out.y = this.cy(s) + h - this.origin.y;
    return out;
  }
  yaw(s) { return -Math.atan(this.yawT(s)); }
  pitch(s) { return Math.atan(this.slope(s)); }
}

import { POWERS, POWER_COOLDOWN } from '../config.js';

/** Timers, stacking, upgrades and the stored slot for the six powers. */
export class PowerUpManager {
  constructor(cb) { this.cb = cb; this.levels = {}; this.reset(); }
  reset() { this.active = {}; this.slot = null; this.cool = 0; this.shieldHits = 0; }
  setLevels(l = {}) { this.levels = { ...l }; }
  level(id) { return Math.max(0, Math.min(5, this.levels[id] | 0)); }
  duration(id) { return POWERS[id].duration + POWERS[id].perLevel * this.level(id); }
  /** Picking one up stores it; if the slot is taken the older one fires at once. */
  collect(id) { if (this.slot) this.#start(this.slot); this.slot = id; this.cb.slot(id); }
  use() { if (!this.slot || this.cool > 0) return false; const id = this.slot; this.slot = null; this.#start(id); this.cb.slot(null); return true; }
  #start(id) { const d = this.duration(id); this.active[id] = { left: d, total: d, warned: false }; if (id === 'shield') this.shieldHits = POWERS.shield.hits + Math.floor(this.level(id) / POWERS.shield.hitsEvery); this.cool = POWER_COOLDOWN; this.cb.start(id, d); }
  has(id) { return !!this.active[id]; }
  ratio(id) { const a = this.active[id]; return a ? a.left / a.total : 0; }
  get magnetRadius() { return this.has('magnet') ? POWERS.magnet.radius + POWERS.magnet.radiusPerLevel * this.level('magnet') : 0; }
  /** Shield soaks a hit. Returns true if the crash was absorbed. */
  absorb() { if (!this.has('shield')) return false; if (--this.shieldHits <= 0) this.end('shield'); return true; }
  end(id) { if (this.active[id]) { delete this.active[id]; this.cb.end(id); } }
  update(dt) { this.cool = Math.max(0, this.cool - dt); for (const [id, a] of Object.entries(this.active)) { a.left -= dt; if (a.left < 1.5 && !a.warned) { a.warned = true; this.cb.warn(id); } if (a.left <= 0) this.end(id); } }
  list() { return Object.entries(this.active).map(([id, a]) => ({ id, left: +a.left.toFixed(1), total: +a.total.toFixed(1) })); }
}

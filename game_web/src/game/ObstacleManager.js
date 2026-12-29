import * as THREE from 'three';
import { WORLD, LOD, DIFFICULTY as D, PLAYER } from '../config.js';
import { rng, hash, clamp, lerp, curveAt, smooth } from '../util.js';
import { ObstacleModels } from '../entities/ObstacleModels.js';

/**
 * The obstacle catalogue. hl/hs/hh = half width, half length, height of the
 * simplified collision box; diff = difficulty at which it may first appear.
 */
export const OBSTACLES = {
  tree: { hl: 0.42, hs: 0.42, hh: 4, diff: 0, w: 1.2 },
  rock: { hl: 0.92, hs: 0.8, hh: 1.12, diff: 0, w: 1.3 },
  log: { hl: 2.2, hs: 0.3, hh: 0.62, diff: 0, w: 0.9, jump: true },
  barrier: { hl: 1.38, hs: 0.18, hh: 0.98, diff: 0.05, w: 1.1, jump: true },
  mound: { hl: 1.45, hs: 2.4, hh: 0, diff: 0, w: 0.6, effect: 'ramp' },
  ice: { hl: 1.4, hs: 2.3, hh: 0.02, diff: 0.12, w: 0.5, effect: 'slip' },
  cluster: { hl: 1.02, hs: 0.72, hh: 1.4, diff: 0.1, w: 1 },
  snowman: { hl: 0.5, hs: 0.45, hh: 1.75, diff: 0.14, w: 1, moving: true },
  reindeer: { hl: 0.95, hs: 0.4, hh: 1.75, diff: 0.2, w: 0.9, moving: true },
  snowball: { hl: 0.86, hs: 0.8, hh: 1.75, diff: 0.26, w: 0.9, moving: true },
  branch: { hl: 2.1, hs: 0.4, hh: 0.62, diff: 0.3, w: 0.8, moving: true, jump: true },
  bridge: { hl: 2.55, hs: 1.6, hh: 0.05, diff: 0, w: 0, effect: 'gap' },
};
const TYPES = Object.keys(OBSTACLES), LANES = [-3.15, 0, 3.15];

export class ObstacleManager {
  constructor(ctx, models) { this.ctx = ctx; this.models = models; this.group = new THREE.Group(); this.active = []; this.pool = {}; this.v = new THREE.Vector3(); }
  setWorld() { this.clear(); for (const l of Object.values(this.pool)) l.forEach(o => this.group.remove(o.obj)); this.pool = Object.fromEntries(TYPES.map(t => [t, []])); for (const b of Object.values(this.batches || {})) b.lods.forEach(l => l.dispose()); this.batches = this.models.batches(); for (const b of Object.values(this.batches)) this.group.add(...b.lods.map(l => l.mesh)); }
  /** Cull, pick a detail level and batch everything on the track. */
  cull(view) {
    const near = (LOD.obstacle * this.ctx.quality.detail) ** 2; for (const k in this.batches) for (const l of this.batches[k].lods) l.begin();
    for (const o of this.active) {
      const g = o.obj, p = g.position; if (o.type === 'bridge') continue; const b = g.batch && this.batches[g.batch], r = b ? b.r * 1.15 : 3, cast = view.inShadow(p.x, p.y, p.z, r), seen = cast || (view.inView(p.x, p.y, p.z, r) && !view.occluded(p.x, p.y, p.z, r));
      if (!b) { g.visible = seen; for (const m of g.skins) m.castShadow = cast; continue; } if (!seen) continue; g.updateMatrix(); b.lods[p.distanceToSquared(view.eye) < near ? 0 : 1].push(g.matrix.elements, 0, cast && b.cast);
    }
    for (const k in this.batches) for (const l of this.batches[k].lods) l.end();
  }
  /** Pre-build a few of each so nothing is created mid-run. */
  warm() { for (const [t, n] of Object.entries({ tree: 6, rock: 8, log: 5, barrier: 6, mound: 2, ice: 2, cluster: 5, snowman: 3, reindeer: 2, snowball: 2, branch: 2, bridge: 2 })) for (let i = 0; i < n; i++) this.#free(this.#new(t)); }
  #new(type) { const o = { type, def: OBSTACLES[type], obj: this.models.make(type), s: 0, lat: 0, h: 0 }; if (o.obj.skins) this.group.add(o.obj); return o; }
  #free(o) { o.obj.visible = false; this.pool[o.type].push(o); }
  clear() { for (const o of this.active) this.#free(o); this.active.length = 0; }
  reset(seed, path) { this.clear(); this.path = path; this.r = rng(hash(seed, 4711)); this.next = D.safeStart; this.safe = 0; this.prev = { s: 0, lat: 0 }; this.bridgeDone = new Set(); this.sinceMoving = 0; this.route = [[0, 0]]; }

  spawn(type, s, lat, o = {}) {
    const p = this.pool[type].pop() || this.#new(type); Object.assign(p, { s, lat, s0: s, lat0: lat, h: 0, hit: false, passed: false, t: 0, amp: 0, freq: 1, phase: 0, scale: 1, side: 1, spin: 0 }, o); p.obj.visible = true; this.active.push(p); return p;
  }
  level(s) { return curveAt(D.curve, s); }

  /** Plans the course ahead of the player. The safe lane is always reachable and always clear. */
  generate(playerS, speedAt, collectibles) {
    const { path, r } = this, horizon = playerS + WORLD.chunkLength * 2.9;
    while (this.next < horizon) {
      const s = this.next, d = this.level(s), v = speedAt(s), react = lerp(D.reactionEasy, D.reactionHard, d), hw = path.half(s), lim = hw - 1.15, i = Math.floor(s / WORLD.chunkLength), info = path.info(i);
      // bridges: keep the approach clear, then handle the missing planks
      if (info.creek && Math.abs(s - info.creekS) < 13) {
        if (!this.bridgeDone.has(i)) { this.bridgeDone.add(i); const broken = info.broken && i > 2; let to = this.safe; if (broken) { const side = hash(path.seed, i) % 2 ? 1 : -1; this.spawn('bridge', info.creekS, side * 2.9); to = -side * 2.6; } this.#coins(collectibles, info.creekS, to, broken ? 'line' : 'curve'); this.safe = to; this.prev = { s: info.creekS, lat: to }; this.route.push([info.creekS, to]); }
        this.next = info.creekS + 14 + v * 0.35; continue;
      }
      const reach = clamp((s - this.prev.s) / v * PLAYER.steerSpeed * 0.52, 0.6, 7), want = LANES[Math.floor(r() * 3)]; let safe = clamp(clamp(want, this.prev.lat - reach, this.prev.lat + reach), -lim, lim);
      const free = (lat, hl, room = 0.62) => Math.abs(lat - safe) > hl + PLAYER.halfWidth + room, fit = (lat, hl) => clamp(lat, -hw + hl * 0.75, hw - hl * 0.75);
      const pick = f => { const l = TYPES.filter(t => OBSTACLES[t].w && OBSTACLES[t].diff <= d + 0.001 && f(OBSTACLES[t], t)); let q = r() * l.reduce((a, t) => a + OBSTACLES[t].w, 0); for (const t of l) if ((q -= OBSTACLES[t].w) <= 0) return t; return l[0] || 'rock'; };
      let gap = v * react, pattern = 'line'; const roll = r();
      const still = (o, t) => !o.moving && !o.effect && t !== 'log';
      if (d >= D.fullWidthFrom && roll < 0.13 + 0.07 * d) {                                        // jump row: blocks everything, low enough to clear
        const logs = r() < 0.5; if (logs) { this.spawn('log', s, -hw + 2.2, { yaw: r.range(-0.05, 0.05) }); this.spawn('log', s, hw - 2.2, { yaw: r.range(-0.05, 0.05) }); } else for (const l of [-3.3, 0, 3.3]) this.spawn('barrier', s, l * hw / 5); pattern = 'jump'; gap *= 1.15; this.needJump = s;
      } else if (roll < 0.30 && d >= D.movingFrom && r() < D.movingChance + 0.5 * d) {              // moving hazards
        const t = pick(o => o.moving), o = OBSTACLES[t], sides = LANES.filter(l => free(l, o.hl)); const lat = fit(sides.length ? r.pick(sides) : (safe > 0 ? -3.2 : 3.2), o.hl);
        if (t === 'snowman') { const lo = -hw + 0.8, hi = hw - 0.8, a = safe > lat ? lo : safe + 1.55, b = safe > lat ? safe - 1.55 : hi; this.spawn(t, s, (a + b) / 2, { amp: Math.max(0, (b - a) / 2), freq: r.range(1.0, 1.5) + d * 0.7, phase: r() * 6 }); }
        else if (t === 'reindeer') this.spawn(t, s, lat, { side: r() < 0.5 ? 1 : -1 });
        else if (t === 'snowball') this.spawn(t, s, lat);
        else { const side = safe > 0 ? -1 : 1; if (free(side * (hw - 2.0), 2.1, 0.3)) this.spawn('branch', s, side * (hw - 2.0), { yaw: side * 0.12 }); else { this.spawn('branch', s, 0); pattern = 'jump'; } }
        gap *= 1.12;
      } else if (roll < 0.40 && d > 0.1) {                                                          // slalom
        const n = 3 + Math.floor(r() * (2 + 2 * d)), st = Math.max(v * (1.02 - 0.24 * d), 11); let side = r() < 0.5 ? -1 : 1, q = s; for (let j = 0; j < n; j++) { const ci = Math.floor(q / WORLD.chunkLength), c = path.info(ci); if (c.creek && Math.abs(q - c.creekS) < 14) break; const h2 = path.half(q), t = pick(still); this.spawn(t, q, side * 1.55, this.#var()); if (d > 0.45 && r() < 0.6) this.spawn(pick(still), q, side * (h2 - 0.9), this.#var()); safe = -side * 2.1; this.#coins(collectibles, q, safe, 'zigzag'); this.prev = { s: q, lat: safe }; this.route.push([q, safe]); q += st; side = -side; } this.safe = safe; this.next = q + v * 0.5; continue;
      } else if (roll < 0.49) {                                                                     // launch mound
        this.spawn('mound', s, safe); pattern = 'ramp'; for (const l of LANES) if (free(l, 1.02, 1.0) && r() < 0.35 + d * 0.5) this.spawn(pick(still), s + 1, fit(l, 1), this.#var()); gap = Math.max(gap * 1.35, v * 1.55);
      } else {                                                                                      // dodge row
        const open = LANES.filter(l => free(l, 0.95)), n = d > D.doubleRowFrom && r() < 0.35 + d * 0.55 ? 2 : 1; open.sort(() => r() - 0.5);
        for (const l of open.slice(0, n)) { const t = pick(still); this.spawn(t, s + r.range(-0.8, 0.8), fit(l, OBSTACLES[t].hl * 0.6), this.#var()); }
        if (!open.length) this.spawn('tree', s, safe > 0 ? -hw + 0.9 : hw - 0.9);
        if (r() < 0.16 && d >= 0.12) { const l = open[n] ?? null; if (l !== null) this.spawn('ice', s + 2, l); }
        pattern = r() < 0.5 ? 'line' : r() < 0.5 ? 'curve' : 'risk';
      }
      this.#coins(collectibles, s, safe, pattern); this.safe = safe; this.prev = { s, lat: safe }; this.route.push([s, safe, pattern]); this.next = s + Math.max(gap, 12) * r.range(0.95, 1.2);
    }
    if (this.route.length > 60) this.route.splice(0, 20);
  }
  #var() { return { yaw: this.r() * 6.28, scale: this.r.range(0.92, 1.1) }; }
  #coins(col, s, lat, pattern) { col.plan(this.prev.s, this.prev.lat, s, lat, pattern, this.r, this.path); }

  update(dt, t, pl) {
    const { path, v } = this;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const o = this.active[i], g = o.obj, ahead = o.s0 - pl.s; if (o.s < pl.s - 13) { this.#free(o); this.active.splice(i, 1); continue; }
      o.t += dt; let yaw = o.yaw || 0, extra = 0;
      switch (o.type) {
        case 'snowman': { const q = Math.sin(o.t * o.freq + o.phase); o.lat = o.lat0 + o.amp * q; const c = Math.cos(o.t * o.freq + o.phase); g.bones.mid.rotation.z = -c * 0.12; g.bones.head.rotation.z = -c * 0.16; g.bones.root.rotation.z = c * 0.05; extra = Math.abs(Math.sin(o.t * 5)) * 0.05; yaw = 0; break; }
        case 'reindeer': { // gallops over the track early, then stands its ground in a lane that is not the safe one
          const u = smooth(58, 13, ahead), from = o.side * 11; const L = lerp(from, o.lat0, u), sp = Math.abs(L - o.lat) / Math.max(dt, 1e-3); o.lat = L; const run = clamp(sp / 5, 0, 1), f = o.t * 11, B = g.bones; yaw = lerp(0, -o.side * Math.PI / 2 * -1, 1) * -1 + 0; g.dir = -o.side;
          for (const [n, ph] of [['FL', 0], ['FR', 0.6], ['BL', 3.3], ['BR', 3.9]]) { B['up' + n].rotation.x = Math.sin(f + ph) * 0.75 * run; B['lo' + n].rotation.x = Math.max(0, Math.sin(f + ph + 1.2)) * 0.95 * run * (n[0] === 'F' ? 1 : -0.7); } B.body.position.y = 1.0 + Math.abs(Math.sin(f)) * 0.12 * run; B.neck.rotation.x = Math.sin(f + 1) * 0.12 * run + 0.05 * Math.sin(o.t * 2); B.head.rotation.y = (1 - run) * 0.7 * o.side * smooth(24, 10, ahead); B.head.rotation.x = 0.06 * Math.sin(o.t * 3); break; }
        case 'snowball': { const was = o.s; o.s = o.s0 - 0.42 * ahead; o.lat = o.lat0 + 0.25 * Math.sin(o.s * 0.2); o.spin += (o.s - was) / 0.95; extra = 0.86; break; }
        case 'branch': { const f = smooth(30, 17, ahead); o.h = lerp(7.5, 0, f * f) + (f >= 1 ? 0 : 0); if (f >= 1 && !o.landed) { o.landed = true; this.ctx.onLand?.(o); } if (f < 1) o.landed = false; yaw = (o.yaw || 0) + (1 - f) * 1.4; extra = o.h; g.rotTilt = (1 - f) * 0.5; break; }
      }
      const gh = o.type === 'bridge' ? 0 : path.ground(o.s, clamp(o.lat, -9, 9), true); path.place(o.s, o.lat, gh + extra, g.position);
      if (o.type === 'reindeer') g.rotation.set(0, path.yaw(o.s) + (g.dir > 0 ? Math.PI / 2 : -Math.PI / 2), 0, 'YXZ');
      else if (o.type === 'snowball') g.rotation.set(-o.spin, path.yaw(o.s), 0, 'YXZ');
      else if (o.type === 'snowman') g.rotation.set(0, path.yaw(o.s) + 0.0, 0, 'YXZ');
      else { const flat = o.type === 'mound' || o.type === 'ice' || o.type === 'log' || o.type === 'barrier'; g.rotation.set(flat ? path.pitch(o.s) : 0, path.yaw(o.s) + yaw, o.type === 'branch' ? g.rotTilt || 0 : 0, 'YXZ'); }
      if (o.type === 'rock') g.scale.set(1.02 * o.scale, 1.08 * o.scale, 1.0 * o.scale); else if (o.type === 'snowball') g.scale.setScalar(0.95); else if (o.type !== 'bridge') g.scale.setScalar(o.type === 'reindeer' ? 0.92 : o.type === 'cluster' ? o.scale : 1);
      if (o.type === 'rock') g.position.y += 0.42;
      if (o.pop) { o.pop -= dt; g.position.y += (1 - o.pop) * 5; g.rotation.x += o.pop * 9; g.scale.multiplyScalar(Math.max(0.01, o.pop)); if (o.pop <= 0) { o.pop = 0; this.#free(o); this.active.splice(i, 1); } }
    }
  }
  /** Height of any ramp under the board, or 0. */
  rampAt(s, lat) { for (const o of this.active) if (o.type === 'mound' && Math.abs(lat - o.lat) < 1.6 && Math.abs(s - o.s) < 2.4) return { o, h: ObstacleModels.rampHeight((s - o.s + 2.4) / 4.8), t: (s - o.s + 2.4) / 4.8 }; return null; }
}

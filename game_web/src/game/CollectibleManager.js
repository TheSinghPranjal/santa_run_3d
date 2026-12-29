import * as THREE from 'three';
import { Batch } from '../rendering/Batch.js';
import { LOD, GIFTS, DIFFICULTY as D, COMBO, WORLD, PLAYER, POWER_IDS, POWERS } from '../config.js';
import { Kit } from '../rendering/GeometryKit.js';
import { clamp, lerp, smooth, damp } from '../util.js';
import { makePowerIcon } from '../entities/PowerIcons.js';

const MAXC = 260, KINDS = Object.keys(GIFTS);
function coinGeo(far) { // bevelled coin with a raised star on both faces; a plain disc in the distance
  const k = new Kit(), G = { color: '#ffc62e', color2: '#ffe680', mix: (x, y, z) => 0.5 + y, rough: 0.22, metal: 0.72, glow: 0.10 }; if (far) return k.add(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 9), { ...G, glow: 0.16 }, { r: [Math.PI / 2, 0, 0] }).build(); k.add(new THREE.CylinderGeometry(0.33, 0.33, 0.075, 20), G, { r: [Math.PI / 2, 0, 0] }); for (const s of [1, -1]) k.ring(0.295, 0.036, { ...G, color: '#f2a516' }, { p: [0, 0, s * 0.035] }, 20, 5);
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const R = i % 2 ? 0.092 : 0.205, a = i * Math.PI / 5; sh[i ? 'lineTo' : 'moveTo'](Math.sin(a) * R, Math.cos(a) * R); } const st = new THREE.ExtrudeGeometry(sh, { depth: 0.125, bevelEnabled: false }); st.translate(0, 0, -0.0625); k.add(st, { ...G, color: '#fff0a6', glow: 0.22 }); return k.build();
}
function giftGeo(c, rib, glow) { const k = new Kit(), m = { color: c, rough: 0.34, glow: glow ? 0.16 : 0.02 }, q = { color: rib, rough: 0.28, glow: glow ? 0.34 : 0.03 }; k.box(0.66, 0.5, 0.66, m, { p: [0, 0, 0] }, 0.05); k.box(0.72, 0.15, 0.72, m, { p: [0, 0.27, 0] }, 0.04); k.box(0.735, 0.67, 0.13, q, { p: [0, 0.04, 0] }, 0.02); k.box(0.13, 0.67, 0.735, q, { p: [0, 0.04, 0] }, 0.02); for (const s of [1, -1]) { k.add(new THREE.TorusGeometry(0.13, 0.036, 8, 18), q, { p: [s * 0.13, 0.44, 0], r: [0.25, 0, s * 0.75], s: [1.1, 0.8, 1] }); k.add(new THREE.TorusGeometry(0.1, 0.03, 8, 18), q, { p: [0, 0.43, s * 0.1], r: [0, Math.PI / 2, 0], s: [1, 0.8, 1] }); } k.ball(0.062, q, { p: [0, 0.4, 0] }, 10); return k.build(); }

/** Coins, gifts and floating power-ups. Fixed pools, instanced, zero garbage. */
export class CollectibleManager {
  constructor(ctx) {
    this.ctx = ctx; this.group = new THREE.Group(); const { propMat, U } = ctx;
    this.near = new Batch(coinGeo(), propMat, MAXC); this.farther = new Batch(coinGeo(true), propMat, MAXC); this.group.add(this.near.mesh, this.farther.mesh);
    this.coins = Array.from({ length: MAXC }, () => ({ on: false })); this.cursor = 0;
    this.gifts = {}; for (const k of KINDS) { this.gifts[k] = []; const g = giftGeo(GIFTS[k].color, GIFTS[k].ribbon, k === 'glowing'); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(g, propMat); m.castShadow = true; m.visible = false; this.group.add(m); this.gifts[k].push({ m, on: false, kind: k }); } }
    this.bubbleMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color() } }, vertexShader: 'varying vec3 vN,vV; void main(){ vec4 m=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-m.xyz); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 vN,vV; uniform vec3 uC; uniform float uTime; void main(){ float f=pow(1.0-abs(dot(vN,vV)),2.2); vec3 ir=0.5+0.5*cos(6.283*(vec3(0.0,0.33,0.67)+f*0.9+vN.y*0.35+uTime*0.15)); float s=pow(max(dot(reflect(-vV,vN),normalize(vec3(0.4,0.8,0.5))),0.0),40.0); gl_FragColor=vec4(uC*(0.55+f*2.1)+ir*f*0.5+s*2.0,0.16+f*0.78+s); }' });
    const bub = new THREE.SphereGeometry(0.78, 28, 20); this.powers = {}; for (const id of POWER_IDS) { this.powers[id] = []; for (let i = 0; i < 2; i++) { const g = new THREE.Group(), ic = new THREE.Mesh(this.icons?.[id] || ((this.icons ||= {})[id] = makePowerIcon(id)), propMat), bm = this.bubbleMat.clone(); bm.uniforms.uTime = U.uTime; bm.uniforms.uC.value.set(POWERS[id].color); const b = new THREE.Mesh(bub, bm); b.renderOrder = 6; ic.scale.setScalar(0.92); ic.castShadow = true; g.add(ic, b); g.visible = false; this.group.add(g); this.powers[id].push({ m: g, ic, on: false, id }); } }
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3();
  }
  reset() { for (const b of [this.near, this.farther]) { b.begin(); b.end(); } this.coins.forEach(c => { c.on = false; }); for (const l of [...Object.values(this.gifts), ...Object.values(this.powers)]) l.forEach(g => { g.on = false; g.m.visible = false; }); this.nextGift = 45; this.nextPower = 130; this.lastPower = null; this.combo = 1; this.chain = 0; this.chainT = 0; }
  coin(s, lat, h = 0.62) { const c = this.coins[this.cursor]; this.cursor = (this.cursor + 1) % MAXC; Object.assign(c, { on: true, s, lat, h, pull: 0 }); }
  gift(kind, s, lat, h = 0.7) { const g = this.gifts[kind].find(q => !q.on); if (g) Object.assign(g, { on: true, s, lat, h, pull: 0 }), g.m.visible = true; }
  power(id, s, lat, h = 1.05) { const g = this.powers[id].find(q => !q.on); if (g) Object.assign(g, { on: true, s, lat, h, pull: 0 }), g.m.visible = true; }

  /** Lay coins along the safe route between two obstacle rows. */
  plan(s0, l0, s1, l1, pattern, r, path) {
    const span = s1 - s0; if (span < 6) return; const mid = t => l0 + (l1 - l0) * (0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1))), hit = s => { const i = Math.floor(s / WORLD.chunkLength), c = path.info(i); return false && c; };
    const row = (a, b, f, step = 1.65) => { for (let s = a; s <= b; s += step) if (!hit(s)) { const [lat, h] = f((s - a) / Math.max(1e-3, b - a), s); this.coin(s, clamp(lat, -path.half(s) + 0.7, path.half(s) - 0.7), h ?? 0.62); } };
    const n = Math.min(span * 0.62, 17), a = s0 + Math.max(3.4, (span - n) * 0.55), b = Math.min(s1 - 1.6, a + n), at = s => mid((s - s0) / span);
    if (r() < 0.74) switch (pattern) {
      case 'jump': row(s1 - 4.4, s1 + 4.4, t => [l1, 0.62 + 1.75 * Math.sin(Math.PI * t)], 1.25); break;
      case 'ramp': row(s1 + 2.6, s1 + 15, t => [l1, 1.7 + 2.0 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06))], 1.45); if (r() < 0.55) this.gift(r() < 0.75 ? 'blue' : 'golden', s1 + 8.6, l1, 4.35); break;
      case 'curve': row(a, b, (t, s) => [at(s) + Math.sin(t * Math.PI) * (r.side ||= 1) * 1.1]); r.side *= -1; break;
      case 'zigzag': row(s0 + 2, s1 - 0.5, (t, s) => [at(s)], 1.8); break;
      case 'risk': row(s1 - 3, s1 + 3, () => [clamp(l1 + (l1 > 0 ? -0.72 : 0.72), -4, 4)], 1.3); row(a, b - 4, (t, s) => [at(s)]); break;
      default: row(a, b, (t, s) => [at(s)]); if (r() < 0.22) row(a, b, (t, s) => [at(s) + 0.85]);
    }
    if (s1 > this.nextGift) { let q = r() * 100, kind = 'red'; for (const k of KINDS) if ((q -= GIFTS[k].weight) <= 0) { kind = k; break; } const s = lerp(s0, s1, 0.42); this.gift(kind, s, clamp(mid(0.42) + (r() < 0.5 ? -1 : 1) * r.range(0.6, 2.0), -3.6, 3.6)); this.nextGift = s1 + r.range(...D.giftEvery); }
    if (s1 > this.nextPower) { let id; do id = r.pick(POWER_IDS); while (id === this.lastPower); this.lastPower = id; this.power(id, lerp(s0, s1, 0.6), mid(0.6)); this.nextPower = s1 + r.range(...D.powerEvery); }
  }

  update(dt, t, pl, magnet, cb) {
    const { path } = this, { M, Q, E, V, S } = this; this.chainT -= dt; if (this.chainT <= 0 && this.chain) { this.chain = 0; if (this.combo > 1) { this.combo = 1; cb.combo(1); } }
    const reach = magnet || 0, step = (c, rad) => { // returns true when collected
      const ds = c.s - pl.s, dl = c.lat - pl.lat, dh = c.h - (pl.h + 0.75);
      if (reach && !c.pull && ds < reach && ds > -3 && Math.hypot(ds, dl) < reach) c.pull = 0.01;
      if (c.pull) { c.pull = Math.min(1, c.pull + dt * 2.4); const k = 1 - Math.exp(-dt * (6 + 26 * c.pull)); c.s += (pl.s + 0.3 - c.s) * k; c.lat += (pl.lat - c.lat) * k; c.h += (pl.h + 0.8 - c.h) * k; }
      const sweep = c.s <= pl.s + rad && c.s >= pl.prevS - rad; return sweep && Math.abs(c.lat - pl.lat) < rad + 0.18 && Math.abs(dh) < rad + 0.75;
    };
    const view = this.ctx.view, lod = (LOD.coin * this.ctx.quality.detail) ** 2; this.near.begin(); this.farther.begin();
    for (let i = 0; i < MAXC; i++) {
      const c = this.coins[i]; if (!c.on) continue; if (c.s < pl.s - 9) { c.on = false; continue; } if (c.s > pl.s + 190) continue;
      if (step(c, 0.62)) { c.on = false; this.chain++; this.chainT = COMBO.window; const m = Math.min(COMBO.max, 1 + Math.floor(this.chain / COMBO.step)); if (m > this.combo) { this.combo = m; cb.combo(m); } path.place(c.s, c.lat, path.ground(c.s, c.lat, true) + c.h, V); cb.coin(V, this.chain); continue; }
      path.place(c.s, c.lat, path.ground(c.s, c.lat, true) + c.h + 0.08 * Math.sin(t * 3 + c.s * 0.7), V); if (!view.inView(V.x, V.y, V.z, 1.5) || view.occluded(V.x, V.y, V.z, 0.5)) continue; const close = V.distanceToSquared(view.eye) < lod; E.set(0, t * 3.4 + c.s * 0.45, 0); Q.setFromEuler(E); const z = smooth(190, 165, c.s - pl.s); M.compose(V, Q, S.setScalar(Math.max(z, 0.01))); (close ? this.near : this.farther).push(M.elements, 0, close);
    }
    this.near.end(); this.farther.end();
    for (const l of Object.values(this.gifts)) for (const g of l) if (g.on) { if (g.s < pl.s - 9) { g.on = false; g.m.visible = false; continue; } const took = step(g, 0.72); path.place(g.s, g.lat, path.ground(g.s, g.lat, true) + g.h + 0.14 * Math.sin(t * 2.2 + g.s), g.m.position); if (took) { g.on = false; g.m.visible = false; cb.gift(g.kind, g.m.position); continue; } g.m.rotation.set(0.1 * Math.sin(t * 1.7), t * 1.5 + g.s, 0.1 * Math.cos(t * 1.9)); const p = 1.12 + 0.06 * Math.sin(t * 5); g.m.scale.setScalar(p); if (g.kind === 'glowing' && Math.random() < 0.35) cb.sparkle(g.m.position); }
    for (const l of Object.values(this.powers)) for (const g of l) if (g.on) { if (g.s < pl.s - 9) { g.on = false; g.m.visible = false; continue; } const took = step(g, 0.95); path.place(g.s, g.lat, path.ground(g.s, g.lat, true) + g.h + 0.15 * Math.sin(t * 2), g.m.position); if (took) { g.on = false; g.m.visible = false; cb.power(g.id, g.m.position); continue; } g.ic.rotation.y = t * 1.6; g.m.scale.setScalar(1 + 0.05 * Math.sin(t * 4)); }
  }
}
export { damp, PLAYER };

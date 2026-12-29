import * as THREE from 'three';
import { rng, lerp, noise3 } from '../util.js';
import { ATLAS } from '../rendering/textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), GOLD = 2.39996;

/** Collects tubes (bark) and alpha-masked cards (leaves) into one geometry. */
class PlantBuilder {
  constructor(seed, lod = 0) { this.lod = lod; this.r = rng(seed); this.P = []; this.N = []; this.U = []; this.C = []; this.W = []; this.L = []; this.I = []; }
  v(p, n, u, v, c, w, leaf) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.U.push(u, v); this.C.push(...c); this.W.push(...w); this.L.push(leaf); return this.L.length - 1; }
  /** Tapered tube with displaced bark. `pts` = [{p, r, bend}] */
  tube(pts, seg, tint = [1, 1, 1], rings = 0, phase = 0) {
    if (this.lod) { pts = pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1); seg = Math.max(3, Math.ceil(seg / 2)); if (rings) { rings = 0; tint = tint.map(c => c * 0.86); } }
    const [u0, v0, u1, v1] = ATLAS.bark, base = this.L.length, t = V(), a = V(), b = V(), n = V(), p = V(); let len = 0;
    pts.forEach((q, i) => {
      t.copy(pts[Math.min(i + 1, pts.length - 1)].p).sub(pts[Math.max(i - 1, 0)].p).normalize(); a.set(1, 0, 0); if (Math.abs(t.x) > 0.8) a.set(0, 0, 1); b.crossVectors(t, a).normalize(); a.crossVectors(b, t);
      if (i) len += q.p.distanceTo(pts[i - 1].p);
      const ring = rings ? 1 + rings * ((i % 2) ? 1 : -0.4) : 1;
      for (let k = 0; k <= seg; k++) {
        const an = (k % seg) / seg * Math.PI * 2; n.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
        const d = q.r * ring * (1 + 0.16 * noise3(n.x * 2 + phase, len * 2.2, n.z * 2)); p.copy(q.p).addScaledVector(n, d);
        const ao = (q.ao ?? 1) * (rings && !(i % 2) ? 0.72 : 1);
        this.v(p, n, lerp(u0, u1, k / seg), lerp(v0, v1, (len * 0.32) % 1), tint.map(c => c * ao), [q.bend, 0, phase], 0);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const q = base + i * (seg + 1) + k, w = q + seg + 1; this.I.push(q, q + 1, w, q + 1, w + 1, w); }
  }
  /** Leaf card: rows along `dir`, bent downward by `droop`; `fold` gives palm fronds a V section. */
  card(cell, org, dir, side, len, wid, { rows = 1, droop = 0, fold = 0, tint = [1, 1, 1], bend = 0.5, flutter = 0.1, centre = null, ao = 1, nUp = 0.55, leaf = 1 } = {}) {
    const [u0, v0, u1, v1] = ATLAS[cell], base = this.L.length, cols = fold ? 3 : 2, d = dir.clone().normalize(), s = side.clone().normalize(), up = V().crossVectors(s, d).normalize(), p = org.clone(), ph = this.r(), n = V(), q = V();
    if (this.lod && rows > 1) { const few = Math.ceil(rows / 3); d.y -= droop * (0.5 / few - 0.5 / rows); d.normalize(); rows = few; }      // fewer bends, same overall arc
    if (up.y < 0) up.negate();
    for (let i = 0; i <= rows; i++) {
      const t = i / rows; if (i) { p.addScaledVector(d, len / rows); d.y -= droop / rows; d.normalize(); up.crossVectors(s, d).normalize(); if (up.y < 0) up.negate(); }
      for (let k = 0; k < cols; k++) {
        const x = k / (cols - 1) * 2 - 1; q.copy(p).addScaledVector(s, x * wid * 0.5).addScaledVector(up, -Math.abs(x) * fold * wid * 0.5);
        if (centre) n.copy(q).sub(centre).normalize().lerp(up, 0.3).normalize(); else n.copy(up).addScaledVector(s, x * fold).normalize(); n.lerp(V(0, 1, 0), nUp * 0.5).normalize();
        const g = (0.74 + 0.26 * t) * ao; this.v(q, n, lerp(u0, u1, k / (cols - 1)), lerp(v0, v1, t), tint.map(c => c * g), [bend * (0.7 + 0.5 * t), flutter * (0.3 + t), ph], leaf);
      }
    }
    for (let i = 0; i < rows; i++) for (let k = 0; k < cols - 1; k++) { const a = base + i * cols + k, b = a + cols; this.I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('uv', f(this.U, 2)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('aWind', f(this.W, 3)); g.setAttribute('aLeaf', f(this.L, 1)); g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

/** Coconut palm: ringed, curved trunk and a crown of folded, drooping fronds. */
export function palm(seed, tall = 1, lod = 0) {
  const b = new PlantBuilder(seed, lod), r = b.r, H = (6.2 + r() * 2.6) * tall, lean = 0.9 + r() * 1.5, n = 17, pts = [], ph = r();
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push({ p: V(lean * t * t, H * t, lean * 0.3 * Math.sin(t * 2.4)), r: lerp(0.23, 0.115, Math.pow(t, 0.7)) + 0.13 * Math.pow(1 - t, 9), bend: t * t * 0.55, ao: 0.6 + 0.4 * Math.min(1, t * 4) }); }
  b.tube(pts, 9, [1.1, 1.02, 0.92], 0.10, ph);
  const top = pts[n].p, c = top.clone(); c.y -= 0.6;
  for (let i = 0; i < 17; i++) {
    const a = i * GOLD, lift = lerp(1.0, -0.35, i / 17) + r.range(-0.1, 0.1), d = V(Math.cos(a), lift, Math.sin(a)), s = V(-Math.sin(a), 0, Math.cos(a)), y = r.range(0.85, 1.12) * (i > 12 ? 0.8 : 1);
    b.card('frond', top, d, s, r.range(2.9, 3.7), 1.5, { rows: 6, droop: 1.75 + r() * 0.5, fold: 0.5, tint: [y * (i > 13 ? 1.25 : 1), y, y * 0.85], bend: 0.62, flutter: 0.16, ao: i > 10 ? 0.75 : 1 });
  }
  // coconuts
  if (!lod) for (let i = 0; i < 5; i++) { const a = i * 1.26 + ph, p = top.clone().add(V(Math.cos(a) * 0.2, -0.16, Math.sin(a) * 0.2)); b.tube([{ p: p.clone().add(V(0, 0.14, 0)), r: 0.02, bend: 0.55 }, { p: p.clone().add(V(0, 0.06, 0)), r: 0.125, bend: 0.55 }, { p: p.clone().add(V(0, -0.06, 0)), r: 0.125, bend: 0.55 }, { p: p.clone().add(V(0, -0.15, 0)), r: 0.02, bend: 0.55 }], 7, [0.75, 0.62, 0.42]); }
  return b.build();
}

/**
 * Recursive branching tree: every limb is a smaller, rotated copy of its parent.
 * depth 4 with golden-angle twist gives a natural umbrella canopy.
 */
export function fractalTree(seed, { height = 5, spread = 0.62, depth = 4, tint = [1, 1, 1], leaf = 1.9, flowers = null, lod = 0 } = {}) {
  const b = new PlantBuilder(seed, lod), r = b.r, tips = [], trunk = height * 0.36;
  const grow = (p, d, len, rad, lv, bend) => {
    const n = lv === depth ? 5 : lv > 2 ? 3 : 2, pts = [], q = p.clone(), dir = d.clone(); pts.push({ p: q.clone(), r: rad * (lv === depth ? 1.5 : 1.06), bend, ao: lv === depth ? 0.55 : 0.8 });
    for (let i = 1; i <= n; i++) { dir.add(V(r.range(-0.16, 0.16), 0.05 * lv, r.range(-0.16, 0.16))).normalize(); q.addScaledVector(dir, len / n); pts.push({ p: q.clone(), r: rad * lerp(1, 0.68, i / n), bend: bend + 0.05 * i, ao: 0.85 }); }
    if (rad > 0.02) { const ph = r(); if (lv > (lod ? 1 : 0)) b.tube(pts, lv > 2 ? 7 : lv > 1 ? 4 : 3, [1, 0.96, 0.9], 0, ph); }      // the finest twigs are hidden by leaves
    if (lv <= 1) { tips.push([q.clone(), dir.clone(), bend + 0.15]); if (lv <= 0) return; }
    const kids = lv === depth ? 4 : lv > 2 ? 3 : 2, tw = r() * 6.28, up = V(0, 1, 0), sx = V().crossVectors(dir, Math.abs(dir.y) > 0.95 ? V(1, 0, 0) : up).normalize(), sy = V().crossVectors(dir, sx);
    for (let k = 0; k < kids; k++) { const a = tw + k * GOLD, w = spread * r.range(0.8, 1.2), nd = dir.clone().addScaledVector(sx, Math.cos(a) * w).addScaledVector(sy, Math.sin(a) * w).add(V(0, 0.12, 0)).normalize(); grow(q, nd, len * r.range(0.66, 0.8), rad * 0.62, lv - 1, bend + 0.12); }
  };
  grow(V(0, -0.2, 0), V(r.range(-0.14, 0.14), 1, r.range(-0.14, 0.14)).normalize(), trunk, 0.2 * height / 5, depth, 0);
  const c = V(); tips.forEach(t => c.add(t[0])); c.multiplyScalar(1 / tips.length); c.y -= 0.8;
  for (const [p, d, w] of tips) for (let k = 0; k < 2; k++) {
    const a = r() * 6.28, q = d.clone().multiplyScalar(0.6).add(V(Math.cos(a) * 0.8, r.range(0.05, 0.6), Math.sin(a) * 0.8)), s = V(-Math.sin(a), r.range(-0.3, 0.3), Math.cos(a)), L = leaf * r.range(0.8, 1.15), y = r.range(0.82, 1.18), out = Math.min(1, 0.62 + p.distanceTo(c) * 0.13);
    b.card('cluster', p.clone().addScaledVector(q.normalize(), -L * 0.28), q, s, L, L * 1.02, { rows: 1, tint: flowers && r() < 0.42 ? flowers.map(v => v * y) : tint.map(v => v * y), bend: w, flutter: 0.10, centre: c, ao: out });
  }
  return b.build();
}

/** Fractal conifer: whorls of boughs that repeat the shape of the whole tree. */
export function pine(seed, height = 7, lod = 0) {
  const b = new PlantBuilder(seed, lod), r = b.r, n = 8, pts = [], lean = r.range(-0.2, 0.2);
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push({ p: V(lean * t, height * t - 0.2, 0), r: lerp(0.21, 0.02, t), bend: t * t * 0.3, ao: 0.6 }); }
  b.tube(pts, 7, [0.9, 0.82, 0.76], 0, r());
  const layers = Math.round(height * 1.55);
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1), y = lerp(height * 0.13, height * 0.955, Math.pow(t, 0.92)), R = lerp(height * 0.345, 0.34, Math.pow(t, 0.85)), k = Math.round(lerp(8, 4, t));
    for (let i = 0; i < k; i++) { const a = (i / k) * 6.283 + l * GOLD, d = V(Math.cos(a), lerp(-0.10, 0.5, t), Math.sin(a)), s = V(-Math.sin(a), 0, Math.cos(a)), L = R * r.range(0.88, 1.12), g = r.range(0.8, 1.12); b.card('pine', V(lean * y / height, y, 0), d, s, L, L * 0.9 + 0.25, { rows: 2, droop: 0.42, fold: 0.34, tint: [g, g, g], bend: 0.14 + t * 0.3, flutter: 0.035, ao: 0.72 + 0.28 * t, nUp: 0.8 }); }
  }
  b.card('pine', V(lean, height * 0.9, 0), V(0, 1, 0), V(1, 0, 0), height * 0.13, height * 0.09, { bend: 0.45, flutter: 0.04 });
  return b.build();
}

/** Ferns, banana-like plants, grass tufts and flowers. */
export function tuft(seed, kind = 'grass', lod = 0) {
  const b = new PlantBuilder(seed, lod), r = b.r;
  if (kind === 'grass') for (let i = 0; i < 3; i++) { const a = i * 1.047 + r() * 0.4; b.card('grass', V(0, -0.05, 0), V(Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12), V(-Math.sin(a), 0, Math.cos(a)), 0.62, 0.8, { rows: 2, bend: 0.3, flutter: 0.05, nUp: 1.4 }); }
  else if (kind === 'fern') for (let i = 0; i < 6; i++) { const a = i * GOLD; b.card('fern', V(0, 0, 0), V(Math.cos(a), 0.85, Math.sin(a)), V(-Math.sin(a), 0, Math.cos(a)), 1.15, 1.05, { rows: 3, droop: 1.3, bend: 0.22, flutter: 0.06, nUp: 1.1, ao: 0.9 }); }
  else for (let i = 0; i < 9; i++) { const a = i * GOLD, s = r.range(0.85, 1.1); b.card('frond', V(0, 0.1, 0), V(Math.cos(a) * 0.75, 1.1, Math.sin(a) * 0.75), V(-Math.sin(a), 0, Math.cos(a)), 1.9 * s, 0.95, { rows: 4, droop: 1.35, fold: 0.35, tint: [0.95, 1.15, 0.8], bend: 0.35, flutter: 0.1, nUp: 0.9 }); }
  return b.build();
}

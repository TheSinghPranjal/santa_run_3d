import * as THREE from 'three';
import { Kit } from '../rendering/GeometryKit.js';
import { rng, lerp } from '../util.js';

const WOOD = { color: '#8a5c34', color2: '#a9743f', rough: 0.82, wood: 1 }, DARKWOOD = { color: '#5d3d24', rough: 0.85, wood: 1 }, BAMBOO = { color: '#c9a558', color2: '#a98338', rough: 0.55, wood: 0.35 };
const SNOWCAP = { color: '#f6faff', rough: 0.85 }, ROPE = { color: '#c8a873', rough: 0.95 }, IRON = { color: '#2b2d33', rough: 0.45, metal: 0.7 };
const BULBS = ['#ff4a3d', '#ffc53a', '#4dd06a', '#4aa8ff', '#ff7ac2'];
const tubeAlong = (pts, r, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 5);
const sag = (a, b, d, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - d * 4 * t * (1 - t), lerp(a[2], b[2], t)]; });
function paperLantern(k, x, y, z, s, col, glow = 1) {
  k.add(new THREE.SphereGeometry(0.21, 14, 10), { color: col, glow, rough: 0.9, color2: '#ffd98a', mix: (a, b) => 1 - Math.abs(b - y) * 4 / s }, { p: [x, y, z], s: [s, s * 1.08, s] });
  for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5 * 2 - 1; k.ring(0.213 * Math.sqrt(1 - t * t * 0.95), 0.006, { color: '#8a3d16', rough: 0.9 }, { p: [x, y + t * 0.215 * s, z], r: [Math.PI / 2, 0, 0], s }, 12, 3); }
  for (const q of [1, -1]) k.cyl(0.075, 0.075, 0.045, { color: '#4a2a16' }, { p: [x, y + q * 0.235 * s, z], s }, 10);
  k.cyl(0.012, 0.03, 0.16, { color: '#c8161d', rough: 0.9 }, { p: [x, y - 0.34 * s, z], s }, 6);
}
const garland = (k, a, b, d, bulbs = true, col = '#2c6b38') => {
  const p = sag(a, b, d, 13); k.add(tubeAlong(p, 0.03, 26), { color: col, rough: 0.95 });
  if (bulbs) p.forEach((q, i) => i % 1 === 0 && i > 0 && i < p.length - 1 && k.ball(0.055, { color: BULBS[i % 5], glow: 1.15, rough: 0.4 }, { p: [q[0], q[1] - 0.07, q[2]] }, 8));
};

/** @param lod 0 full models, 1 and 2 simpler ones for the distance */
export function makeProps(biome, lod = 0) {
  const T = biome === 'tropical', out = {}, r = rng(99);
  { // lantern post
    const k = new Kit(lod);
    if (T) { k.cyl(0.045, 0.06, 2.7, BAMBOO, { p: [0, 1.25, 0], r: [0, 0, 0.03] }); for (let i = 0; i < 6; i++) k.ring(0.056, 0.011, { color: '#8a6a2c' }, { p: [0.03 - i * 0.013, 0.25 + i * 0.44, 0], r: [Math.PI / 2, 0, 0] }, 12, 5); k.cyl(0.028, 0.034, 0.95, BAMBOO, { p: [0.34, 2.48, 0], r: [0, 0, 1.28] }); k.cyl(0.006, 0.006, 0.26, ROPE, { p: [0.70, 2.46, 0] }, 5); paperLantern(k, 0.70, 2.1, 0, 1.05, '#ff7a2c', 1.25); }
    else { k.cyl(0.035, 0.055, 2.5, IRON, { p: [0, 1.2, 0] }); k.cyl(0.12, 0.15, 0.2, IRON, { p: [0, 0.08, 0] }); k.add(tubeAlong([[0, 2.35, 0], [0.12, 2.62, 0], [0.42, 2.68, 0], [0.62, 2.5, 0]], 0.022), IRON); k.box(0.26, 0.34, 0.26, { color: '#ffb24a', glow: 1.7, rough: 0.5 }, { p: [0.62, 2.2, 0] }, 0.03); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.03, 0.4, 0.03, IRON, { p: [0.62 + x * 0.14, 2.2, z * 0.14] }, 0.005); k.cyl(0.03, 0.24, 0.14, IRON, { p: [0.62, 2.45, 0], r: [0, Math.PI / 4, 0] }, 4); k.ball(0.2, SNOWCAP, { p: [0.62, 2.5, 0], s: [1, 0.36, 1] }, 12); k.box(0.34, 0.04, 0.34, IRON, { p: [0.62, 2.0, 0] }, 0.01); k.ring(0.17, 0.05, { color: '#2c6b38', rough: 0.95 }, { p: [0, 1.75, 0.06] }, 18, 7); k.ball(0.05, { color: '#d8232f' }, { p: [0, 1.6, 0.11] }, 8); }
    out.lantern = k.build();
  }
  { // festive arch across the track
    const k = new Kit(lod), W = 6.1, H = 4.9;
    for (const q of [1, -1]) {
      if (T) for (const [dx, dz] of [[0, 0], [0.13, 0.06], [0.05, -0.12]]) k.cyl(0.085, 0.11, H + 0.6, BAMBOO, { p: [q * (W + dx), H / 2 - 0.2, dz], r: [0, 0, -q * 0.02] }); else { k.cyl(0.2, 0.25, H + 0.4, DARKWOOD, { p: [q * W, H / 2 - 0.2, 0] }, 12); k.ball(0.3, SNOWCAP, { p: [q * W, H + 0.02, 0], s: [1, 0.45, 1] }, 12); }
      // candy-cane stripes wound round the posts
      for (let i = 0; i < 26; i++) { const a = i * 0.62; k.ball(0.062, { color: i % 2 ? '#fff4e6' : '#d8232f', rough: 0.35 }, { p: [q * (W + (T ? 0.06 : 0)) + Math.cos(a) * (T ? 0.23 : 0.25), 0.2 + i * 0.175, Math.sin(a) * (T ? 0.23 : 0.25)] }, 7); }
      if (T) paperLantern(k, q * (W - 0.75), H - 0.95, 0, 1.45, '#ff5a2a', 1.15);
    }
    k.cyl(0.13, 0.13, W * 2 + 1.5, T ? BAMBOO : DARKWOOD, { p: [0, H, 0], r: [0, 0, Math.PI / 2] }, 12); if (!T) k.cyl(0.1, 0.1, W * 2 + 1.3, SNOWCAP, { p: [0, H + 0.1, 0], r: [0, 0, Math.PI / 2], s: [1, 1, 1.1] }, 10);
    garland(k, [-W, H - 0.05, 0.18], [0, H - 0.05, 0.18], 0.75); garland(k, [0, H - 0.05, 0.18], [W, H - 0.05, 0.18], 0.75);
    // big bow and star in the middle
    for (const q of [1, -1]) { k.add(new THREE.TorusGeometry(0.3, 0.1, 10, 20), { color: '#d8232f', rough: 0.45 }, { p: [q * 0.33, H + 0.06, 0.26], s: [1, 0.62, 0.7], r: [0, 0, q * 0.35] }); k.box(0.14, 0.75, 0.05, { color: '#c01c26', rough: 0.45 }, { p: [q * 0.2, H - 0.45, 0.25], r: [0, 0, q * 0.3] }, 0.02); } k.ball(0.14, { color: '#f2b632', rough: 0.25, metal: 0.8 }, { p: [0, H + 0.05, 0.33] }, 12);
    out.arch = k.build();
  }
  { // beach hut on stilts / log cabin
    const k = new Kit(lod);
    if (T) {
      for (const x of [-1.7, 0, 1.7]) for (const z of [-1.4, 1.4]) k.cyl(0.09, 0.11, 2.6, BAMBOO, { p: [x, 0.1, z] }, 8);
      k.box(4.3, 0.14, 3.7, WOOD, { p: [0, 1.4, 0] }); for (let i = 0; i < 15; i++) k.cyl(0.115, 0.115, 2.15, { ...BAMBOO, ao: [1.4, 2.3, 0.55] }, { p: [-1.68 + i * 0.24, 2.5, -1.35] }, 7); for (const q of [1, -1]) for (let i = 0; i < 11; i++) k.cyl(0.115, 0.115, 2.15, { ...BAMBOO, ao: [1.4, 2.3, 0.55] }, { p: [q * 1.72, 2.5, -1.2 + i * 0.24] }, 7);
      for (const x of [-1.25, 1.25]) k.box(1.0, 2.1, 0.1, WOOD, { p: [x, 2.5, 1.25] }); k.box(0.86, 1.8, 0.06, { color: '#ffb85a', glow: 0.8 }, { p: [0, 2.35, 1.22] }); for (const x of [-1.25, 1.25]) { k.box(0.62, 0.62, 0.04, { color: '#ffc46a', glow: 1.3 }, { p: [x, 2.7, 1.31] }, 0.01); k.box(0.7, 0.05, 0.08, DARKWOOD, { p: [x, 2.7, 1.33] }, 0.01); k.box(0.05, 0.7, 0.08, DARKWOOD, { p: [x, 2.7, 1.33] }, 0.01); }
      for (const q of [1, -1]) k.box(0.05, 0.62, 0.05, DARKWOOD, { p: [q * 1.7, 2.7, 0] });
      for (let l = 0; l < 6; l++) { const t = l / 6, R = 3.35 * (1 - t) + 0.25; k.add(new THREE.ConeGeometry(R, 0.95, 26, 1, true), { color: '#c79a4c', color2: '#8d6530', mix: (x, y, z) => 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 40 + l), rough: 0.95, ao: [3.3, 4.2, 0.6] }, { p: [0, 3.62 + t * 2.0, 0], s: [1.03, 1, 0.92], r: [0, l * 0.31, 0] }); }
      k.ball(0.18, { color: '#8d6530' }, { p: [0, 5.75, 0] }, 8); garland(k, [-2.4, 3.42, 1.75], [2.4, 3.42, 1.75], 0.32); paperLantern(k, -2.0, 2.75, 1.75, 0.9, '#ff7a2c', 1.2); paperLantern(k, 2.0, 2.75, 1.75, 0.9, '#ffb03a', 1.2); k.ring(0.3, 0.08, { color: '#2c6b38', rough: 0.95 }, { p: [0, 2.95, 1.32] }, 20, 8); k.ball(0.06, { color: '#d8232f' }, { p: [0, 2.68, 1.42] }, 8);
      for (let i = 0; i < 6; i++) k.box(1.1, 0.07, 0.26, WOOD, { p: [0, 1.3 - i * 0.24, 1.98 + i * 0.26] });
    } else {
      for (let i = 0; i < 10; i++) { const y = 0.2 + i * 0.255; k.cyl(0.14, 0.14, 4.5, { ...DARKWOOD, color: i % 2 ? '#7a5230' : '#6a4526' }, { p: [0, y, -1.6], r: [0, 0, Math.PI / 2] }, 9); for (const q of [1, -1]) k.cyl(0.14, 0.14, 3.6, { ...DARKWOOD, color: i % 2 ? '#6a4526' : '#7a5230' }, { p: [q * 2.0, y, 0], r: [Math.PI / 2, 0, 0] }, 9); for (const q of [1, -1]) k.cyl(0.14, 0.14, 1.65, { ...DARKWOOD, color: i % 2 ? '#7a5230' : '#6a4526' }, { p: [q * 1.35, y, 1.6], r: [0, 0, Math.PI / 2] }, 9); }
      k.box(1.05, 2.1, 0.12, { color: '#a2261c', rough: 0.6, wood: 0.6 }, { p: [0, 1.05, 1.58] }); k.ring(0.24, 0.07, { color: '#2c6b38', rough: 0.95 }, { p: [0, 1.5, 1.68] }, 20, 8); for (const x of [-1.35, 1.35]) { k.box(0.8, 0.8, 0.06, { color: '#ffbe5c', glow: 1.7 }, { p: [x, 1.4, 1.74] }, 0.01); k.box(0.9, 0.07, 0.1, WOOD, { p: [x, 1.4, 1.77] }, 0.01); k.box(0.07, 0.9, 0.1, WOOD, { p: [x, 1.4, 1.77] }, 0.01); k.box(1.0, 0.1, 0.22, SNOWCAP, { p: [x, 0.95, 1.84] }, 0.04); }
      for (const q of [1, -1]) { k.box(3.05, 0.16, 4.6, DARKWOOD, { p: [q * 1.18, 3.55, 0], r: [0, 0, -q * 0.72] }); k.box(3.1, 0.3, 4.75, SNOWCAP, { p: [q * 1.24, 3.74, 0], r: [0, 0, -q * 0.72] }, 0.14); } for (let i = 0; i < 5; i++) k.box(3.6 - i * 0.72, 0.36, 0.14, WOOD, { p: [0, 2.8 + i * 0.34, 1.55] });
      k.box(0.62, 1.9, 0.62, { color: '#7d6a62', rough: 0.95 }, { p: [1.15, 4.3, -0.6] }, 0.05); k.ball(0.42, SNOWCAP, { p: [1.15, 5.28, -0.6], s: [1, 0.4, 1] }, 10); garland(k, [-2.35, 2.72, 2.15], [0, 4.75, 2.15], 0.15); garland(k, [0, 4.75, 2.15], [2.35, 2.72, 2.15], 0.15);
    }
    out.hut = k.build();
  }
  for (const broken of [0, 1, -1]) { // plank bridge; the broken ones miss one side
    const k = new Kit(lod), W = 5.7, n = 27; // along z (−z is downhill)
    for (let i = 0; i < n; i++) {
      const z = 6.5 - i * 0.5, gap = broken && Math.abs(z) < 1.75, tone = { ...WOOD, color: r() > 0.5 ? '#8f6239' : '#a87545' }, y = -0.09 + r() * 0.02;
      if (!gap) { k.box(W * 2, 0.12, 0.45, tone, { p: [r() * 0.12 - 0.06, y, z], r: [0, (r() - 0.5) * 0.02, 0] }, 0.025); if (!T) k.box(W * 2 - 0.4, 0.05, 0.4, { ...SNOWCAP, color: '#e8f1fb' }, { p: [0, y + 0.075, z] }, 0.02); }
      else { const L = W + 0.35 - r() * 0.7; k.box(L, 0.12, 0.45, tone, { p: [-broken * (W - L / 2), y, z], r: [0, 0, (r() - 0.5) * 0.03] }, 0.025); if (r() > 0.35) k.box(0.7 + r() * 0.5, 0.1, 0.32, tone, { p: [broken * (W - 0.3), y - 0.12, z], r: [0.2, 0.2 * r(), broken * -0.45] }, 0.02); }
    }
    for (const x of [-4.6, -1.6, 1.6, 4.6]) k.cyl(0.16, 0.18, 13.6, DARKWOOD, { p: [x, -0.32, 0], r: [Math.PI / 2, 0, 0] }, 9);
    for (const q of [1, -1]) { for (let i = 0; i <= 4; i++) { const z = 6.4 - i * 3.2; k.cyl(0.085, 0.1, 1.5, T ? BAMBOO : DARKWOOD, { p: [q * (W + 0.02), 0.5, z] }, 8); k.ball(0.11, T ? ROPE : SNOWCAP, { p: [q * (W + 0.02), 1.27, z] }, 8); if (i < 4) { k.add(tubeAlong(sag([q * W, 1.15, z], [q * W, 1.15, z - 3.2], 0.2, 7), 0.035, 12), ROPE); k.add(tubeAlong(sag([q * W, 0.7, z], [q * W, 0.7, z - 3.2], 0.16, 7), 0.03, 12), ROPE); } } if (T) for (const z of [3.2, -3.2]) paperLantern(k, q * (W + 0.05), 1.62, z, 0.85, q > 0 ? '#ffb03a' : '#ff6a2c', 1.2); else for (const z of [3.2, -3.2]) k.box(0.2, 0.24, 0.2, { color: '#ffb24a', glow: 1.8 }, { p: [q * (W + 0.02), 1.42, z] }, 0.03); }
    if (broken) { for (const z of [2.15, -2.15]) for (let i = 0; i < 9; i++) k.box(0.55, 0.05, 0.16, { color: i % 2 ? '#ffd23f' : '#d8232f', rough: 0.5 }, { p: [broken * (0.7 + i * 0.58), 0.02, z] }, 0.01); }   // painted warning strip
    out[broken ? (broken > 0 ? 'bridgeR' : 'bridgeL') : 'bridge'] = k.build();
  }
  { // candy canes
    const k = new Kit(lod); for (let i = 0; i < 16; i++) { const t = i / 15, a = Math.max(0, (t - 0.62) / 0.38) * Math.PI * 1.05, y = t < 0.62 ? t / 0.62 * 1.5 : 1.5 + Math.sin(a) * 0.3, x = t < 0.62 ? 0 : 0.3 - Math.cos(a) * 0.3; k.ball(0.105, { color: i % 2 ? '#fff6ee' : '#d8232f', rough: 0.25 }, { p: [x, y, 0], s: [1, 1.05, 1] }, 9); } k.add(new THREE.TorusGeometry(0.12, 0.05, 8, 14), { color: '#2c8a44', rough: 0.4 }, { p: [0, 1.0, 0.1] }); out.candy = k.build();
  }
  { // presents pile
    const k = new Kit(lod), cols = [['#d8232f', '#fff3d6'], ['#2f74d8', '#ffe07a'], ['#2c8a44', '#d8232f'], ['#f0b52c', '#c8161d']]; [[0, 0, 0, 0.8, 0.7], [0.85, 0, 0.2, 0.62, 0.55], [-0.7, 0, 0.3, 0.55, 0.8], [0.15, 0.7, 0.05, 0.5, 0.42]].forEach(([x, y, z, w, h], i) => { const [c, q] = cols[i], rot = [0, i * 0.7, 0]; k.box(w, h, w, { color: c, rough: 0.4 }, { p: [x, y + h / 2, z], r: rot }, 0.03); k.box(w * 1.02, h * 1.01, w * 0.17, { color: q, rough: 0.35 }, { p: [x, y + h / 2, z], r: rot }, 0.01); k.box(w * 0.17, h * 1.01, w * 1.02, { color: q, rough: 0.35 }, { p: [x, y + h / 2, z], r: rot }, 0.01); for (const s of [1, -1]) k.add(new THREE.TorusGeometry(w * 0.13, w * 0.035, 7, 14), { color: q, rough: 0.35 }, { p: [x + s * w * 0.12, y + h + w * 0.08, z], r: [0, 0, s * 0.6] }); }); out.gifts = k.build();
  }
  { // lights for a decorated tree: spiral of bulbs with a star on top
    const k = new Kit(lod), H = 3.55, R = 1.22; for (let i = 0; i < 46; i++) { const t = i / 46, a = t * 6.283 * 6, q = R * (1 - t) + 0.12; k.ball(0.06, { color: BULBS[i % 5], glow: 1.4, rough: 0.4 }, { p: [Math.cos(a) * q, H * (0.14 + 0.8 * t), Math.sin(a) * q] }, 6); } for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.11, 0.36, 4), { color: '#ffd23f', glow: 1.6 }, { p: [Math.sin(i * 1.2566) * 0.2, H * 1.0 + Math.cos(i * 1.2566) * 0.2, 0], r: [0, 0, -i * 1.2566] }); out.treeLights = k.build();
  }
  return out;
}

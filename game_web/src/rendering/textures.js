import * as THREE from 'three';
import { rng, clamp, lerp, smooth } from '../util.js';

// All textures are generated on the device, so the game ships no bitmaps for
// the world and always works offline.
const hashT = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634777); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
function tnoise(x, y, p, s) { // periodic value noise
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const m = q => ((q % p) + p) % p, a = hashT(m(i), m(j), s), b = hashT(m(i + 1), m(j), s), c = hashT(m(i), m(j + 1), s), d = hashT(m(i + 1), m(j + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const tfbm = (x, y, p, o, s) => { let v = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { v += a * tnoise(x, y, p, s + k); t += a; x *= 2; y *= 2; p *= 2; a *= 0.5; } return v / t; };
function worley(x, y, p, s) { // periodic cell noise -> [nearest, second]
  const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; const m = q => ((q % p) + p) % p;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const cx = m(i + di), cy = m(j + dj), dx = i + di + hashT(cx, cy, s) - x, dy = j + dj + hashT(cx, cy, s + 9) - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return [Math.sqrt(a), Math.sqrt(b)];
}
function dataTex(data, n, m = n, { srgb = false, repeat = true, aniso = 4 } = {}) {
  const t = new THREE.DataTexture(data, n, m, THREE.RGBAFormat);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

/** Height function -> packed texture: RG normal, B albedo tone, A roughness. */
function surface(n, heightTone, strength) {
  const H = new Float32Array(n * n), T = new Float32Array(n * n), R = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [h, t, r] = heightTone(x / n, y / n); const i = y * n + x; H[i] = h; T[i] = t; R[i] = r; }
  const D = new Uint8Array(n * n * 4), w = q => (q + n) % n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H[y * n + w(x + 1)] - H[y * n + w(x - 1)]) * strength, dy = (H[w(y + 1) * n + x] - H[w(y - 1) * n + x]) * strength, l = 1 / Math.hypot(dx, dy, 1), i = y * n + x;
    D[i * 4] = 127.5 * (1 - dx * l); D[i * 4 + 1] = 127.5 * (1 - dy * l); D[i * 4 + 2] = clamp(T[i], 0, 1) * 255; D[i * 4 + 3] = clamp(R[i], 0, 1) * 255;
  }
  return dataTex(D, n);
}

export function makeSurfaces(size = 512) {
  const n = size;
  const sand = surface(n, (u, v) => {
    const wob = tfbm(u * 4, v * 4, 4, 3, 3), rip = 0.5 + 0.5 * Math.sin((v * 18 + wob * 3.4) * Math.PI * 2), g = tnoise(u * 128, v * 128, 128, 7), f = tfbm(u * 8, v * 8, 8, 4, 12);
    const [a, b] = worley(u * 14, v * 14, 14, 5), peb = smooth(0.2, 0.08, a) * (tnoise(u * 14, v * 14, 14, 21) > 0.62 ? 1 : 0);
    return [rip * 0.16 + f * 0.6 + g * 0.05 + peb * 0.35, 0.22 + f * 0.62 + rip * 0.12 + (g - 0.5) * 0.16 - peb * 0.25, 0.94 - peb * 0.35];
  }, n / 90);
  const snow = surface(n, (u, v) => {
    const f = tfbm(u * 3, v * 3, 3, 5, 31), g = tnoise(u * 160, v * 160, 160, 4), dr = 0.5 + 0.5 * Math.sin((u * 5 + v * 3 + f * 2.2) * Math.PI * 2);
    return [f * 0.9 + dr * 0.10 + g * 0.045, 0.35 + f * 0.6 + (g - 0.5) * 0.1, 0.72 - (g > 0.93 ? 0.5 : 0)];
  }, n / 120);
  const cover = surface(n, (u, v) => {
    const f = tfbm(u * 5, v * 5, 5, 4, 51), bl = Math.pow(tnoise(u * 90, v * 34, 2 * 17, 8), 1.4), c = tfbm(u * 22, v * 22, 22, 3, 61);
    return [f * 0.6 + bl * 0.4 + c * 0.35, f * 0.55 + bl * 0.35 + c * 0.22 - 0.1, 0.95];
  }, n / 60);
  const rock = surface(n, (u, v) => {
    const wa = tfbm(u * 3, v * 3, 3, 4, 71), [a, b] = worley(u * 5 + wa * 1.4, v * 8 + wa * 1.1, 40, 13), crack = smooth(0.0, 0.10, b - a), f = tfbm(u * 9, v * 9, 9, 5, 77), st = 0.5 + 0.5 * Math.sin((v * 13 + wa * 5) * Math.PI * 2);
    return [crack * 0.55 + f * 0.75 + st * 0.12, 0.15 + f * 0.62 + crack * 0.2 + st * 0.08, 0.82 + 0.15 * f];
  }, n / 42);
  return { sand, snow, cover, rock };
}

/** Water: RG = ripple normal, B = foam cells, A = height. */
export function makeWater(n = 256) {
  const H = new Float32Array(n * n), F = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = tfbm(u * 4, v * 4, 4, 2, 5); H[y * n + x] = tfbm(u * 6 + w, v * 6 + w * 0.6, 6, 4, 17) * 0.8 + (1 - Math.abs(2 * tfbm(u * 5, v * 5, 5, 3, 44) - 1)) * 0.5;
    const [a, b] = worley(u * 11 + w * 1.2, v * 11 + w, 11, 90); F[y * n + x] = 1 - smooth(0.02, 0.24, b - a);
  }
  const D = new Uint8Array(n * n * 4), q = i => (i + n) % n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, dx = (H[y * n + q(x + 1)] - H[y * n + q(x - 1)]) * 9, dy = (H[q(y + 1) * n + x] - H[q(y - 1) * n + x]) * 9, l = 1 / Math.hypot(dx, dy, 1);
    D[i * 4] = 127.5 * (1 - dx * l); D[i * 4 + 1] = 127.5 * (1 - dy * l); D[i * 4 + 2] = F[i] * 255; D[i * 4 + 3] = clamp(H[i] / 1.3, 0, 1) * 255;
  }
  return dataTex(D, n);
}

export const ATLAS = { // u0,v0,u1,v1 (v up)
  cluster: [0.004, 0.504, 0.496, 0.996], frond: [0.504, 0.504, 0.996, 0.996], pine: [0.004, 0.004, 0.496, 0.496],
  bark: [0.506, 0.006, 0.744, 0.494], grass: [0.756, 0.256, 0.996, 0.494], fern: [0.756, 0.004, 0.996, 0.244],
};
/** Alpha-masked foliage atlas drawn with 2D paths. */
export function makePlants(size = 1024) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true }), S = size / 1024, r = rng(4242);
  g.scale(S, S);
  const cell = (x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const leaf = (x, y, a, len, wid, c1, c2, vein = true) => {
    g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(-wid, 0, wid, 0); gr.addColorStop(0, c1); gr.addColorStop(0.5, c2); gr.addColorStop(0.52, c1); gr.addColorStop(1, c2); g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wid, -len * 0.25, wid * 0.8, -len * 0.75, 0, -len); g.bezierCurveTo(-wid * 0.8, -len * 0.75, -wid, -len * 0.25, 0, 0); g.fill();
    if (vein) { g.strokeStyle = 'rgba(235,245,180,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.92); g.stroke(); }
    g.restore();
  };
  // broadleaf cluster, stem at bottom centre
  cell(0, 0, 512, 512, () => {
    g.strokeStyle = '#6b5330'; g.lineCap = 'round';
    const tw = (x, y, a, l, d) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; g.lineWidth = 2 + d * 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (d > 0) for (const q of [-0.62, -0.1, 0.55]) tw(X, Y, a + q + r.range(-0.15, 0.15), l * 0.68, d - 1); pts.push([X, Y, a]); };
    const pts = []; tw(256, 505, 0, 150, 3);
    pts.sort(() => r() - 0.5); for (const [x, y, a] of pts) for (let k = 0; k < 4; k++) { const L = 30 + r() * 50, sh = r(); leaf(x, y, a + r.range(-1.7, 1.7), L * 1.18, L * 0.3, sh > 0.5 ? '#3f7d22' : '#2f661d', sh > 0.5 ? '#79b53a' : '#549430'); }
  });
  // palm frond, base at bottom centre, tip on top
  cell(512, 0, 512, 512, () => {
    for (let i = 0; i < 74; i++) { const t = i / 74, y = 500 - t * 478, L = 205 * Math.sin(Math.PI * (0.12 + 0.86 * t)) + 26, dr = 0.95 - t * 0.55; for (const k of [-1, 1]) { const c = r(); leaf(256, y, k * (dr + r.range(-0.07, 0.07)), L * r.range(0.86, 1.05), 9.5 + 3 * r(), c > 0.5 ? '#4c8f27' : '#397a20', c > 0.5 ? '#93c74a' : '#6cab35', false); } }
    g.strokeStyle = '#b6c46a'; g.lineWidth = 7; g.beginPath(); g.moveTo(256, 512); g.quadraticCurveTo(257, 200, 256, 14); g.stroke();
  });
  // pine bough, base at bottom centre
  cell(0, 512, 512, 512, () => {
    const needle = (x, y, a, l) => { g.strokeStyle = ['#1f5a37', '#2b7046', '#3f8a55', '#17482c'][Math.floor(r() * 4)]; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
    const bough = (x, y, a, l, d) => { const n = Math.ceil(l / 5); for (let i = 0; i < n; i++) { const t = i / n, X = x + Math.sin(a) * l * t, Y = y - Math.cos(a) * l * t; for (const k of [-1, 1, -1, 1]) needle(X, Y, a + k * r.range(0.4, 0.95), r.range(18, 34) * (1.05 - t * 0.45)); } g.strokeStyle = '#5b4028'; g.lineWidth = 2 + d * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); if (d > 0) for (let i = 1; i < 7; i++) { const t = i / 7; for (const k of [-1, 1]) bough(x + Math.sin(a) * l * t, y - Math.cos(a) * l * t, a + k * 0.85, l * 0.46 * (1.12 - t), d - 1); } };
    bough(256, 506, 0, 455, 2);
  });
  // bark
  cell(512, 512, 256, 512, (w, h) => {
    g.fillStyle = '#7a5c40'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 70; g.strokeStyle = r() > 0.5 ? 'rgba(48,32,20,.35)' : 'rgba(190,156,112,.22)'; g.lineWidth = 1 + r() * 3.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.range(-7, 7), y + l / 2, x + r.range(-5, 5), y + l); g.stroke(); }
    for (let y = 0; y < h; y += 20 + r() * 14) { g.strokeStyle = 'rgba(38,24,14,.38)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 9, w * 0.6, y - 7, w, y); g.stroke(); }
  });
  cell(768, 512, 256, 256, () => { for (let i = 0; i < 46; i++) { const x = 128 + r.range(-62, 62), a = (x - 128) / 90 + r.range(-0.25, 0.25), L = 120 + r() * 120, c = r(); g.fillStyle = c > 0.6 ? '#9cc24d' : c > 0.3 ? '#6fa238' : '#4b8129'; const X = x + Math.sin(a) * L * 0.75, Y = 256 - L; g.beginPath(); g.moveTo(x - 5, 256); g.quadraticCurveTo(x - 3 + (X - x) * 0.3, 256 - L * 0.6, X, Y); g.quadraticCurveTo(x + 6 + (X - x) * 0.3, 256 - L * 0.55, x + 5, 256); g.fill(); } });
  cell(768, 768, 256, 256, () => { for (let q = 0; q < 7; q++) { const a0 = (q - 3) * 0.42; for (let i = 0; i < 22; i++) { const t = i / 22, a = a0 * (0.4 + t), x = 128 + Math.sin(a) * 200 * t, y = 254 - Math.cos(a) * 225 * t; for (const k of [-1, 1]) leaf(x, y, a + k * 1.05, 44 * Math.sin(Math.PI * (0.2 + 0.78 * t)) + 6, 6, '#3d8a35', '#74bf52', false); } } });
  // keep edge colours clean: transparent texels take the average colour of their cell
  const im = g.getImageData(0, 0, size, size), d = im.data, q = size / 4;
  for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) { let R = 0, G = 0, B = 0, c = 0; const each = f => { for (let y = cy * q; y < (cy + 1) * q; y++) for (let x = cx * q; x < (cx + 1) * q; x++) f((y * size + x) * 4); }; each(i => { if (d[i + 3] > 200) { R += d[i]; G += d[i + 1]; B += d[i + 2]; c++; } }); if (c) each(i => { if (d[i + 3] < 200) { const a = d[i + 3] / 255; d[i] = lerp(R / c, d[i], a); d[i + 1] = lerp(G / c, d[i + 1], a); d[i + 2] = lerp(B / c, d[i + 2], a); } }); }
  const out = new Uint8Array(d.length); for (let y = 0; y < size; y++) out.set(d.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); // flip: v up
  return dataTex(out, size, size, { srgb: true, repeat: false });
}

/** 4x1 sprite sheet: soft puff, snow crystal, star, spark. */
export function makeSprites(n = 128) {
  const cv = document.createElement('canvas'); cv.width = n * 4; cv.height = n; const g = cv.getContext('2d'), c = n / 2;
  const rad = (x, a, b) => { const q = g.createRadialGradient(x, c, 0, x, c, c * 0.98); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.45, `rgba(255,255,255,${b})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - c, 0, n, n); };
  rad(c, 0.95, 0.42);
  rad(n + c, 0.35, 0.05); g.strokeStyle = '#fff'; g.lineWidth = n * 0.05; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.translate(n + c, c); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -c * 0.8); g.moveTo(0, -c * 0.45); g.lineTo(c * 0.2, -c * 0.66); g.moveTo(0, -c * 0.45); g.lineTo(-c * 0.2, -c * 0.66); g.stroke(); g.restore(); }
  rad(n * 2 + c, 0.55, 0.12); g.fillStyle = '#fff'; g.save(); g.translate(n * 2 + c, c); g.beginPath(); for (let i = 0; i < 10; i++) { const R = i % 2 ? c * 0.3 : c * 0.78, a = i * Math.PI / 5; g.lineTo(Math.sin(a) * R, -Math.cos(a) * R); } g.fill(); g.restore();
  rad(n * 3 + c, 0.6, 0.06); g.fillStyle = '#fff'; for (const [w, h] of [[0.06, 0.95], [0.95, 0.06]]) { g.beginPath(); g.ellipse(n * 3 + c, c, c * w, c * h, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

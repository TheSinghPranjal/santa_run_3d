// Sculpts the character models from signed-distance fields, bakes ambient
// occlusion, binds them to a skeleton and writes compact GLB files.
// Run with:  npm run models
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync } from 'node:fs';
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

const { abs, min, max, sqrt, sin, cos, hypot, exp, PI, atan2 } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- distance primitives ----------
const sph = (x, y, z, c, r) => hypot(x - c[0], y - c[1], z - c[2]) - r;
const ell = (x, y, z, c, r) => {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = hypot(px / r[0], py / r[1], pz / r[2]);
  const k1 = hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-9 ? -min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
};
// capsule whose radius goes from ra to rb
const cone = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
const torusY = (x, y, z, c, R, r, sx = 1, sz = 1) => {
  const px = (x - c[0]) / sx, py = y - c[1], pz = (z - c[2]) / sz;
  return hypot(hypot(px, pz) - R, py) - r;
};
const box = (x, y, z, c, h, r = 0) => {
  const dx = abs(x - c[0]) - h[0] + r, dy = abs(y - c[1]) - h[1] + r, dz = abs(z - c[2]) - h[2] + r;
  return hypot(max(dx, 0), max(dy, 0), max(dz, 0)) + min(max(dx, dy, dz), 0) - r;
};
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// value noise for fuzz, wool and wrinkles
const hsh = (i, j, k) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const vn = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hsh(i, j, k), hsh(i + 1, j, k), u), L(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v),
    L(L(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), L(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
};
const fuzz = (x, y, z, f, a) => a * (vn(x * f, y * f, z * f) + 0.5 * vn(x * f * 2.1, y * f * 2.1, z * f * 2.1));

// ---------- surface nets ----------
function mesh(sdf, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[id(i, j, k)] = sdf(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const V = [], idx = [], map = new Int32Array(D.length).fill(-1);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, c = 0, sx = 0, sy = 0, sz = 0; const d = [];
    for (let q = 0; q < 8; q++) { d[q] = D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (d[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    for (let a = 0; a < 8; a++) for (const b of [a ^ 1, a ^ 2, a ^ 4]) if (b > a && (d[a] < 0) !== (d[b] < 0)) {
      const t = d[a] / (d[a] - d[b]); c++;
      sx += (a & 1) + t * ((b & 1) - (a & 1)); sy += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); sz += (a >> 2) + t * ((b >> 2) - (a >> 2));
    }
    map[id(i, j, k)] = V.length / 3;
    V.push(lo[0] + (i + sx / c) * cell, lo[1] + (j + sy / c) * cell, lo[2] + (k + sz / c) * cell);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], s);
  }
  const P = new Float32Array(V), N = new Float32Array(P.length), e = cell * 0.35;
  for (let i = 0; i < P.length; i += 3) for (let it = 0; it < 2; it++) {
    const x = P[i], y = P[i + 1], z = P[i + 2], d = sdf(x, y, z);
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    if (it === 0) { const m = clamp(d, -cell * 0.5, cell * 0.5); P[i] -= gx * m; P[i + 1] -= gy * m; P[i + 2] -= gz * m; }
    N[i] = gx; N[i + 1] = gy; N[i + 2] = gz;
  }
  return { P, N, I: new Uint32Array(idx) };
}

function simplify(g, ratio, err = 0.02) {
  const target = Math.floor(g.I.length * ratio / 3) * 3;
  const [I] = MeshoptSimplifier.simplifyWithAttributes(g.I, g.P, 3, g.N, 3, [0.12, 0.12, 0.12], null, target, err);
  const remap = new Map(), P = [], N = [], J = [];
  for (const i of I) { let r = remap.get(i); if (r === undefined) { r = P.length / 3; remap.set(i, r); P.push(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]); N.push(g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2]); } J.push(r); }
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(J) };
}

// ---------- skinning + export ----------
const segDist = (p, a, b) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; const t = clamp((v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1), 0, 1); return hypot(w[0] - v[0] * t, w[1] - v[1] * t, w[2] - v[2] * t); };

async function build(name, bones, parts, { aoScale = 1, lod = 1 } = {}) {
  const boneIdx = Object.fromEntries(bones.map((b, i) => [b.n, i]));
  const scene = (x, y, z) => { let d = 1e9; for (const p of parts) if (!p.acc && x > p.lo[0] - .4 && x < p.hi[0] + .4 && y > p.lo[1] - .4 && y < p.hi[1] + .4 && z > p.lo[2] - .4 && z < p.hi[2] + .4) d = min(d, p.f(x, y, z)); return d; };
  const groups = {}; let tris = 0;
  for (const p of parts) {
    let g = simplify(mesh(p.f, p.lo, p.hi, p.cell), (p.keep ?? 0.25) * lod, p.err ?? 0.05);
    const n = g.P.length / 3, J = new Uint8Array(n * 4), W = new Float32Array(n * 4), S = new Uint8Array(n), A = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const q = [g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]], m = [g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2]];
      let w = p.b.map(b => { const B = bones[boneIdx[b]]; return [boneIdx[b], p.b.length === 1 ? 1 : 1 / (1e-5 + segDist(q, B.p, B.t || B.p) ** (p.sharp ?? 5))]; }).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const t = w.reduce((s, a) => s + a[1], 0); w.forEach((a, k) => { J[i * 4 + k] = a[0]; W[i * 4 + k] = a[1] / t; });
      let occ = 0; for (const [h, k] of [[.02, 1.1], [.05, .8], [.11, .55], [.2, .35]]) occ += max(0, h * aoScale - scene(q[0] + m[0] * h * aoScale, q[1] + m[1] * h * aoScale, q[2] + m[2] * h * aoScale)) / (h * aoScale) * k;
      A[i] = Math.round(255 * clamp(1 - occ * 0.42, 0.18, 1)); S[i] = p.slotAt ? p.slotAt(q[0], q[1], q[2]) : p.slot;
    }
    const G = groups[p.acc || 'body'] ??= { P: [], N: [], I: [], J: [], W: [], S: [], A: [] }, base = G.P.length / 3;
    for (const [k, a] of [['P', g.P], ['N', g.N], ['J', J], ['W', W], ['S', S], ['A', A]]) for (const v of a) G[k].push(v);
    for (const v of g.I) G.I.push(v + base);
    tris += g.I.length / 3;
  }
  const doc = new Document(), buf = doc.createBuffer(), sc = doc.createScene(name);
  const nodes = bones.map(b => { const par = b.parent && bones[boneIdx[b.parent]]; return doc.createNode(b.n).setTranslation(par ? b.p.map((v, i) => v - par.p[i]) : b.p); });
  bones.forEach((b, i) => b.parent ? nodes[boneIdx[b.parent]].addChild(nodes[i]) : sc.addChild(nodes[i]));
  const ibm = new Float32Array(bones.flatMap(b => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.p[0], -b.p[1], -b.p[2], 1]));
  const skin = doc.createSkin(name).setSkeleton(nodes[0]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
  nodes.forEach(n => skin.addJoint(n));
  const mat = doc.createMaterial('stylised').setRoughnessFactor(.7);
  for (const [k, G] of Object.entries(groups)) {
    const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
    const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', G.P.length / 3 < 65536 ? new Uint16Array(G.I) : new Uint32Array(G.I)))
      .setAttribute('POSITION', acc('VEC3', new Float32Array(G.P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(G.N)))
      .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(G.J))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(G.W)))
      .setAttribute('_SLOT', acc('SCALAR', new Uint8Array(G.S))).setAttribute('_AO', acc('SCALAR', new Uint8Array(G.A)));
    sc.addChild(doc.createNode(k).setMesh(doc.createMesh(k).addPrimitive(prim)).setSkin(skin));
  }
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  await doc.transform(quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 8 }));
  mkdirSync('assets/models', { recursive: true });
  const glb = await new NodeIO().registerExtensions([KHRMeshQuantization]).writeBinary(doc);
  (await import('node:fs')).writeFileSync(`assets/models/${name}.glb`, glb);
  console.log(name, 'tris', tris, 'kB', (glb.length / 1024).toFixed(0));
}

// =====================================================================
// SANTA — faces +Z, feet on y=0, about 2.1 m to the tip of the hat
// =====================================================================
export const SLOT = { coat: 0, fur: 1, leather: 2, gold: 3, pants: 4, boots: 5, glove: 6, skin: 7, nose: 8, eye: 9, iris: 10, dark: 11, beard: 12, hat: 13, acc: 14, acc2: 15, blush: 16 };
{
  const B = [
    { n: 'root', p: [0, 0, 0], t: [0, .1, 0] },
    { n: 'hips', parent: 'root', p: [0, .62, 0], t: [0, .74, 0] },
    { n: 'spine', parent: 'hips', p: [0, .80, 0], t: [0, .96, 0] },
    { n: 'chest', parent: 'spine', p: [0, 1.0, 0], t: [0, 1.14, 0] },
    { n: 'head', parent: 'chest', p: [0, 1.20, .02], t: [0, 1.55, .02] },
    { n: 'beard1', parent: 'head', p: [0, 1.27, .2], t: [0, 1.14, .29] },
    { n: 'beard2', parent: 'beard1', p: [0, 1.10, .30], t: [0, .92, .33] },
    { n: 'hat1', parent: 'head', p: [0, 1.62, -.02], t: [0, 1.80, -.05] },
    { n: 'hat2', parent: 'hat1', p: [0, 1.82, -.06], t: [.02, 1.96, -.16] },
    { n: 'hat3', parent: 'hat2', p: [.02, 1.97, -.17], t: [.05, 1.98, -.33] },
    { n: 'eyes', parent: 'head', p: [0, 1.435, .2], t: [0, 1.44, .26] },
    { n: 'brow', parent: 'head', p: [0, 1.51, .22], t: [0, 1.52, .26] },
  ];
  for (const [s, k] of [['L', 1], ['R', -1]]) B.push(
    { n: 'arm' + s, parent: 'chest', p: [.25 * k, 1.09, 0], t: [.45 * k, .93, .01] },
    { n: 'fore' + s, parent: 'arm' + s, p: [.45 * k, .93, .01], t: [.62 * k, .76, .06] },
    { n: 'hand' + s, parent: 'fore' + s, p: [.63 * k, .75, .06], t: [.72 * k, .65, .09] },
    { n: 'thigh' + s, parent: 'hips', p: [.15 * k, .58, 0], t: [.17 * k, .37, .03] },
    { n: 'shin' + s, parent: 'thigh' + s, p: [.17 * k, .37, .03], t: [.18 * k, .13, 0] },
    { n: 'foot' + s, parent: 'shin' + s, p: [.18 * k, .13, 0], t: [.18 * k, .06, .16] });

  const coat = (x, y, z) => {
    let d = ell(x, y, z, [0, .85, .045], [.335, .30, .315]);
    d = smin(d, ell(x, y, z, [0, 1.07, 0], [.25, .17, .205]), .16);
    // flared skirt of the coat
    const t = clamp((y - .50) / .3, 0, 1), R = mix(.365, .30, t);
    const sk = max(hypot(x / 1.02, (z - .015) / .96) - R - .012 * sin(atan2(x, z) * 9) * (1 - t), abs(y - .64) - .16);
    d = smin(d, sk, .09);
    d += .006 * sin(y * 58 + 5 * x + 2 * sin(x * 13)) * sst(.17, .05, abs(y - .80)) * sst(0, .2, abs(x)); // folds pulled in by the belt
    return d - .004 * vn(x * 11, y * 11, z * 11);
  };
  const parts = [];
  const add = (slot, b, f, lo, hi, cell, o = {}) => parts.push({ slot, b, f, lo, hi, cell, ...o });
  const both = fn => { fn('L', 1); fn('R', -1); };

  add(SLOT.coat, ['hips', 'spine', 'chest', 'thighL', 'thighR'], coat, [-.46, .42, -.42], [.46, 1.28, .46], .013, { keep: .2, sharp: 3 });
  add(SLOT.fur, ['hips', 'thighL', 'thighR'], (x, y, z) => torusY(x, y, z, [0, .50, .015], .365, .052, 1.02, .96) - fuzz(x, y, z, 34, .007), [-.5, .4, -.48], [.5, .6, .5], .0095, { keep: .16, sharp: 3 });
  add(SLOT.fur, ['hips', 'spine', 'chest'], (x, y, z) => smax(smax(coat(x, y, z) - .022, abs(x) - .046, .03), .06 - z, .02) - fuzz(x, y, z, 36, .005), [-.08, .5, .05], [.08, 1.2, .42], .0085, { keep: .2, sharp: 3 });
  add(SLOT.leather, ['hips', 'spine'], (x, y, z) => smax(coat(x, y, z) - .02, abs(y - .775) - .046, .012), [-.42, .70, -.38], [.42, .85, .42], .0095, { keep: .16 });
  add(SLOT.gold, ['hips', 'spine'], (x, y, z) => { const c = [0, .775, .382]; return max(box(x, y, z, c, [.082, .066, .02], .014), -box(x, y, z, c, [.052, .036, .06], .008)); }, [-.11, .69, .34], [.11, .86, .42], .006, { keep: .2 });
  add(SLOT.gold, ['hips', 'spine'], (x, y, z) => cone(x, y, z, [-.055, .775, .398], [.02, .775, .402], .008, .008), [-.08, .75, .38], [.05, .80, .42], .005, { keep: .3 });
  both((s, k) => {
    add(SLOT.pants, ['thigh' + s, 'shin' + s], (x, y, z) => smin(cone(x, y, z, [.14 * k, .58, .01], [.17 * k, .37, .03], .135, .118), cone(x, y, z, [.17 * k, .37, .03], [.18 * k, .22, .01], .118, .112), .05) + .005 * sin(y * 70 + x * 20), [.0 * k - (k < 0 ? .33 : 0), .12, -.16], [.33 + (k < 0 ? -.33 : 0), .74, .2], .013, { keep: .2 });
    add(SLOT.fur, ['shin' + s], (x, y, z) => torusY(x, y, z, [.18 * k, .235, .008], .105, .04) - fuzz(x, y, z, 36, .006), [.18 * k - .17, .17, -.16], [.18 * k + .17, .30, .18], .009, { keep: .16 });
    add(SLOT.boots, ['shin' + s, 'foot' + s], (x, y, z) => {
      let d = cone(x, y, z, [.18 * k, .23, .0], [.18 * k, .10, .0], .108, .10);
      d = smin(d, ell(x, y, z, [.185 * k, .085, .095], [.098, .088, .165]), .06);
      return smax(d, .018 - y, .012) + .003 * sin(y * 90) * sst(.05, -.02, z);
    }, [.18 * k - .14, 0, -.14], [.18 * k + .14, .3, .29], .0095, { keep: .18 });
    add(SLOT.dark, ['foot' + s], (x, y, z) => { const ax = x - .184 * k; const o = min(hypot(ax, z + .0) - .112, ell(ax, 0, z, [0, 0, .095], [.108, 1, .178])); return max(smin(o, hypot(ax, z - .03) - .104, .03), abs(y - .016) - .019, -(0.004 + .006 * sin(z * 95)) - y); }, [.18 * k - .15, -.02, -.15], [.18 * k + .15, .05, .31], .0085, { keep: .2 });
    const sh = [.25 * k, 1.09, 0], el = [.45 * k, .93, .01], wr = [.60 * k, .78, .05];
    add(SLOT.coat, ['chest', 'arm' + s, 'fore' + s], (x, y, z) => smin(cone(x, y, z, sh, el, .108, .098), cone(x, y, z, el, wr, .098, .092), .04) + .005 * sin((x * k - y) * 62 + z * 10), [k > 0 ? .1 : -.74, .64, -.18], [k > 0 ? .74 : -.1, 1.24, .2], .0125, { keep: .2, sharp: 6 });
    // cuff: a torus around the forearm axis
    const ax = [.17 * k, -.17, .05], al = hypot(...ax), u = ax.map(v => v / al), c = [.612 * k, .768, .054];
    add(SLOT.fur, ['fore' + s, 'hand' + s], (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], h = p[0] * u[0] + p[1] * u[1] + p[2] * u[2]; const r = sqrt(max(0, p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - h * h)); return hypot(r - .068, h) - .044 - fuzz(x, y, z, 36, .006); }, [c[0] - .15, c[1] - .15, c[2] - .15], [c[0] + .15, c[1] + .15, c[2] + .15], .009, { keep: .16 });
    // mitten-glove with separate fingers
    const H = [.675 * k, .705, .075];
    add(SLOT.glove, ['hand' + s], (x, y, z) => {
      let d = ell(x, y, z, H, [.07, .072, .075]);
      const dir = [.62 * k, -.72, .12];
      for (let f = 0; f < 4; f++) { const o = (f - 1.5) * .036, a = [H[0] + dir[0] * .03, H[1] + dir[1] * .03, H[2] + o], l = [.098, .115, .11, .088][f]; const m = [a[0] + dir[0] * l * .6, a[1] + dir[1] * l * .6, a[2] + o * .25], e = [m[0] + (dir[0] * .4 - .5 * k) * l * .55, m[1] - l * .5, m[2]]; d = smin(d, smin(cone(x, y, z, a, m, .027, .024), cone(x, y, z, m, e, .024, .021), .01), .018); }
      return smin(d, cone(x, y, z, [H[0] - .015 * k, H[1] + .01, H[2] + .05], [H[0] - .03 * k, H[1] - .055, H[2] + .125], .029, .023), .025);
    }, [H[0] - .17, H[1] - .2, H[2] - .13], [H[0] + .17, H[1] + .11, H[2] + .18], .0075, { keep: .2 });
  });

  // ----- head -----
  const head = (x, y, z) => {
    let d = ell(x, y, z, [0, 1.43, .0], [.235, .235, .225]);
    for (const k of [1, -1]) {
      d = smin(d, sph(x, y, z, [.115 * k, 1.375, .155], .072), .05);          // cheeks
      d = smin(d, ell(x, y, z, [.238 * k, 1.41, -.005], [.028, .058, .045]), .02); // ears
      d = smax(d, -ell(x, y, z, [.082 * k, 1.445, .235], [.05, .052, .03]), .03);  // eye sockets
    }
    return smin(d, cone(x, y, z, [0, 1.46, .2], [0, 1.41, .22], .028, .034), .04);
  };
  add(SLOT.skin, ['head'], head, [-.3, 1.15, -.27], [.3, 1.70, .30], .0115, { keep: .3, err: .012, slotAt: (x, y, z) => hypot(abs(x) - .125, y - 1.375, z - .2) < .05 ? SLOT.blush : SLOT.skin });
  add(SLOT.nose, ['head'], (x, y, z) => ell(x, y, z, [0, 1.398, .245], [.05, .046, .046]), [-.07, 1.33, .18], [.07, 1.46, .31], .0075, { keep: .35 });
  both((s, k) => {
    add(SLOT.eye, ['eyes'], (x, y, z) => ell(x, y, z, [.08 * k, 1.446, .186], [.050, .060, .037]), [.08 * k - .06, 1.38, .14], [.08 * k + .06, 1.51, .24], .006, { keep: .4 });
    add(SLOT.iris, ['eyes'], (x, y, z) => ell(x, y, z, [.074 * k, 1.446, .2100], [.031, .038, .0185]), [.074 * k - .045, 1.40, .18], [.074 * k + .045, 1.495, .24], .0042, { keep: .4 });
    add(SLOT.dark, ['eyes'], (x, y, z) => ell(x, y, z, [.072 * k, 1.446, .2195], [.0195, .025, .0125]), [.072 * k - .032, 1.41, .2], [.072 * k + .032, 1.48, .24], .003, { keep: .4 });
    add(SLOT.eye, ['eyes'], (x, y, z) => sph(x, y, z, [.066 * k + .009, 1.4585, .2285], .0085), [.066 * k - .012, 1.44, .21], [.066 * k + .03, 1.475, .245], .002, { keep: .5 });
    add(SLOT.beard, ['brow'], (x, y, z) => smin(cone(x, y, z, [.034 * k, 1.530, .226], [.088 * k, 1.546, .214], .016, .024), cone(x, y, z, [.088 * k, 1.546, .214], [.150 * k, 1.506, .165], .024, .010), .02) - fuzz(x, y, z, 60, .004), [.085 * k - .1, 1.46, .13], [.085 * k + .1, 1.58, .26], .006, { keep: .25 });
    // moustache, curling up at the tips
    add(SLOT.beard, ['head', 'beard1'], (x, y, z) => { let d = cone(x, y, z, [.012 * k, 1.358, .262], [.085 * k, 1.335, .25], .034, .037); d = smin(d, cone(x, y, z, [.085 * k, 1.335, .25], [.16 * k, 1.345, .20], .037, .022), .03); d = smin(d, cone(x, y, z, [.16 * k, 1.345, .20], [.195 * k, 1.385, .175], .022, .008), .02); return d + .0028 * sin(x * k * 34 - y * 150); }, [k > 0 ? -.03 : -.24, 1.27, .13], [k > 0 ? .24 : .03, 1.42, .32], .0075, { keep: .25 });
  });
  add(SLOT.dark, ['head'], (x, y, z) => smax(ell(x, y, z, [0, 1.312, .255], [.070, .058, .04]), y - 1.318 - x * x * 3, .008), [-.09, 1.24, .2], [.09, 1.36, .31], .006, { keep: .4 });
  add(SLOT.blush, ['head'], (x, y, z) => ell(x, y, z, [0, 1.272, .275], [.036, .02, .026]), [-.05, 1.24, .23], [.05, 1.30, .31], .006, { keep: .4 });
  // full beard, sculpted in wavy locks
  add(SLOT.beard, ['head', 'beard1', 'beard2'], (x, y, z) => {
    let d = ell(x, y, z, [0, 1.27, .115], [.215, .13, .15]);
    d = smin(d, ell(x, y, z, [0, 1.15, .215], [.185, .17, .125]), .1);
    d = smin(d, ell(x, y, z, [0, 1.00, .29], [.115, .15, .09]), .1);
    d = smin(d, cone(x, y, z, [0, .95, .32], [.012, .84, .37], .06, .014), .07);
    for (const k of [1, -1]) { d = smin(d, cone(x, y, z, [.205 * k, 1.44, .04], [.17 * k, 1.25, .12], .038, .075), .05); d = smin(d, cone(x, y, z, [.1 * k, 1.05, .28], [.135 * k, .945, .335], .05, .012), .05); }
    d = smax(d, -ell(x, y, z, [0, 1.302, .30], [.066, .044, .075]), .02);
    // broad symmetrical locks that sweep out from the chin
    const a = abs(x), fl = a * 46 + 2.4 * sin(y * 15 + a * 7) - (1.3 - y) * 6 * a, w = sin(fl) * .0095 + sin(fl * 2.6 + y * 9) * .0022;
    return d + w * sst(-.05, .08, z);
  }, [-.29, .80, -.1], [.29, 1.52, .46], .0088, { keep: .34, err: .014, sharp: 4 });
  // hair at the back of the head
  add(SLOT.beard, ['head'], (x, y, z) => { let d = ell(x, y, z, [0, 1.40, -.075], [.238, .165, .185]); d = smax(d, z - .02 + .4 * max(0, abs(x) - .15), .04); return d + .0075 * sin(abs(x) * 48 + 1.6 * sin(y * 18) + y * 10); }, [-.29, 1.2, -.3], [.29, 1.6, .08], .0105, { keep: .22 });
  // hat
  add(SLOT.hat, ['head', 'hat1', 'hat2', 'hat3'], (x, y, z) => {
    let d = ell(x, y, z, [0, 1.60, -.005], [.235, .165, .228]);
    d = smin(d, cone(x, y, z, [0, 1.70, -.03], [0, 1.83, -.07], .165, .115), .07);
    d = smin(d, cone(x, y, z, [0, 1.83, -.07], [.02, 1.955, -.17], .115, .075), .05);
    d = smin(d, cone(x, y, z, [.02, 1.955, -.17], [.05, 1.945, -.33], .075, .038), .05);
    d = smax(d, 1.545 - y, .01);
    return d + .006 * sin(y * 46 + z * 34 + 3 * sin(x * 12)) * sst(1.66, 1.78, y);
  }, [-.3, 1.52, -.45], [.3, 2.08, .27], .0125, { keep: .2, sharp: 4 });
  add(SLOT.fur, ['head'], (x, y, z) => torusY(x, y, z, [0, 1.575, 0], .222, .05, 1.02, 1.0) - fuzz(x, y, z, 32, .008), [-.32, 1.49, -.31], [.32, 1.66, .31], .0095, { keep: .18 });
  add(SLOT.fur, ['hat3'], (x, y, z) => sph(x, y, z, [.055, 1.93, -.385], .068) - fuzz(x, y, z, 34, .012), [-.05, 1.82, -.49], [.16, 2.04, -.28], .0085, { keep: .25 });
  // scarf wrapped round the neck (the flying tails are simulated at run time)
  add(SLOT.acc, ['chest', 'head'], (x, y, z) => { const a = atan2(x, z); return min(torusY(x, y, z, [0, 1.19 + .012 * sin(a * 2), -.015], .205, .047, 1.04, .98), torusY(x, y, z, [0, 1.235 - .01 * cos(a * 2), -.03], .19, .042)) + .0035 * sin(a * 46 + y * 60); }, [-.29, 1.12, -.29], [.29, 1.31, .26], .0095, { keep: .2, sharp: 3 });

  // ----- outfit accessories (hidden unless that outfit is equipped) -----
  for (const k of [1, -1]) {
    add(SLOT.dark, ['head'], (x, y, z) => { const px = x - .088 * k, py = y - 1.443, pz = z - .252 + abs(px) * .28; return hypot(max(abs(px) - .042, 0), max(abs(py) - .026, 0), max(abs(pz) - .004, 0)) - .022; }, [.088 * k - .1, 1.36, .17], [.088 * k + .1, 1.52, .30], .0072, { keep: .3, acc: 'glasses' });
    add(SLOT.gold, ['head'], (x, y, z) => cone(x, y, z, [.155 * k, 1.455, .235], [.25 * k, 1.44, .0], .011, .011), [.2 * k - .09, 1.41, -.03], [.2 * k + .09, 1.49, .27], .006, { keep: .3, acc: 'glasses' });
    add(SLOT.skin, ['head'], (x, y, z) => smax(cone(x, y, z, [.235 * k, 1.41, .0], [.40 * k, 1.53, -.04], .056, .006), -cone(x, y, z, [.25 * k, 1.42, .05], [.36 * k, 1.50, .01], .032, .004), .02), [k > 0 ? .17 : -.44, 1.32, -.1], [k > 0 ? .44 : -.17, 1.57, .1], .0085, { keep: .3, acc: 'ears' });
    add(SLOT.acc2, ['head'], (x, y, z) => {
      const A = (a, b, r, q) => cone(x, y, z, [a[0] * k, a[1], a[2]], [b[0] * k, b[1], b[2]], r, q);
      let d = A([.13, 1.68, -.02], [.24, 1.86, -.05], .03, .026); d = smin(d, A([.24, 1.86, -.05], [.27, 2.08, -.02], .026, .018), .02); d = smin(d, A([.27, 2.08, -.02], [.22, 2.24, .03], .018, .01), .015);
      d = smin(d, A([.225, 1.83, -.05], [.37, 1.93, .04], .022, .011), .02); d = smin(d, A([.265, 2.0, -.03], [.40, 2.10, -.0], .02, .01), .02); return smin(d, A([.27, 2.07, -.02], [.35, 2.22, -.06], .016, .009), .015);
    }, [k > 0 ? .08 : -.45, 1.62, -.13], [k > 0 ? .45 : -.08, 2.28, .1], .0105, { keep: .3, acc: 'antlers' });
  }
  add(SLOT.nose, ['head'], (x, y, z) => sph(x, y, z, [0, 1.402, .262], .062), [-.08, 1.32, .18], [.08, 1.48, .34], .009, { keep: .35, acc: 'antlers' });
  add(SLOT.gold, ['head'], (x, y, z) => { const a = atan2(x, z), r = hypot(x, z + .002), tooth = .045 * abs(((a / PI * 5) % 1 + 1) % 1 - .5) * 2; let d = max(abs(r - .262 - (y - 1.66) * .12) - .011, 1.60 - y, y - 1.665 - tooth * 1.9); for (let i = 0; i < 10; i++) { const b = (i + .0) * PI / 5; d = min(d, sph(x, y, z, [sin(b) * .275, 1.757, cos(b) * .275], .017)); } return d; }, [-.33, 1.58, -.33], [.33, 1.79, .33], .0078, { keep: .28, acc: 'crown' });

  await build('santa', B, parts, { lod: .3 });
}

// =====================================================================
// REINDEER — faces +Z
// =====================================================================
{
  const B = [{ n: 'root', p: [0, 0, 0] }, { n: 'body', parent: 'root', p: [0, 1.0, 0], t: [0, 1.0, .4] }, { n: 'neck', parent: 'body', p: [0, 1.12, .46], t: [0, 1.5, .7] }, { n: 'head', parent: 'neck', p: [0, 1.55, .74], t: [0, 1.5, 1.0] }];
  const legs = [['FL', .17, .42], ['FR', -.17, .42], ['BL', .17, -.44], ['BR', -.17, -.44]];
  for (const [n, x, z] of legs) B.push({ n: 'up' + n, parent: 'body', p: [x, .92, z], t: [x, .5, z + (z < 0 ? -.04 : .02)] }, { n: 'lo' + n, parent: 'up' + n, p: [x, .5, z + (z < 0 ? -.04 : .02)], t: [x, .05, z] });
  const S = { hide: 0, belly: 1, hoof: 2, antler: 3, nose: 4, eye: 5, collar: 6, bell: 7, garland: 8 };
  const body = (x, y, z) => { let d = ell(x, y, z, [0, 1.02, -.02], [.27, .27, .56]); d = smin(d, ell(x, y, z, [0, 1.06, .36], [.23, .26, .24]), .12); d = smin(d, ell(x, y, z, [0, 1.05, -.40], [.24, .25, .24]), .1); d = smin(d, cone(x, y, z, [0, 1.14, .46], [0, 1.5, .70], .17, .115), .12); return d - .004 * vn(x * 16, y * 16, z * 7); };
  const parts = [
    { slot: S.hide, b: ['body', 'neck'], f: body, lo: [-.36, .7, -.72], hi: [.36, 1.7, .9], cell: .02, keep: .3 },
    { slot: S.belly, b: ['neck', 'body'], f: (x, y, z) => { let d = ell(x, y, z, [0, 1.12, .60], [.13, .24, .12]); return smin(d, ell(x, y, z, [0, 1.3, .68], [.10, .16, .09]), .08) + .012 * sin(x * 60 + 4 * sin(y * 20)); }, lo: [-.2, .8, .4], hi: [.2, 1.55, .85], cell: .016, keep: .3 },
    { slot: S.belly, b: ['body'], f: (x, y, z) => cone(x, y, z, [0, 1.16, -.62], [0, 1.24, -.78], .055, .02) - fuzz(x, y, z, 30, .01), lo: [-.1, 1.05, -.86], hi: [.1, 1.34, -.52], cell: .014, keep: .3 },
    { slot: S.hide, b: ['head'], f: (x, y, z) => { let d = ell(x, y, z, [0, 1.60, .78], [.135, .14, .16]); d = smin(d, cone(x, y, z, [0, 1.57, .88], [0, 1.52, 1.04], .1, .078), .07); for (const k of [1, -1]) d = smin(d, ell(x, y, z, [.2 * k, 1.68, .70], [.1, .04, .045]), .03); return d; }, lo: [-.34, 1.36, .58], hi: [.34, 1.82, 1.18], cell: .015, keep: .3 },
    { slot: S.belly, b: ['head'], f: (x, y, z) => ell(x, y, z, [0, 1.49, 1.03], [.088, .066, .09]), lo: [-.12, 1.4, .9], hi: [.12, 1.6, 1.15], cell: .013, keep: .35 },
    { slot: S.nose, b: ['head'], f: (x, y, z) => ell(x, y, z, [0, 1.555, 1.115], [.055, .046, .042]), lo: [-.08, 1.49, 1.05], hi: [.08, 1.62, 1.18], cell: .01, keep: .4 },
    { slot: S.collar, b: ['neck'], f: (x, y, z) => { const c = [0, 1.25, .54], u = [0, .84, .54], p = [x, y - c[1], z - c[2]], h = p[1] * u[1] + p[2] * u[2], r = sqrt(max(0, p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - h * h)); return hypot(max(abs(r - .165) - .012, 0), max(abs(h) - .035, 0)) - .012; }, lo: [-.24, 1.05, .3], hi: [.24, 1.46, .8], cell: .014, keep: .3 },
    { slot: S.bell, b: ['neck'], f: (x, y, z) => sph(x, y, z, [0, 1.12, .72], .05), lo: [-.07, 1.05, .65], hi: [.07, 1.19, .79], cell: .011, keep: .4 },
  ];
  for (const k of [1, -1]) {
    parts.push({ slot: S.eye, b: ['head'], f: (x, y, z) => ell(x, y, z, [.108 * k, 1.635, .875], [.024, .034, .03]), lo: [.108 * k - .05, 1.58, .82], hi: [.108 * k + .05, 1.69, .93], cell: .008, keep: .4 });
    parts.push({ slot: S.antler, b: ['head'], f: (x, y, z) => { const A = (a, b, r, q) => cone(x, y, z, [a[0] * k, a[1], a[2]], [b[0] * k, b[1], b[2]], r, q); let d = A([.07, 1.70, .72], [.20, 1.90, .60], .032, .03); d = smin(d, A([.20, 1.90, .60], [.32, 2.15, .58], .03, .022), .03); d = smin(d, A([.32, 2.15, .58], [.28, 2.38, .70], .022, .01), .02); d = smin(d, A([.12, 1.78, .67], [.16, 1.90, .88], .024, .01), .02); d = smin(d, A([.24, 1.98, .59], [.42, 2.06, .68], .022, .01), .02); return smin(d, A([.31, 2.12, .58], [.44, 2.28, .52], .02, .01), .02); }, lo: [k > 0 ? .02 : -.5, 1.64, .45], hi: [k > 0 ? .5 : -.02, 2.44, .95], cell: .015, keep: .35 });
  }
  for (const [n, x0, z0] of legs) {
    const bk = z0 < 0 ? -.04 : .02;
    parts.push({ slot: S.hide, b: ['body', 'up' + n, 'lo' + n], f: (x, y, z) => smin(cone(x, y, z, [x0, .92, z0], [x0, .5, z0 + bk], .115, .058), cone(x, y, z, [x0, .5, z0 + bk], [x0, .1, z0], .054, .042), .03), lo: [x0 - .16, .06, z0 - .2], hi: [x0 + .16, 1.08, z0 + .18], cell: .016, keep: .3 });
    parts.push({ slot: S.hoof, b: ['lo' + n], f: (x, y, z) => smax(cone(x, y, z, [x0, .11, z0], [x0, .03, z0 + .02], .046, .068), -y, .01), lo: [x0 - .1, -.02, z0 - .1], hi: [x0 + .1, .18, z0 + .13], cell: .013, keep: .35 });
  }
  await build('reindeer', B, parts, { lod: .55 });
}

// =====================================================================
// SNOWMAN / SANDMAN
// =====================================================================
{
  const B = [{ n: 'root', p: [0, 0, 0] }, { n: 'mid', parent: 'root', p: [0, .7, 0], t: [0, 1.0, 0] }, { n: 'head', parent: 'mid', p: [0, 1.25, 0], t: [0, 1.5, 0] }];
  const S = { snow: 0, coal: 1, carrot: 2, scarf: 3, hat: 4, band: 5, wood: 6 };
  const lump = (x, y, z) => .012 * vn(x * 7, y * 7, z * 7) + .005 * vn(x * 19, y * 19, z * 19);
  const parts = [
    { slot: S.snow, b: ['root'], f: (x, y, z) => smax(sph(x, y, z, [0, .40, 0], .46), -y, .06) - lump(x, y, z), lo: [-.55, -.03, -.55], hi: [.55, .95, .55], cell: .026, keep: .4 },
    { slot: S.snow, b: ['mid'], f: (x, y, z) => sph(x, y, z, [0, .96, 0], .335) - lump(x + 3, y, z), lo: [-.42, .55, -.42], hi: [.42, 1.36, .42], cell: .022, keep: .4 },
    { slot: S.snow, b: ['head'], f: (x, y, z) => sph(x, y, z, [0, 1.42, 0], .25) - lump(x + 7, y, z), lo: [-.32, 1.1, -.32], hi: [.32, 1.74, .32], cell: .018, keep: .4 },
    { slot: S.carrot, b: ['head'], f: (x, y, z) => cone(x, y, z, [0, 1.42, .2], [.01, 1.40, .52], .045, .008) + .004 * sin(z * 90), lo: [-.07, 1.34, .15], hi: [.07, 1.49, .55], cell: .011, keep: .4 },
    { slot: S.scarf, b: ['head', 'mid'], f: (x, y, z) => smin(torusY(x, y, z, [0, 1.21, 0], .23, .06), box(x, y, z, [.13, 1.03, .27], [.055, .17, .025], .02), .02) + .006 * sin(atan2(x, z) * 26), lo: [-.32, .82, -.32], hi: [.32, 1.3, .34], cell: .015, keep: .35 },
    { slot: S.hat, b: ['head'], f: (x, y, z) => min(max(hypot(x, z) - .29, abs(y - 1.60) - .018), max(hypot(x, z) - .19 - (y - 1.6) * .06, abs(y - 1.76) - .16)) - .008, lo: [-.33, 1.55, -.33], hi: [.33, 1.96, .33], cell: .016, keep: .3 },
    { slot: S.band, b: ['head'], f: (x, y, z) => max(hypot(x, z) - .213, abs(y - 1.665) - .035), lo: [-.25, 1.6, -.25], hi: [.25, 1.72, .25], cell: .014, keep: .3 },
  ];
  const coal = (c, r, b) => parts.push({ slot: S.coal, b: [b], f: (x, y, z) => sph(x, y, z, c, r) - .004 * vn(x * 60, y * 60, z * 60), lo: c.map(v => v - r * 1.6), hi: c.map(v => v + r * 1.6), cell: r * .32, keep: .5 });
  coal([.09, 1.50, .222], .032, 'head'); coal([-.09, 1.50, .222], .032, 'head');
  for (let i = -2; i <= 2; i++) coal([i * .045, 1.315 + abs(i) * abs(i) * .008, .225 - abs(i) * .008], .016, 'head');
  coal([0, 1.06, .33], .03, 'mid'); coal([0, .92, .345], .03, 'mid');
  for (const k of [1, -1]) parts.push({ slot: S.wood, b: ['mid'], f: (x, y, z) => { const A = (a, b, r, q) => cone(x, y, z, [a[0] * k, a[1], a[2]], [b[0] * k, b[1], b[2]], r, q); return min(A([.27, 1.04, 0], [.72, 1.30, .05], .026, .017), A([.60, 1.23, .04], [.70, 1.42, .03], .015, .009), A([.66, 1.27, .045], [.84, 1.27, .08], .014, .008)); }, lo: [k > 0 ? .22 : -.9, .98, -.06], hi: [k > 0 ? .9 : -.22, 1.48, .14], cell: .012, keep: .4 });
  await build('snowman', B, parts, { lod: .4 });
}

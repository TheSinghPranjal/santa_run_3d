import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { noise3, clamp } from '../util.js';

/** Builds one draw-call models out of many shaped, coloured, shaded parts. */
export class Kit {
  /** @param lod 0 = full, 1 = simple, 2 = seen from far away */
  constructor(lod = 0) { this.parts = []; this.lod = lod; }
  /** Rebuild a round shape with fewer sides; null when it would be too small to see. */
  #simpler(g, m, tf) {
    const p = g.parameters, L = this.lod, f = (n, lo) => Math.max(lo, Math.round((n || lo) * (L > 1 ? 0.3 : 0.5))), s = Array.isArray(tf.s) ? Math.max(...tf.s) : tf.s ?? 1; g.computeBoundingSphere(); if (g.boundingSphere.radius * s < 0.055 * L && !(m.glow > 0.5)) return null;
    switch (g.type) {
      case 'SphereGeometry': return new THREE.SphereGeometry(p.radius, f(p.widthSegments, 4), f(p.heightSegments, 3));
      case 'CylinderGeometry': return new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, f(p.radialSegments, 4), 1, p.openEnded);
      case 'ConeGeometry': return new THREE.ConeGeometry(p.radius, p.height, f(p.radialSegments, 4), 1, p.openEnded);
      case 'TorusGeometry': return p.tube < 0.02 * L ? null : new THREE.TorusGeometry(p.radius, p.tube, 3, f(p.tubularSegments, 6));
      case 'TubeGeometry': return new THREE.TubeGeometry(p.path, f(p.tubularSegments, 4), p.radius, 3);
      default: return g;
    }
  }
  /** @param m {color, rough, metal, glow, wood, ao:[y0,y1,min]} */
  add(geo, m = {}, tf = {}) {
    if (this.lod) { geo = this.#simpler(geo, m, tf); if (!geo) return this; }
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(...(tf.p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(tf.r || [0, 0, 0]))), Array.isArray(tf.s) ? new THREE.Vector3(...tf.s) : new THREE.Vector3().setScalar(tf.s ?? 1));
    g.applyMatrix4(M);
    const n = g.attributes.position.count, C = new Float32Array(n * 3), A = new Float32Array(n * 4), col = new THREE.Color(m.color || '#fff'), col2 = m.color2 && new THREE.Color(m.color2), t = new THREE.Color(), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      t.copy(col); if (col2) t.lerp(col2, clamp(m.mix ? m.mix(P.getX(i), P.getY(i), P.getZ(i)) : 0.5, 0, 1));
      let a = 0.93 + 0.07 * noise3(P.getX(i) * 3, P.getY(i) * 3, P.getZ(i) * 3);
      if (N.getY(i) < -0.3) a *= 0.62; if (m.ao) a *= m.ao[2] + (1 - m.ao[2]) * clamp((P.getY(i) - m.ao[0]) / (m.ao[1] - m.ao[0]), 0, 1);
      C[i * 3] = t.r * a; C[i * 3 + 1] = t.g * a; C[i * 3 + 2] = t.b * a; A.set([m.rough ?? 0.75, m.metal ?? 0, m.glow ?? 0, m.wood ?? 0], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(A, 4)); this.parts.push(g); return this;
  }
  box(w, h, d, m, tf, r = 0.04) { return this.add(r && !this.lod ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), m, tf); }
  cyl(r1, r2, h, m, tf, seg = 14) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg, 1), m, tf); }
  ball(r, m, tf, d = 16) { return this.add(new THREE.SphereGeometry(r, d, Math.ceil(d * 0.7)), m, tf); }
  ring(R, r, m, tf, a = 24, b = 10) { return this.add(new THREE.TorusGeometry(R, r, b, a), m, tf); }
  build() { const g = mergeGeometries(this.parts); g.computeBoundingSphere(); this.parts = []; return g; }
}

/** Rock with real displaced geometry: strata, chips and noise, plus moss/snow masks from its slope. */
export function displacedRock(seed, detail = 3, squash = 0.78) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, v = new THREE.Vector3();
  const cuts = []; for (let i = 0; i < 9; i++) { const q = new THREE.Vector3(noise3(seed * 3.1, i * 2.7, 1), noise3(i * 1.9, seed * 2.3, 4) * 0.8, noise3(4, seed * 1.7, i * 3.3)).normalize(); cuts.push([q, 0.70 + 0.2 * Math.abs(noise3(i, seed, 7))]); }
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize(); let r = 1 + 0.28 * noise3(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3);
    for (const [q, d] of cuts) { const k = v.dot(q); if (k * r > d) r = r * 0.25 + (d / k) * 0.75; }      // chiselled faces
    r += 0.055 * noise3(v.x * 4 + seed, v.y * 5, v.z * 4) + 0.03 * Math.abs(noise3(v.x * 9, v.y * 12 + seed, v.z * 9));
    P.setXYZ(i, v.x * r, v.y * r * squash, v.z * r);
  }
  // smooth normals across the un-indexed sphere, then box-mapped UVs per face
  const key = i => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`, acc = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); b.sub(a); c.sub(a); const n = b.cross(c); for (let k = 0; k < 3; k++) { const q = key(i + k); (acc.get(q) || acc.set(q, new THREE.Vector3()).get(q)).add(n); } }
  const N = new Float32Array(P.count * 3), UV = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); const f = b.clone().sub(a).cross(c.clone().sub(a)); const ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    for (let k = 0; k < 3; k++) { const n = acc.get(key(i + k)).clone().normalize(), j = i + k; N.set([n.x, n.y, n.z], j * 3); const x = P.getX(j), y = P.getY(j), z = P.getZ(j); UV.set((ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y]).map(q => q * 0.42 + seed), j * 2); }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.computeBoundingSphere(); return g;
}

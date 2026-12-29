import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { stylise } from '../rendering/materials.js';
import { OUTFITS } from '../config.js';
import { damp, clamp, lerp, smooth } from '../util.js';
import { Skateboard } from './Skateboard.js';
import santaGlb from '../../assets/models/santa.glb';

const SKIN = '#f0b088', NOSE = '#e57f66', BLUSH = '#f08d74', BEARD = '#fbf8f2';
/** Paint a sculpted model: each vertex knows its part (_slot) and baked occlusion (_ao). */
export function paint(geo, palette) {
  const s = geo.attributes._slot, ao = geo.attributes._ao, c = geo.attributes.color?.array || new Float32Array(s.count * 3), p = palette.map(v => new THREE.Color(v));
  for (let i = 0; i < s.count; i++) { const q = p[s.getX(i)] || p[0], a = 0.25 + 0.75 * ao.getX(i) / 255; c[i * 3] = q.r * a; c[i * 3 + 1] = q.g * a; c[i * 3 + 2] = q.b * a; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.attributes.color.needsUpdate = true;
}

/** Verlet ribbon used for the scarf tails: pulled by wind, speed and gravity. */
class Ribbon {
  constructor(mat, len, wid, n = 11) {
    this.t = 0; this.n = n; this.seg = len / (n - 1); this.wid = wid; this.p = Array.from({ length: n }, () => new THREE.Vector3()); this.o = this.p.map(() => new THREE.Vector3()); this.fresh = true;
    const g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3)); for (let i = 0; i < n - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  color(a, b) { const c = this.mesh.geometry.attributes.color, A = new THREE.Color(a), B = new THREE.Color(b); for (let i = 0; i < this.n; i++) { const q = i === this.n - 2 ? B : A; for (const k of [0, 1]) c.setXYZ(i * 2 + k, q.r, q.g, q.b); } c.needsUpdate = true; }
  update(dt, root, side, force) {
    const { p, o, n } = this; if (this.fresh) { for (let i = 0; i < n; i++) { p[i].copy(root).addScaledVector(force, i * 0.004); o[i].copy(p[i]); } this.fresh = false; }
    const steps = Math.min(4, Math.max(1, Math.round(dt * 120))), h = dt / steps, v = new THREE.Vector3();
    for (let k = 0; k < steps; k++) {
      for (let i = 1; i < n; i++) { v.subVectors(p[i], o[i]).multiplyScalar(0.985); o[i].copy(p[i]); const fl = Math.sin(this.t * 13 + i * 1.1) * 0.35 + Math.sin(this.t * 7.3 + i * 0.6) * 0.3; p[i].add(v); p[i].x += (force.x + side.x * fl * force.length() * 0.24) * h * h; p[i].y += (force.y + fl * 5) * h * h; p[i].z += (force.z + side.z * fl * 6) * h * h; } this.t = (this.t || 0) + h; p[0].copy(root);
      for (let it = 0; it < 3; it++) for (let i = 1; i < n; i++) { v.subVectors(p[i], p[i - 1]); const l = v.length() || 1e-4, d = (l - this.seg) / l; if (i > 1) { p[i].addScaledVector(v, -d * 0.5); p[i - 1].addScaledVector(v, d * 0.5); } else p[i].addScaledVector(v, -d); }
    }
    const P = this.mesh.geometry.attributes.position, up = new THREE.Vector3(), t = new THREE.Vector3(); for (let i = 0; i < n; i++) { t.subVectors(p[Math.min(n - 1, i + 1)], p[Math.max(0, i - 1)]).normalize(); up.set(0, 1, 0).addScaledVector(side, 0.35 * Math.sin(this.t * 5 + i * 0.5)).addScaledVector(t, -t.y).normalize(); const w = this.wid * 0.5 * (1 + 0.15 * (i / n)); P.setXYZ(i * 2, p[i].x + up.x * w, p[i].y + up.y * w, p[i].z + up.z * w); P.setXYZ(i * 2 + 1, p[i].x - up.x * w, p[i].y - up.y * w, p[i].z - up.z * w); } P.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
  shift(dy, dz) { for (const a of [this.p, this.o]) for (const q of a) { q.y += dy; q.z += dz; } }
}

/**
 * The skinned hero. All motion is layered procedural animation on the rig:
 * stance, balance, steering lean, drift, jump, landing, crash, glide, cheer —
 * each a weight that blends smoothly, so any state can interrupt any other.
 */
export class Santa {
  constructor(U, propMat) {
    this.U = U; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.board = new Skateboard(U); this.board.setPropMaterial(propMat); this.tilt.add(this.board.group); this.rider = new THREE.Group(); this.rider.position.y = Skateboard.TOP; this.tilt.add(this.rider);
    this.w = { drift: 0, air: 0, crouch: 0, hit: 0, glide: 0, boost: 0, cheer: 0, idle: 0, fall: 0 }; this.t = 0; this.lean = 0; this.land = 0; this.spinA = 0; this.b = {}; this.rest = {}; this.world = new THREE.Vector3();
    this.mat = stylise(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, envMapIntensity: 0.8 }), U, { rim: 0.42, key: 'santa', shadow: 0.36, uniforms: { uWarm: this.uWarm = { value: 0 }, uHurt: this.uHurt = { value: 0 }, uAura: this.uAura = { value: new THREE.Color(0, 0, 0) } }, fragmentPars: 'uniform float uWarm,uHurt; uniform vec3 uAura;', lightMain: 'outgoingLight+=diffuseColor.rgb*(uSunCol*0.18+uMid*0.38+0.10)*(0.35+0.5*max(dot(normal,V),0.0)); outgoingLight+=diffuseColor.rgb*uLantern*uWarm*(0.25+0.5*rim); outgoingLight+=uAura*(0.10+1.5*rim); outgoingLight=mix(outgoingLight,vec3(1.6,0.25,0.18),uHurt*0.55);' });
    this.scarfMat = stylise(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), U, { rim: 0.2, key: 'scarf' });
    this.scarf = [new Ribbon(this.scarfMat, 1.15, 0.17), new Ribbon(this.scarfMat, 0.95, 0.16)];
    // wings appear while gliding
    this.wings = [1, -1].map(k => { const n = 9, P = [], C = [], I = []; for (let i = 0; i < n; i++) { const a = lerp(0.95, -0.55, i / (n - 1)), L = lerp(1.7, 0.75, Math.pow(i / (n - 1), 1.2)), w = 0.17, b = P.length / 3, dx = Math.cos(a) * k, dy = Math.sin(a); for (let j = 0; j <= 6; j++) { const t = j / 6, W = w * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.9)) + 0.012; for (const s of [-1, 1]) { P.push(dx * L * t - dy * W * s * k, dy * L * t + Math.abs(dx) * W * s, -0.02 * i - 0.22 * t * t); const g = 0.8 + 0.2 * t; C.push(g, g * 0.97, g * 0.86); } if (j) { const q = b + j * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, stylise(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: '#ffd98a', emissiveIntensity: 0.55 }), U, { rim: 0.6, key: 'wing' })); m.visible = false; m.castShadow = true; return m; });
  }
  async load() {
    const g = await new GLTFLoader().parseAsync(santaGlb.buffer.slice(santaGlb.byteOffset, santaGlb.byteOffset + santaGlb.byteLength), '');
    this.model = g.scene; this.acc = {};
    g.scene.traverse(o => { if (o.isBone) { this.b[o.name] = o; this.rest[o.name] = { p: o.position.clone() }; } if (o.isSkinnedMesh) { o.material = this.mat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.name === 'body') this.body = o; else { this.acc[o.name] = o; o.visible = false; } } });
    this.rider.add(g.scene); for (const w of this.wings) { this.b.chest.add(w); w.position.set(0, 0.0, -0.26); }
    this.equip('classic'); this.board.equip('classic');
  }
  addTo(scene) { scene.add(this.root); this.scarf.forEach(s => scene.add(s.mesh)); }
  equip(id) {
    const o = OUTFITS[id] || OUTFITS.classic, [coat, fur, leather, gold, pants, boots, glove, hat, scarf, extra] = o.p, pal = [coat, fur, leather, gold, pants, boots, glove, SKIN, NOSE, '#ffffff', id === 'snow' ? '#58b8e8' : '#3a7bd0', '#120c0a', BEARD, hat, scarf, extra, BLUSH];
    paint(this.body.geometry, pal); for (const [k, m] of Object.entries(this.acc)) { m.visible = o.acc.includes(k); if (m.visible) { const q = [...pal]; if (k === 'antlers') q[8] = '#e8261c'; paint(m.geometry, q); } }
    this.mat.roughness = o.rough ?? 0.68; this.mat.metalness = o.metal ?? 0; this.scarf.forEach(s => s.color(scarf, fur)); this.outfit = id;
  }
  /** @param st {steer, lateral, drift, grounded, air, vy, speed, hit, glide, boost, idle, cheer, dt} */
  update(dt, st, wind) {
    const { b, w } = this, k = (n, v, r) => (w[n] = damp(w[n], v ? 1 : 0, r, dt)); this.t += dt; const t = this.t;
    k('drift', st.drift && st.grounded, 9); k('air', !st.grounded, st.grounded ? 14 : 10); k('hit', st.hit, st.hit ? 18 : 5); k('glide', st.glide, 6); k('boost', st.boost, 6); k('idle', st.idle, 5); k('cheer', st.cheer, 7); k('fall', st.fall, 5.5); const F = w.fall;
    this.land = damp(this.land, 0, 7, dt); this.lean = damp(this.lean, clamp(st.lateral / 8, -1, 1), 9, dt); this.dir = damp(this.dir ?? 1, st.lateral < -0.6 ? -1 : st.lateral > 0.6 ? 1 : (this.dir ?? 1), 7, dt);
    const L = this.lean, D = w.drift, A = w.air * (1 - w.glide), G = w.glide, B = w.boost, I = w.idle, sp = clamp(st.speed / 30, 0, 1), dr = this.dir;
    const bump = st.grounded ? (Math.sin(t * 23) * 0.012 + Math.sin(t * 37) * 0.007) * sp * 2 : 0, breathe = Math.sin(t * 2.3) * 0.5 + 0.5;
    if (st.spin) this.spinA += dt * 9; else this.spinA = damp(this.spinA % 6.2832, this.spinA % 6.2832 > 3.14 ? 6.2832 : 0, 10, dt); if (this.spinA > 6.28 && !st.spin) this.spinA = 0;
    // whole body + board
    this.tilt.rotation.set(-0.10 * A * clamp(st.vy / 8, -1, 1) - 0.12 * B + w.hit * 0.10 * Math.sin(t * 26), -D * dr * 0.92 - L * 0.24 + this.spinA, -L * 0.20 - D * dr * 0.24 + w.hit * 0.13 * Math.sin(t * 21), 'YXZ'); this.tilt.position.y = bump;
    const bd = this.board.body; bd.rotation.set(A * (0.36 * clamp(st.vy / 6, -0.6, 1)) + 0.14 * B, 0, -L * 0.16 - D * dr * 0.10 + A * 0.1 * Math.sin(t * 9)); bd.position.y = 0.175 + 0.05 * A; this.board.spin(st.speed * dt * (st.grounded ? 1 : 0.6));
    // stance: feet along the deck, hips turned, eyes on the track
    const cr = clamp(0.32 + 0.16 * D + 0.42 * this.land + 0.30 * A * (st.vy < 0 ? 0.6 : 1) + 0.16 * B + 0.12 * sp - 0.22 * I - 0.12 * G - 0.2 * w.cheer, 0.02, 1), yaw = lerp(1.24, 0.0, I * 0.9);
    const R = (n, x, y, z) => { if (b[n]) b[n].rotation.set(x, y, z); }, P = (n, x, y, z) => { const r = this.rest[n].p; b[n].position.set(r.x + x, r.y + y, r.z + z); };
    this.model.rotation.y = Math.PI; P('hips', 0, -cr * 0.30 + bump * 0.7, -0.05 * cr); R('hips', 0.14 * cr + 0.10 * B, yaw, -L * 0.05); R('spine', 0.18 * cr + 0.16 * B - 0.1 * G, -yaw * 0.28 - L * 0.12, -L * 0.13 - D * dr * 0.10); R('chest', 0.08 + 0.10 * cr + 0.012 * breathe - 0.12 * w.hit, -yaw * 0.30 - L * 0.14, -L * 0.12 + 0.05 * Math.sin(t * 1.7) * sp);
    R('head', -0.26 * cr - 0.18 * B + 0.04 * Math.sin(t * 2.1) + 0.3 * w.hit * Math.sin(t * 16), -yaw * 0.36 + L * -0.30 + 0.35 * I * Math.sin(t * 0.6), L * 0.10 + D * dr * 0.12);
    const kn = cr * 1.12, leg = (s, sg) => { R('thigh' + s, -kn * 0.92 - 0.05, sg * 0.12, sg * (0.30 + 0.12 * cr - 0.22 * I)); R('shin' + s, kn * 1.62, 0, 0); R('foot' + s, -kn * 0.72 - 0.15 * cr, 0, -sg * (0.24 - 0.18 * I)); }; leg('L', 1); leg('R', -1);
    if (F > 0.01) { b.hips.position.y -= 0.30 * F; b.hips.rotation.x -= 0.35 * F; for (const [s, g] of [['L', 1], ['R', -1]]) { b['thigh' + s].rotation.x = lerp(b['thigh' + s].rotation.x, -1.35, F); b['thigh' + s].rotation.z = lerp(b['thigh' + s].rotation.z, 0.30 * g, F); b['shin' + s].rotation.x = lerp(b['shin' + s].rotation.x, 0.25, F); b['foot' + s].rotation.x = lerp(b['foot' + s].rotation.x, 0.1, F); } b.head.rotation.z += F * 0.22 * Math.sin(t * 3.2); b.head.rotation.x += F * 0.18; } // sat down in the sand, seeing stars
    this.rider.position.y = Skateboard.TOP * (1 - F); this.board.group.position.z = -1.9 * F; this.board.group.rotation.y = 0.7 * F;
    // arms out for balance, up when airborne, spread wide when gliding
    const fl = Math.sin(t * 3.1) * 0.10 + Math.sin(t * 5.3) * 0.05, up = 0.55 * A + 0.30 * D + 0.18 * sp; const wave = I * smooth(0.55, 0.8, Math.sin(t * 0.45));
    R('armL', -0.12 - 0.3 * B, 0.10 + 0.2 * D, 0.10 + up + fl + 0.55 * G + L * 0.32 - 0.50 * I * (1 - wave) + 1.55 * w.cheer + 1.35 * wave - 0.3 * F); R('foreL', -0.35 - 0.25 * D, -0.35, 0.30 + 0.25 * A + 0.55 * w.cheer + 0.65 * wave + 0.35 * wave * Math.sin(t * 9)); R('handL', 0, 0, 0.2 + fl);
    R('armR', -0.18 + 0.35 * B, -0.10 - 0.3 * D, -0.06 - up + fl - 0.55 * G + L * 0.32 + 0.50 * I - 1.55 * w.cheer); R('foreR', -0.35 - 0.2 * D, 0.35, -0.30 - 0.25 * A - 0.55 * w.cheer); R('handR', 0, 0, -0.2 + fl);
    // soft parts: springs driven by speed, turns and gusts
    const g = wind.gust; this.hat = damp(this.hat ?? 0, clamp(-0.10 - 0.35 * sp - 0.3 * A * Math.sign(-st.vy) - 0.12 * g, -0.9, 0.5), 5, dt); this.hatS = damp(this.hatS ?? 0, -L * 0.45, 4, dt); const wob = 0.05 * Math.sin(t * 6.1) * (0.4 + g * sp);
    R('hat1', this.hat * 0.35 + wob, 0, this.hatS * 0.3); R('hat2', this.hat * 0.5 + wob * 1.6, 0, this.hatS * 0.5); R('hat3', this.hat * 0.35 + wob * 2.4 - 0.2 * A, 0, this.hatS * 0.7); R('beard1', 0.05 * sp + 0.05 * Math.sin(t * 5.2) * sp - 0.1 * A, L * 0.10, -L * 0.14); R('beard2', 0.12 * sp + 0.09 * Math.sin(t * 5.2 - 0.8) * sp - 0.15 * A, L * 0.12, -L * 0.18);
    const bl = (t % 3.7) < 0.13 ? 0.12 : 1 - 0.45 * w.hit; b.eyes.scale.y = damp(b.eyes.scale.y, bl, 40, dt); P('brow', 0, 0.018 * A + 0.02 * w.cheer - 0.012 * w.hit - 0.012 * D, 0);
    this.wings.forEach((m, i) => { m.visible = G > 0.02; m.scale.setScalar(Math.max(0.01, G * 0.82)); m.rotation.set(0.15, (i ? -1 : 1) * 0.25, (i ? -1 : 1) * (0.10 + 0.32 * Math.sin(t * 7))); });
    this.uHurt.value = damp(this.uHurt.value, 0, 5, dt);
  }
  /** Scarf physics runs in world space after the rig has been posed. */
  simulateCloth(dt, vel, wind) {
    this.root.updateMatrixWorld(true); const c = this.b.chest, r = this.r1 || (this.r1 = new THREE.Vector3()), f = this.f1 || (this.f1 = new THREE.Vector3()), s = this.s1 || (this.s1 = new THREE.Vector3()); const W = wind.at(this.root.position.x, this.root.position.z);
    f.set((W.x - vel.x) * 1.6, -9 - vel.y * 0.22 + W.y * 2 + vel.length() * 0.22, (W.z - vel.z) * 1.6).clampLength(0, 46); s.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    this.scarf.forEach((q, i) => { r.set(i ? -0.09 : 0.08, 0.21 - i * 0.03, -0.215).applyMatrix4(c.matrixWorld); q.update(dt, r, s, f); });
  }
  shift(dy, dz) { this.scarf.forEach(s => s.shift(dy, dz)); }
  resetCloth() { this.scarf.forEach(s => { s.fresh = true; }); }
}

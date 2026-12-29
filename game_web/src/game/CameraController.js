import * as THREE from 'three';
import { CAMERA } from '../config.js';
import { clamp, damp, lerp, noise2, smooth } from '../util.js';

/** Damped chase camera with an opening crane shot that pulls down behind Santa. */
export class CameraController {
  constructor(cam) { this.cam = cam; this.cfg = { ...CAMERA }; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.tP = new THREE.Vector3(); this.tL = new THREE.Vector3(); this.shake = 0; this.fov = CAMERA.fov; this.roll = 0; this.intro = 0; this.dip = 0; this.mode = 'chase'; this.t = 0; }
  configure(c) { Object.assign(this.cfg, c); }
  startIntro() { this.intro = this.cfg.introTime; this.snap = true; }
  addShake(v) { this.shake = Math.min(1.2, this.shake + v); }
  addDip(v) { this.dip = Math.min(1.4, this.dip + v); }
  update(dt, path, p, { boost, drift, glide, ground }) {
    const c = this.cfg; this.t += dt; const q = this.intro > 0 ? smooth(1, 0, 1 - this.intro / c.introTime) : 0, sm = c.stiffness * c.sensitivity; this.intro = Math.max(0, this.intro - dt);
    this.lat = damp(this.lat ?? p.lat, p.lat * c.lateralFollow, sm, dt); this.h = damp(this.h ?? 0, p.h * c.jumpFollow + (glide ? 1.0 : 0), 5.5, dt); this.dip = damp(this.dip, 0, 2.6, dt); this.bst = damp(this.bst ?? 0, boost ? 1 : 0, 3, dt);
    const dist = c.distance + 0.9 * this.bst - 0.6 * this.dip + c.introDistance * q * q, hgt = c.height + this.h - 0.55 * this.bst - 0.95 * this.dip + c.introHeight * q, back = p.s - dist;
    // the lens pulls down and closer on drops, boosts and at the start of every run
    path.place(back, this.lat * lerp(1, 0.4, q) + 6 * q, 0, this.tP); const floor = Math.max(path.ground(back, clamp(this.lat, -7, 7)), 0); path.place(p.s, this.lat, 0, this.tL); const yHere = this.tL.y; this.tP.y = Math.max(this.tP.y + floor + 1.2, lerp(this.tP.y, yHere + 0.9, 0.55) + hgt);
    path.place(p.s + c.lookAhead + 6 * q, lerp(this.lat, p.lat, 0.5) * 0.8, c.lookHeight + this.h * 0.75 - 0.25 * this.dip, this.tL); if (q > 0) { path.place(p.s + 2, 0, 1.2, this.look0 ||= new THREE.Vector3()); this.tL.lerp(this.look0, q * 0.65); }
    if (this.snap) { this.pos.copy(this.tP); this.look.copy(this.tL); this.snap = false; } this.pos.copy(this.tP); this.look.x = damp(this.look.x, this.tL.x, 12, dt); this.look.y = damp(this.look.y, this.tL.y, 12, dt); this.look.z = this.tL.z;
    this.shake = damp(this.shake, 0, 5.2, dt); const s = this.shake * this.shake, n = (a, f) => noise2(this.t * f, a) * s, rumble = 0.018 * this.bst;
    this.cam.position.copy(this.pos); this.cam.position.x += n(1, 17) * 0.55 + rumble * noise2(this.t * 31, 5); this.cam.position.y += n(9, 19) * 0.45 + rumble * noise2(this.t * 33, 8); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.look);
    this.roll = damp(this.roll, -p.vLat * 0.0065 - (drift ? Math.sign(p.vLat) * 0.03 : 0), 6, dt); this.cam.rotateZ(this.roll + n(4, 15) * 0.07);
    const f = lerp(c.fov, c.boostFov, this.bst) + 3.5 * clamp((p.speed - 12) / 18, 0, 1) + 3 * this.dip - 8 * q; this.fov = damp(this.fov, f, 6, dt); if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
  shift(dy, dz) { for (const v of [this.pos, this.look, this.cam.position]) { v.y += dy; v.z += dz; } }
}
export { smooth };

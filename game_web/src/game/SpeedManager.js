import { SPEED } from '../config.js';
import { curveAt, damp } from '../util.js';

/** Speed only ever glides towards its target; nothing sets it in one step. */
export class SpeedManager {
  reset() { this.v = SPEED.start * 0.55; this.boost = 0; this.kick = 0; this.drag = 1; }
  cruise(distance) { return Math.min(SPEED.max, curveAt(SPEED.curve, distance)); }
  hit() { this.drag = SPEED.hitScale; }
  addKick(v) { this.kick = Math.max(this.kick, v); }
  update(dt, distance, slope, { rocket, driftScale }) {
    this.boost = damp(this.boost, rocket ? SPEED.rocket : 0, rocket ? 5 : 2.2, dt); this.kick = damp(this.kick, 0, 1.3, dt); this.drag = damp(this.drag, 1, 0.9, dt);
    const target = this.cruise(distance) * this.drag * driftScale * (1 + (-slope - 0.135) * 0.35); // steeper pitches run a touch faster
    this.v = damp(this.v, target, this.v < target ? SPEED.approach * 1.9 : 3.2, dt); return this.v + this.boost + this.kick;
  }
}

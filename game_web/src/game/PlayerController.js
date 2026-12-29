import { DRIFT } from '../config.js';
import { clamp, lerp } from '../util.js';

/** Turns raw input into intent and owns the drift meter. */
export class PlayerController {
  reset() { this.drift = 0; this.drifting = false; this.driftTotal = 0; this.longest = 0; }
  get multiplier() { return this.drifting ? lerp(1, DRIFT.maxMultiplier, clamp(this.drift / DRIFT.fullMeter, 0, 1)) : 1; }
  update(dt, input, grounded, on) {
    const want = input.drift && grounded;
    if (want && !this.drifting) { this.drifting = true; this.drift = 0; on.start(); }
    if (this.drifting) { if (input.drift) { if (grounded) { this.drift += dt * (0.45 + 0.75 * Math.min(1, Math.abs(input.steer) + 0.25)); this.driftTotal += dt; this.longest = Math.max(this.longest, this.drift); } } else { this.drifting = false; on.end(this.drift, this.drift > DRIFT.minForBoost ? DRIFT.releaseBoost * clamp(this.drift / DRIFT.fullMeter, 0.4, 1) : 0); } }
    return this.drifting && grounded;
  }
}

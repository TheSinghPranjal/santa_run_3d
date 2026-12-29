import { PLAYER, POWERS, DRIFT } from '../config.js';
import { clamp, damp, lerp } from '../util.js';

export const JumpState = { GROUNDED: 'grounded', JUMPING: 'jumping', AIRBORNE: 'airborne', LANDING: 'landing' };

/** Sideways motion plus the jump state machine: grounded -> jumping -> airborne -> landing. */
export class PhysicsManager {
  reset() { Object.assign(this, { lat: 0, vLat: 0, h: 0, vy: 0, state: JumpState.GROUNDED, stateT: 0, buffer: 0, coyote: 0, slip: 0, groundH: 0, airT: 0 }); }
  get grounded() { return this.state === JumpState.GROUNDED || this.state === JumpState.LANDING; }
  #set(s) { this.state = s; this.stateT = 0; }
  requestJump() { this.buffer = PLAYER.jumpBuffer; }
  launch(v) { this.vy = v; this.#set(JumpState.JUMPING); this.airT = 0; }
  update(dt, input, { half, ramp, superJump, glide, drift, curvature, speed }, on) {
    this.stateT += dt; this.buffer -= dt; this.slip = Math.max(0, this.slip - dt); this.coyote = this.grounded ? PLAYER.coyoteTime : this.coyote - dt;
    // steering: accelerate towards the asked-for sideways speed, bleed off by friction
    const air = this.grounded ? 1 : PLAYER.airControl, grip = this.slip > 0 ? 0.22 : 1, want = input * PLAYER.steerSpeed * (drift ? DRIFT.steerBoost : 1) * air;
    const a = PLAYER.steerAccel * (drift ? DRIFT.accelBoost : 1) * grip * air; this.vLat += clamp(want - this.vLat, -a * dt, a * dt); if (Math.abs(input) < 0.04) this.vLat = damp(this.vLat, 0, PLAYER.steerFriction * grip, dt);
    if (this.slip > 0) this.vLat += Math.sin(this.slip * 19) * 9 * dt;
    if (!drift) this.vLat -= clamp(curvature * speed * speed * 0.10, -1.4, 1.4) * dt;       // a hint of pull through bends
    this.lat += this.vLat * dt; const lim = half - 0.42; if (Math.abs(this.lat) > lim) { const s = Math.sign(this.lat); this.lat = lerp(this.lat, s * lim, 1 - Math.exp(-dt * 30)); if (Math.abs(this.lat) > lim + 0.25) this.lat = s * (lim + 0.25); if (this.vLat * s > 0) this.vLat *= Math.exp(-dt * 26); on.edge?.(s); }
    // vertical
    const floor = ramp ? ramp.h : 0;
    if (glide) { this.vy = damp(this.vy, (POWERS.wings.height - this.h) * 3.2, 7, dt); this.h += this.vy * dt; if (this.grounded) this.#set(JumpState.AIRBORNE); this.groundH = floor; this.airT += dt; this.buffer = 0; return; }
    if (this.grounded) {
      const drop = this.groundH - floor; if (drop > 0.25) { this.launch(10.4); on.jump?.('ramp'); }          // rode off the lip of a mound
      else { this.h = damp(this.h, floor, 40, dt); if (floor > 0) this.h = floor; this.vy = 0; }
    }
    if (this.buffer > 0 && (this.grounded || this.coyote > 0) && this.state !== JumpState.JUMPING) { this.buffer = 0; this.coyote = 0; this.launch(PLAYER.jumpVelocity * (superJump ? Math.sqrt(POWERS.superJump.jump) * 1.12 : 1) + (floor > 0.2 ? 1.6 : 0)); on.jump?.(superJump ? 'super' : 'jump'); }
    if (!this.grounded) {
      this.airT += dt; const g = PLAYER.gravity * (superJump ? 0.78 : 1); this.vy -= g * dt; this.h += this.vy * dt; if (this.state === JumpState.JUMPING && this.vy < PLAYER.jumpVelocity * 0.35) this.#set(JumpState.AIRBORNE);
      if (this.h <= floor && this.vy <= 0) { const impact = -this.vy; this.h = floor; this.vy = 0; this.#set(JumpState.LANDING); on.land?.(impact, this.airT); this.airT = 0; }
    } else if (this.state === JumpState.LANDING && this.stateT > PLAYER.landingTime) this.#set(JumpState.GROUNDED);
    this.groundH = floor;
  }
}

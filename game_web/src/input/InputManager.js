import { PLAYER } from '../config.js';
import { clamp, damp } from '../util.js';

/**
 * One normalised steering value (−1..+1) from fingers, tilt or keys.
 * Flutter sends touches and gyro through the bridge; when the page runs on its
 * own (browser preview) it listens to pointer and keyboard events directly.
 */
export class InputManager {
  constructor() { this.mode = 'finger'; this.sens = 1; this.gyro = 0; this.reset(); this.keys = {}; }
  reset() { this.steer = 0; this.target = 0; this.drift = false; this.jump = false; this.finger = null; }
  setMode(m) { this.mode = m === 'gyro' ? 'gyro' : 'finger'; this.target = 0; this.gyro = 0; }
  /** Finger position in screen widths. Steering aims Santa at where the finger dragged him. */
  dragStart(x, lat) { this.finger = { x, lat, want: lat }; }
  dragMove(x) { if (this.finger) this.finger.want = this.finger.lat + (x - this.finger.x) * PLAYER.dragGain * 5 * this.sens; }
  dragEnd() { this.finger = null; this.target = 0; }
  update(dt, lat, half) {
    const k = (this.keys.ArrowRight || this.keys.KeyD ? 1 : 0) - (this.keys.ArrowLeft || this.keys.KeyA ? 1 : 0); let t = 0;
    if (k) t = k; else if (this.mode === 'gyro') t = clamp(this.gyro * this.sens, -1, 1); else if (this.finger) { const f = this.finger; f.want = clamp(f.want, -half, half); const e = f.want - lat; t = clamp(e * 1.15, -1, 1); if (Math.abs(e) < 0.05) t = 0; }
    this.steer = damp(this.steer, t, this.mode === 'gyro' ? 14 : 22, dt); return this.steer;
  }
  /** Direct browser input, only used outside the Flutter app. */
  attachBrowser(el, game) {
    let id = null, x0 = 0, y0 = 0, t0 = 0, moved = false; const X = e => e.clientX / el.clientWidth;
    el.addEventListener('pointerdown', e => { if (id !== null) { game.jump(); return; } id = e.pointerId; x0 = X(e); y0 = e.clientY; t0 = performance.now(); moved = false; this.dragStart(x0, game.physics.lat); });
    addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (Math.abs(X(e) - x0) > 0.025) moved = true; this.dragMove(X(e)); });
    const up = e => { if (e.pointerId !== id) return; id = null; if (!moved && performance.now() - t0 < 260 || y0 - e.clientY > 60 && performance.now() - t0 < 350) game.jump(); this.dragEnd(); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('keydown', e => { if (e.repeat) return; this.keys[e.code] = true; if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { game.jump(); e.preventDefault(); } if (['ShiftLeft', 'ShiftRight', 'ArrowDown', 'KeyS'].includes(e.code)) { game.setDrift(true); e.preventDefault(); } if (e.code === 'KeyE' || e.code === 'Enter') game.activatePower(); if (e.code === 'Escape' || e.code === 'KeyP') game.togglePause(); });
    addEventListener('keyup', e => { this.keys[e.code] = false; if (['ShiftLeft', 'ShiftRight', 'ArrowDown', 'KeyS'].includes(e.code)) game.setDrift(false); });
  }
}

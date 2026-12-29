import { Vector3 } from 'three';
import { noise2, damp } from '../util.js';

/**
 * One wind field shared by everything that moves: trees and grass (through
 * shader uniforms), the scarf and hat (through forces), mist, spray and snow.
 * Gust fronts travel across the mountain, so you see a gust cross the grass
 * before it reaches Santa's scarf.
 */
export class WindSimulation {
  constructor(U) { this.U = U; this.t = 0; this.dir = new Vector3(-0.86, 0, 0.5).normalize(); this.base = 1; this.gust = 0; this.v = new Vector3(); this.phase = 0; }
  update(dt) {
    this.t += dt;
    const veer = 0.5 * noise2(this.t * 0.05, 3.1), a = 2.62 + veer;
    this.dir.set(Math.cos(a), 0, Math.sin(a));
    this.base = damp(this.base, 1 + 0.5 * noise2(this.t * 0.11, 8), 1, dt);
    this.phase += dt * (5.5 + 2 * this.base);              // how far the gust pattern has blown
    this.gust = this.strengthAt(0, 0);
    this.U.uWind.value.set(this.dir.x, this.dir.z, this.base, this.phase);
  }
  /** Same formula as `gustAt` in the vertex shaders. */
  strengthAt(x, z) {
    const d = x * this.dir.x + z * this.dir.z - this.phase, c = x * -this.dir.z + z * this.dir.x;
    return this.base * (0.55 + 0.45 * Math.sin(d * 0.16 + Math.sin(c * 0.07) * 1.6) * (0.65 + 0.35 * Math.sin(d * 0.043 + c * 0.031)));
  }
  at(x, z, out = this.v) { const g = this.strengthAt(x, z) * 3.4; return out.set(this.dir.x * g, 0.25 * Math.sin(this.t * 1.7) * this.base, this.dir.z * g); }
}
export const WIND_GLSL = /* glsl */`
uniform vec4 uWind; uniform float uTime;
float gustAt(vec2 p){ float d=dot(p,uWind.xy)-uWind.w, c=dot(p,vec2(-uWind.y,uWind.x));
  return uWind.z*(0.55+0.45*sin(d*0.16+sin(c*0.07)*1.6)*(0.65+0.35*sin(d*0.043+c*0.031))); }`;

import { Frustum, Matrix4, Vector3 } from 'three';
import { SHADOW } from '../config.js';

const BINS = 48, BANDS = 44, BAND = 10;      // view split into 48 vertical strips and 10 m distance bands

/**
 * Decides what is worth drawing.
 *  - Frustum culling: every instance is tested on its own, not chunk by chunk.
 *  - Occlusion culling: a small horizon map, built from the terrain, tells
 *    whether a hill nearer to the camera hides an object completely. It only
 *    uses the lowest point of each ground cell, so it never hides too much.
 *  - Shadow culling: only things that can throw a shadow near Santa go into
 *    the shadow map.
 */
export class Culler {
  constructor() { this.ready = false; this.eye = new Vector3(); this.f = new Frustum(); this.m = new Matrix4(); this.dir = new Vector3(); this.target = new Vector3(); this.lx = new Vector3(); this.ly = new Vector3(); this.lz = new Vector3(); this.H = new Float32Array(BINS * BANDS).fill(-1e9); this.frame = 0; }
  /** @param grounds iterable of {position, cells} from TerrainGenerator */
  update(camera, target, sunDir, grounds) {
    this.eye.setFromMatrixPosition(camera.matrixWorld); this.f.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); [this.pr, this.pl] = this.f.planes; this.pn = this.f.planes[5];
    this.target.copy(target); this.lz.copy(sunDir); this.lx.set(0, 1, 0).cross(this.lz).normalize(); this.ly.crossVectors(this.lz, this.lx);
    camera.getWorldDirection(this.dir); const l = Math.hypot(this.dir.x, this.dir.z) || 1; this.fx = this.dir.x / l; this.fz = this.dir.z / l; this.T = Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 1.25 + 0.05;
    if (!this.ready || this.frame++ % 3 === 0) this.#horizon(grounds); this.ready = true;
  }
  /** Side and near planes only, so the same answer also serves the mirrored view in the river. */
  inView(x, y, z, r) {
    if (!this.ready) return true; const { pr, pl, pn } = this;
    return pr.normal.x * x + pr.normal.y * y + pr.normal.z * z + pr.constant > -r && pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant > -r && pn.normal.x * x + pn.normal.y * y + pn.normal.z * z + pn.constant > -r;
  }
  inShadow(x, y, z, r) {
    if (!this.ready) return false; const t = this.target, a = x - t.x, b = y - t.y, c = z - t.z, { lx, ly } = this; if (-c > SHADOW.ahead + r) return false;
    const u = a * lx.x + b * lx.y + c * lx.z; if (u < SHADOW.left - r || u > SHADOW.right + r) return false; const v = a * ly.x + b * ly.y + c * ly.z; return v > SHADOW.bottom - r && v < SHADOW.top + r;
  }
  /** True when hills in front hide the whole sphere. */
  occluded(x, y, z, r) {
    const dx = x - this.eye.x, dz = z - this.eye.z, F = dx * this.fx + dz * this.fz, near = F - r; if (!this.ready || near < BAND * 2) return false;
    const L = dz * this.fx - dx * this.fz, lo = Math.min((L - r) / near, (L - r) / (F + r)), hi = Math.max((L + r) / near, (L + r) / (F + r)), rise = y + r + 0.3 - this.eye.y, top = rise > 0 ? rise / near : rise / (F + r), k = BINS / (2 * this.T);
    const a = Math.max(0, Math.floor((lo + this.T) * k)), b = Math.min(BINS - 1, Math.floor((hi + this.T) * k)), row = Math.min(BANDS - 1, Math.floor(near / BAND)) * BINS; if (a > b) return false;
    for (let i = a; i <= b; i++) if (this.H[row + i] < top) return false; return true;
  }
  #horizon(grounds) {
    const { H, eye, fx, fz, T } = this, k = BINS / (2 * T); H.fill(-1e9);
    for (const { position: p, cells } of grounds) {
      if (!cells) continue; const ox = p.x - eye.x, oy = p.y - eye.y, oz = p.z - eye.z;
      for (let c = 0; c < cells.length; c += 9) {                     // four corners (x, z) and the lowest height
        let u0 = 1e9, u1 = -1e9, f0 = 1e9, f1 = -1e9;
        for (let q = c; q < c + 8; q += 2) { const dx = cells[q] + ox, dz = cells[q + 1] + oz, f = dx * fx + dz * fz; if (f < f0) f0 = f; if (f > f1) f1 = f; if (f < 2) break; const u = (dz * fx - dx * fz) / f; if (u < u0) u0 = u; if (u > u1) u1 = u; }
        if (f0 < 2) continue; const band = Math.ceil(f1 / BAND); if (band >= BANDS) continue; const a = Math.max(0, Math.ceil((u0 + T) * k)), b = Math.min(BINS - 1, Math.floor((u1 + T) * k) - 1); if (a > b) continue;
        const rise = cells[c + 8] + oy, s = rise > 0 ? rise / f1 : rise / f0, row = band * BINS; for (let i = a; i <= b; i++) if (s > H[row + i]) H[row + i] = s;
      }
    }
    for (let i = BINS; i < H.length; i++) if (H[i - BINS] > H[i]) H[i] = H[i - BINS];
  }
}

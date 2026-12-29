import { Vector3 } from 'three';
import { Batch } from '../rendering/Batch.js';

const c = new Vector3(), CAST = 16, FLAT = 8;

/**
 * Every copy of one kind of scenery. Positions are stored per chunk slot and
 * rewritten when a chunk is recycled, so nothing is allocated during play. Each
 * frame the copies are culled one by one and sorted into a detail level:
 * full model -> simple model -> flat impostor -> nothing. Each level is one batch.
 */
export class InstancePool {
  /** @param geos detail levels, best first. `at` = metres where the next level starts. `far` = metres where drawing stops. */
  constructor(geos, mat, perChunk, chunks, { depth = null, cast = true, receive = true, at = [], far = 1e9, cell = null } = {}) {
    this.geos = geos; this.per = perChunk; this.cast = cast; this.at = at; this.far = far; this.cell = cell; this.dirty = true; this.used = new Int32Array(chunks); const s = geos[0].boundingSphere; this.c = s.center; this.r = s.radius;
    this.M = Array.from({ length: chunks }, () => new Float32Array(perChunk * 16)); this.S = Array.from({ length: chunks }, () => new Float32Array(perChunk * 4)); this.cls = Array.from({ length: chunks }, () => new Uint8Array(perChunk));
    this.lods = geos.map(g => new Batch(g, mat, perChunk * chunks, { depth, receive })); this.meshes = this.lods.map(b => b.mesh);
  }
  begin(slot) { this.slot = slot; this.used[slot] = 0; this.dirty = true; }
  push(matrix) { const k = this.used[this.slot]; if (k >= this.per) return; matrix.toArray(this.M[this.slot], k * 16); c.copy(this.c).applyMatrix4(matrix); const s = this.S[this.slot]; s[k * 4] = c.x; s[k * 4 + 1] = c.y; s[k * 4 + 2] = c.z; s[k * 4 + 3] = this.r * matrix.getMaxScaleOnAxis(); this.used[this.slot] = k + 1; this.dirty = true; }
  /** Pick a level for each copy; refill the batches only if something changed. Returns true when it did. */
  cull(view, detail, shadows) {
    const { eye } = view, top = this.geos.length - 1, d1 = this.at.length ? (this.at[0] * detail) ** 2 : 1e12, d2 = this.at.length > 1 ? (this.at[1] * detail) ** 2 : 1e12, far = this.cell || this.far > 1e8 ? 1e12 : (this.far * Math.min(1.25, detail)) ** 2, cast = this.cast && shadows; let dirty = this.dirty;
    for (let k = 0; k < this.used.length; k++) {
      const S = this.S[k], C = this.cls[k];
      for (let i = 0, n = this.used[k]; i < n; i++) {
        const o = i * 4, x = S[o], y = S[o + 1], z = S[o + 2], r = S[o + 3], d = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2; let v = 0;
        if (d < far) { const s = cast && view.inShadow(x, y, z, r); if (s || (view.inView(x, y, z, r) && !view.occluded(x, y, z, r))) { const l = d < d1 ? 0 : d < d2 ? 1 : 2; v = (l > top && this.cell ? FLAT : Math.min(l, top) + 1) | (s ? CAST : 0); } }
        if (C[i] !== v) { C[i] = v; dirty = true; }
      }
    }
    if (!dirty) return false; this.dirty = false; for (const b of this.lods) b.begin();
    for (let k = 0; k < this.used.length; k++) { const C = this.cls[k], M = this.M[k]; for (let i = 0, n = this.used[k]; i < n; i++) { const l = C[i] & 15; if (l && l !== FLAT) this.lods[l - 1].push(M, i * 16, C[i] >= CAST); } }
    for (const b of this.lods) b.end(); return true;
  }
  /** Hand the far copies to the shared impostor batch. */
  flatten(imp) { for (let k = 0; k < this.used.length; k++) { const C = this.cls[k], M = this.M[k]; for (let i = 0, n = this.used[k]; i < n; i++) if ((C[i] & 15) === FLAT) imp.push(M, i * 16, this.cell); } }
  shift(dy, dz) { for (let k = 0; k < this.used.length; k++) { const M = this.M[k], S = this.S[k]; for (let i = 0, n = this.used[k]; i < n; i++) { M[i * 16 + 13] += dy; M[i * 16 + 14] += dz; S[i * 4 + 1] += dy; S[i * 4 + 2] += dz; } } this.dirty = true; }
  dispose() { for (const b of this.lods) b.dispose(); for (const g of this.geos) g.dispose(); }
}

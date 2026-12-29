import * as THREE from 'three';

function shadowOnly() { this.count = this.userData.batch.casters; }
function everything() { this.count = this.userData.batch.n; }

/**
 * One draw call for every copy of a model. The list is refilled with whatever
 * survived culling. Shadow casters are kept at the front, so the shadow pass
 * draws just those and skips the rest.
 */
export class Batch {
  constructor(geo, mat, max, { depth = null, receive = true } = {}) {
    this.max = max; this.n = 0; this.casters = 0; const m = this.mesh = new THREE.InstancedMesh(geo, mat, max); m.userData.batch = this; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = receive; m.count = 0; m.visible = false; if (depth) m.customDepthMaterial = depth; m.onBeforeShadow = shadowOnly; m.onAfterShadow = everything; this.a = m.instanceMatrix.array;
  }
  begin() { this.n = 0; this.casters = 0; }
  push(src, o = 0, cast = false) {
    if (this.n >= this.max) return; const a = this.a; let to = this.n * 16;
    if (cast) { const c = this.casters++ * 16; if (c !== to) a.copyWithin(to, c, c + 16); to = c; }
    for (let i = 0; i < 16; i++) a[to + i] = src[o + i]; this.n++;
  }
  end() { const m = this.mesh, b = m.instanceMatrix; m.count = this.n; m.visible = this.n > 0; m.castShadow = this.casters > 0; if (this.n) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 16); b.needsUpdate = true; } }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}

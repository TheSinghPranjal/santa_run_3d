import { PLAYER } from '../config.js';

/**
 * Cheap swept box tests in path space (distance, offset, height). No mesh
 * intersection ever happens, so cost stays flat however detailed the art is.
 */
export class CollisionManager {
  /** Returns the first obstacle hit this frame, or null. Near misses are reported for the combo. */
  test(active, p, onEffect, onNear) {
    let hit = null;
    for (const o of active) {
      if (o.hit || o.pop) continue; const d = o.def, k = o.type === 'cluster' ? o.scale : 1, reach = d.hs + PLAYER.halfLength;
      if (p.s + reach < o.s || p.prevS - reach > o.s) { if (!o.passed && p.prevS - reach > o.s) { o.passed = true; const m = Math.abs(p.lat - o.lat) - d.hl; if (!d.effect && m < 1.0 && m > 0) onNear?.(o); } continue; }
      if (Math.abs(p.lat - o.lat) > d.hl * k + PLAYER.halfWidth * (p.drift ? 0.8 : 1)) continue;
      if (d.effect) { if (d.effect !== 'gap' || p.h < 0.12) { const inside = Math.abs(p.s - o.s) < d.hs; if (inside) { if (d.effect === 'gap') { o.hit = true; hit ||= o; } else onEffect(o, d.effect); } } continue; }
      const low = o.type === 'branch' ? o.h : 0; if (p.h > low + d.hh * 0.92 || p.h + PLAYER.height < low) continue;
      o.hit = true; hit ||= o;
    }
    return hit;
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { TrackPath } from '../src/game/TrackPath.js';
import { SpeedManager } from '../src/game/SpeedManager.js';
import { PhysicsManager, JumpState } from '../src/game/PhysicsManager.js';
import { PowerUpManager } from '../src/game/PowerUpManager.js';
import { Bridge } from '../src/bridge/Bridge.js';
import { SPEED, WORLD } from '../src/config.js';
import { BoxGeometry, DataTexture, MeshBasicMaterial, PerspectiveCamera, Vector3, Color, Matrix4 } from 'three';
import { Culler } from '../src/rendering/Culler.js';
import { Batch } from '../src/rendering/Batch.js';
import { InstancePool } from '../src/environment/InstancePool.js';
import { Particles } from '../src/game/EffectManager.js';

test('the mountain has no seams and always heads downhill', () => {
  for (const seed of [1, 42, 9001]) {
    const p = new TrackPath(seed);
    for (let s = 0; s < 6000; s += 0.5) { assert.ok(Math.abs(p.cy(s + 0.5) - p.cy(s)) < 0.2); assert.ok(p.half(s) > 3.5); for (const lat of [-12, -3, 0, 3, 9]) assert.ok(Math.abs(p.ground(s + 0.01, lat, true) - p.ground(s, lat, true)) < 0.05, `step at ${s},${lat}`); }
    for (let i = 1; i < 60; i++) for (const lat of [-20, 0, 15]) assert.ok(Math.abs(p.ground(i * WORLD.chunkLength - 1e-6, lat) - p.ground(i * WORLD.chunkLength + 1e-6, lat)) < 1e-3, 'chunk seam');
    assert.ok(p.cy(20000) < -2400);
  }
});
test('speed rises gradually and never jumps', () => {
  const m = new SpeedManager(); m.reset(); let d = 0, last = 0, dt = 1 / 60;
  for (let i = 0; i < 60 * 900; i++) { const v = m.update(dt, d, -0.135, { rocket: false, driftScale: 1 }); if (i > 60) assert.ok(Math.abs(v - last) < 0.1); last = v; d += v * dt; }
  assert.ok(last > 25 && last <= SPEED.max + 0.5); assert.ok(m.cruise(0) === 12 && m.cruise(500) < 14);
});
test('jump runs grounded, jumping, airborne, landing, grounded, and steers in the air', () => {
  const p = new PhysicsManager(); p.reset(); const seen = [], env = { half: 5, ramp: null, superJump: false, glide: false, drift: false, curvature: 0, speed: 15 }, on = {}; p.requestJump(); let top = 0;
  for (let i = 0; i < 90; i++) { p.update(1 / 60, 1, env, on); if (seen.at(-1) !== p.state) seen.push(p.state); top = Math.max(top, p.h); }
  assert.deepEqual(seen, [JumpState.JUMPING, JumpState.AIRBORNE, JumpState.LANDING, JumpState.GROUNDED]); assert.ok(top > 1.2 && top < 2); assert.ok(p.lat > 2); for (let i = 0; i < 200; i++) p.update(1 / 60, 1, env, on); assert.ok(p.lat <= 5);
});
test('powers expire, stack and are stored', () => {
  const log = [], m = new PowerUpManager({ slot: i => log.push(['slot', i]), start: i => log.push(['start', i]), warn() {}, end: i => log.push(['end', i]) }); m.setLevels({ shield: 4 }); m.collect('magnet'); assert.ok(!m.has('magnet')); m.collect('shield'); assert.ok(m.has('magnet')); m.update(1); m.use(); assert.ok(m.absorb() && m.absorb() && m.has('shield') && m.absorb() && !m.has('shield')); for (let i = 0; i < 200; i++) m.update(0.1); assert.ok(!m.has('magnet'));
});
test('bridge rejects other versions and batches counters', () => {
  const b = new Bridge(), out = []; b.listener = m => out.push(m); let hit = 0; b.on('jump', () => hit++); b.receive('{"v":1,"type":"jump"}'); b.receive('{"v":3,"type":"jump"}'); b.receive('oops'); assert.equal(hit, 1); assert.deepEqual(out.map(m => m.data.code), ['version', 'bad_json']); for (let i = 0; i < 5; i++) b.add('coinCollected', 'count', 1); b.flush(1e9); assert.equal(out.at(-1).data.count, 5);
});

const camera = () => { const c = new PerspectiveCamera(64, 0.46, 0.15, 2800); c.position.set(0, 3, 0); c.lookAt(0, 3, -10); c.updateMatrixWorld(); return c; };
test('culling keeps what is in view, and only a hill in front can hide something', () => {
  const v = new Culler(), hill = { position: new Vector3(), cells: new Float32Array([-30, -50, 30, -50, -30, -58, 30, -58, 8]) }, low = { position: new Vector3(), cells: new Float32Array([-30, -50, 30, -50, -30, -58, 30, -58, 0]) }, sun = new Vector3(0.1, 0.4, -0.9).normalize();
  v.update(camera(), new Vector3(0, 0, -9), sun, [hill]);
  assert.ok(v.inView(0, 3, -30, 1) && !v.inView(60, 3, -30, 1) && !v.inView(0, 3, 30, 1));
  assert.ok(v.occluded(0, 2, -90, 1), 'low object behind the hill'); assert.ok(!v.occluded(0, 30, -90, 2), 'tall object shows above it'); assert.ok(!v.occluded(0, 2, -40, 1), 'object in front of it');
  const w = new Culler(); w.update(camera(), new Vector3(0, 0, -9), sun, [low]); assert.ok(!w.occluded(0, 2.5, -70, 1), 'flat ground hides nothing above it');
  assert.ok(v.inShadow(0, 1, -12, 1) && !v.inShadow(0, 1, -120, 1));
});
test('a batch keeps shadow casters in front and never overflows', () => {
  const b = new Batch(new BoxGeometry(), new MeshBasicMaterial(), 4), m = x => new Matrix4().makeTranslation(x, 0, 0).elements; b.begin(); b.push(m(1)); b.push(m(2), 0, true); b.push(m(3)); b.push(m(4), 0, true); b.push(m(5)); b.end();
  const x = [0, 1, 2, 3].map(i => b.a[i * 16 + 12]); assert.deepEqual(x.slice(0, 2), [2, 4]); assert.deepEqual([...x].sort(), [1, 2, 3, 4]); assert.equal(b.mesh.count, 4); b.mesh.onBeforeShadow(); assert.equal(b.mesh.count, 2); b.mesh.onAfterShadow(); assert.equal(b.mesh.count, 4);
});
test('scenery moves through its detail levels with distance', () => {
  const g = () => { const q = new BoxGeometry(); q.computeBoundingSphere(); return q; }, p = new InstancePool([g(), g()], new MeshBasicMaterial(), 4, 1, { at: [30, 80], cell: { i: 0, half: 1, cy: 0 } }), v = new Culler(), flat = []; v.update(camera(), new Vector3(0, 0, -9), new Vector3(0, 0.4, -0.9).normalize(), []);
  p.begin(0); for (const z of [-10, -50, -200]) p.push(new Matrix4().makeTranslation(0, 2, z)); assert.ok(p.cull(v, 1, true)); p.flatten({ push: (M, o) => flat.push(M[o + 14]) }); assert.deepEqual([p.lods[0].n, p.lods[1].n, flat], [1, 1, [-200]]); assert.ok(!p.cull(v, 1, true), 'nothing moved, so nothing is uploaded'); p.shift(0, 5); assert.ok(p.cull(v, 1, true));
});
test('particles are pooled: capped, packed and returned', () => {
  const p = new Particles({}, new DataTexture(), 10, false), o = life => ({ c: new Color(1, 1, 1), s0: 1, life }), wind = { v: new Vector3() }; for (let i = 0; i < 25; i++) p.add(i, 0, 0, 0, 0, 0, o(i % 2 ? 1 : 0.05)); assert.equal(p.live, 10); p.update(0.1, wind, 0); assert.ok(p.live > 0 && p.live < 10); assert.equal(p.geo.drawRange.count, p.live); for (let i = 0; i < p.live; i++) assert.ok(p.l[i * 6] > 0); p.update(2, wind, 0); assert.equal(p.live, 0);
});

import * as THREE from 'three';
import { PLAYER, WORLDS, QUALITY, WORLD, CAMERA, DRIFT, POWERS, GIFTS } from '../config.js';
import { clamp, damp, lerp, smooth, hash } from '../util.js';
import { TrackPath } from './TrackPath.js';
import { ChunkManager } from './ChunkManager.js';
import { ObstacleManager } from './ObstacleManager.js';
import { CollectibleManager } from './CollectibleManager.js';
import { CollisionManager } from './CollisionManager.js';
import { PowerUpManager } from './PowerUpManager.js';
import { SpeedManager } from './SpeedManager.js';
import { PhysicsManager } from './PhysicsManager.js';
import { PlayerController } from './PlayerController.js';
import { CameraController } from './CameraController.js';
import { EffectManager } from './EffectManager.js';
import { GameState, newRun } from './GameState.js';
import { ObstacleModels } from '../entities/ObstacleModels.js';
import { Santa } from '../entities/Santa.js';
import { Sky } from '../environment/Sky.js';
import { Water } from '../environment/Water.js';
import { WindSimulation } from '../environment/WindSimulation.js';
import { PostPipeline } from '../rendering/PostPipeline.js';
import { makeUniforms, makePropMaterial } from '../rendering/materials.js';
import { makeSurfaces, makeWater, makePlants, makeSprites } from '../rendering/textures.js';
import { Culler } from '../rendering/Culler.js';
import { InputManager } from '../input/InputManager.js';
import { AudioEngine } from '../audio/AudioEngine.js';

/** Owns the loop and wires the systems together. No UI code lives here. */
export class GameManager {
  constructor(canvas, bridge, opts = {}) {
    this.canvas = canvas; this.bridge = bridge; this.state = GameState.LOADING; this.tier = opts.quality || 'high'; this.auto = opts.auto ?? true; this.quality = QUALITY[this.tier]; this.dprCap = 1; this.input = new InputManager(); this.audio = new AudioEngine(); this.time = 0; this.fade = 0; this.hurt = 0; this.scale = 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, preserveDrawingBuffer: !!opts.capture }); this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 9 / 16, 0.15, 2800); this.cam = new CameraController(this.camera); this.path = new TrackPath(1);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.stopLoop(); bridge.send('contextLost'); }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.post.resize(this.post.w, this.post.h); this.env = null; this.applyWorld(this.worldId); bridge.send('contextRestored'); this.startLoop(); });
  }
  async load(onProgress = () => {}) {
    const step = async (p, f) => { const r = await f(); onProgress(p); await new Promise(q => setTimeout(q, 0)); return r; }, U = this.U = makeUniforms(), hi = this.tier !== 'low'; this.wind = new WindSimulation(U);
    const tex = this.tex = {}; Object.assign(tex, await step(0.25, () => makeSurfaces(hi ? 512 : 256))); tex.water = await step(0.35, () => makeWater(256)); tex.plants = await step(0.45, () => makePlants(hi ? 1024 : 512)); tex.sprites = makeSprites(hi ? 128 : 64);
    this.propMat = makePropMaterial(U); this.sky = new Sky(U, tex.water); this.scene.add(this.sky.group); this.water = new Water(U, tex.water, this.quality);
    this.sun = new THREE.DirectionalLight('#fff', 4); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = -23; c.right = 23; c.top = 30; c.bottom = -22; c.near = 1; c.far = 150; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 3.2; this.sun.shadow.mapSize.setScalar(this.quality.shadow); this.scene.add(this.sun, this.sun.target); this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); this.scene.add(this.hemi);
    const ctx = this.ctx = { U, tex, water: this.water, quality: this.quality, propMat: this.propMat, wind: this.wind, renderer: this.renderer, view: this.view3 = new Culler() }; U.uBaked.value = this.quality.staticShadows ? 0 : 1;
    this.chunks = new ChunkManager(ctx); this.scene.add(this.chunks.group); this.models = new ObstacleModels(U, this.propMat, this.chunks); this.santa = new Santa(U, this.propMat); await step(0.6, () => Promise.all([this.models.load(), this.santa.load()])); this.santa.addTo(this.scene);
    this.obstacles = new ObstacleManager(ctx, this.models); this.items = new CollectibleManager(ctx); this.items.path = this.path; this.fx = new EffectManager(ctx); this.fx.setTrail('snow'); this.scene.add(this.obstacles.group, this.items.group, this.fx.group); ctx.onLand = o => { this.fx.puff(o.obj.position, 14); this.audio.play('thud'); if (Math.abs(o.s - this.pl.s) < 40) this.cam.addShake(0.25); };
    this.hit = new CollisionManager(); this.speed = new SpeedManager(); this.physics = new PhysicsManager(); this.player = new PlayerController(); this.post = new PostPipeline(this.renderer, this.quality); this.powers = new PowerUpManager(this.#powerEvents()); this.pl = { s: 0, prevS: 0, lat: 0, h: 0, vLat: 0, speed: 0 }; this.v = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.right = new THREE.Vector3(1, 0, 0);
    await step(0.8, () => { this.applyWorld('tropical'); }); this.resize(); this.showcase('home'); await this.#warm(true); this.loaded = true; onProgress(1);
  }
  // ---------- worlds and quality ----------
  applyWorld(id) {
    const w = WORLDS[id] || WORLDS.tropical, U = this.U; this.worldId = WORLDS[id] ? id : 'tropical'; this.w = w; const { az, el, color, power } = w.sun;
    U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); U.uSunCol.value.set(color); for (const [u, k] of [['uZenith', 'zenith'], ['uMid', 'mid'], ['uHorizon', 'horizon'], ['uGlow', 'glow'], ['uCloud', 'cloud']]) U[u].value.set(w.sky[k]); U.uNight.value = w.sky.stars; U.uAurora.value = w.sky.aurora || 0; U.uFog.value.set(w.fog.density, w.fog.height, 0, this.quality.far); U.uFogCol.value.set(w.fog.color); U.uShadowTint.value.set(w.shadowTint); U.uLantern.value.set(w.lantern).multiplyScalar(w.sky.stars ? 1.5 : 0.8); U.uSnowy.value = w.biome === 'snow' ? 1 : 0;
    this.sun.color.set(color); this.sun.intensity = power; this.hemi.color.set(w.ambient.sky); this.hemi.groundColor.set(w.ambient.ground); this.hemi.intensity = w.ambient.power;
    this.sky.setWorld(w); this.water.setWorld(w); this.chunks.setWorld(w, this.path); this.models.setWorld(w); this.obstacles.setWorld(); this.fx.setWorld(w); this.obstacles.warm();
    const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), d = this.sky.dome.clone(), sc = U.uSunCol.value.clone(); U.uSunCol.value.multiplyScalar(0.4); s.add(d); this.envRT?.dispose(); this.envRT = pm.fromScene(s, 0.02, 0.1, 500); U.uSunCol.value.copy(sc); pm.dispose(); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 0.42; if (this.loaded) this.#warm();
  }
  /**
   * Compile every shader and upload every model while the screen is covered.
   * Without this the first coin, crate or power-up of a run freezes the game
   * for a moment. `gently` lets the browser compile in the background.
   */
  async #warm(gently) {
    const r = this.renderer, was = [], fade = this.fade; if (gently) { r.setRenderTarget(this.post.rt); try { await r.compileAsync(this.scene, this.camera); } catch { /* the draw below compiles whatever is left */ } r.setRenderTarget(null); }
    this.scene.traverse(o => { if (o === this.scene) return; was.push([o, o.visible, o.frustumCulled, o.count, o.castShadow, o.userData.batch?.casters]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) { o.count = 1; if (o.material !== this.chunks.impostors.material) { o.castShadow = true; o.userData.batch.casters = 1; } } });
    this.fade = 0; this.warming = true; this.render(); this.warming = false; this.fade = fade; for (const [o, v, f, n, c, k] of was) { o.visible = v; o.frustumCulled = f; o.castShadow = c; if (o.isInstancedMesh) { o.count = n; o.userData.batch.casters = k; } }
  }
  setQuality(name) {
    if (name === 'auto') { this.auto = true; return; } if (!QUALITY[name]) return; this.auto = false; this.#tier(name);
  }
  #tier(name) { if (name === this.tier) return; this.tier = name; const q = this.quality = QUALITY[name]; this.ctx.quality = q; this.water.setQuality(q); this.post.setQuality(q); this.sun.shadow.mapSize.setScalar(q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.chunks.foliageMat.alphaToCoverage = q.msaa > 0; this.chunks.foliageMat.needsUpdate = true; this.chunks.impostors.material.alphaToCoverage = q.msaa > 0; this.chunks.impostors.material.needsUpdate = true; this.U.uBaked.value = q.staticShadows ? 0 : 1; this.U.uFog.value.w = q.far; this.fx.q = q; this.resize(); this.bridge.send('qualityChanged', { quality: name }); }
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, d = Math.min(globalThis.devicePixelRatio || 1, this.quality.dpr) * this.scale; this.renderer.setPixelRatio(1); this.renderer.setSize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d)), false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post.resize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d))); this.water.resize(this.post.w, this.post.h); if (this.state === GameState.PAUSED) this.render(); }
  /** Watches real frame times and lowers resolution, then quality, on weaker phones. */
  #adapt(ms) { if (!this.auto) return; this.fm = damp(this.fm ?? 16, ms, 1.2, ms / 1000); this.slow = this.fm > 22 ? (this.slow || 0) + ms : Math.max(0, (this.slow || 0) - ms * 0.5); if (this.slow > 2600) { this.slow = 0; this.fm = 17; if (this.scale > 0.72) { this.scale -= 0.14; this.resize(); } else if (this.tier !== 'low') { this.scale = 0.92; this.#tier(this.tier === 'high' ? 'medium' : 'low'); } } }

  // ---------- run control ----------
  startRun({ world, seed, outfit, board, trail, levels, tutorial } = {}) {
    if (seed === undefined) seed = (Math.random() * 1e9) | 0; if (outfit) this.santa.equip(outfit); if (board) this.santa.board.equip(board); if (trail) this.fx.setTrail(trail); if (levels) this.powers.setLevels(levels);
    this.last = { world: world || this.worldId, seed }; this.path = new TrackPath(seed % 100000); this.path.setOrigin(0); if (world && world !== this.worldId) this.applyWorld(world);
    this.chunks.path = this.path; this.chunks.slots.forEach(s => { s.index = -1; }); this.chunks.queue.length = 0; this.chunks.prime(-1); this.items.path = this.path; this.run = newRun(seed); this.run.lives = PLAYER.lives; this.obstacles.reset(seed, this.path); this.items.reset(); this.physics.reset(); this.player.reset(); this.speed.reset(); this.powers.reset(); this.fx.clear(); this.santa.resetCloth(); this.input.reset(); Object.assign(this.pl, { s: 6, prevS: 6, lat: 0, h: 0, vLat: 0, speed: this.speed.v }); this.origin0 = 0; this.inv = 0; this.downT = 0; this.hurt = 0; this.cam.lat = 0; this.cam.h = 0; this.cam.startIntro(); this.fade = 0; this.state = GameState.RUNNING; this.audio.pause(false); this.audio.start(); this.audio.play('start'); this.bridge.send('gameStarted', { world: this.worldId, seed }); this.startLoop();
  }
  restart() { this.startRun({ world: this.last?.world }); }
  revive() { if (this.state !== GameState.DOWN && this.state !== GameState.OVER) return; this.run.revives++; this.run.lives = 1; this.inv = PLAYER.reviveInvulnerable; this.speed.drag = 0.55; this.state = GameState.RUNNING; this.physics.slip = 0; for (const o of this.obstacles.active) if (o.s > this.pl.s - 4 && o.s < this.pl.s + 34 && o.type !== 'bridge') o.pop = 0.4; this.fx.burst(this.santa.root.position, '#ffe27a', 40, { speed: 6, sprite: 2 }); this.audio.play('power'); this.startLoop(); this.bridge.send('revived', { lives: 1 }); }
  pause() { if (this.state !== GameState.RUNNING) return; this.state = GameState.PAUSED; this.stopLoop(); this.audio.pause(true); this.bridge.flush(performance.now(), true); this.bridge.send('paused'); }
  resume() { if (this.state !== GameState.PAUSED) return; this.state = GameState.RUNNING; this.audio.pause(false); this.startLoop(); this.bridge.send('resumed'); }
  togglePause() { this.state === GameState.PAUSED ? this.resume() : this.pause(); }
  /** Idle scene behind the menus: Santa on his board at the trail head. */
  showcase(view = 'home') { if (this.state !== GameState.SHOWCASE) { this.path = new TrackPath(this.lastSeed || 7); this.path.setOrigin(0); this.chunks.path = this.path; this.chunks.slots.forEach(s => { s.index = -1; }); this.chunks.queue.length = 0; this.chunks.prime(-1); this.items.path = this.path; this.obstacles.clear(); this.obstacles.path = this.path; this.items.reset(); this.physics.reset(); this.powers.reset(); this.fx.clear(); this.santa.resetCloth(); Object.assign(this.pl, { s: 9, prevS: 9, lat: 0, h: 0, vLat: 0, speed: 0 }); this.fade = 0; } this.state = GameState.SHOWCASE; this.view = view; this.startLoop(); }
  jump() { if (this.state === GameState.RUNNING) this.physics.requestJump(); }
  setDrift(on) { this.input.drift = !!on; }
  activatePower() { if (this.state === GameState.RUNNING && this.powers.use()) this.run.powersUsed++; }
  /** Hidden app: everything stops. Covered by a menu page (`music`): only the tune plays on. */
  setBackground(b, music) { clearInterval(this.tune); if (b) { this.pause(); this.stopLoop(); if (music) this.tune = setInterval(() => this.audio.update(0.1, { speed: 0, steer: 0, gust: 0, fall: 0, snow: this.w.biome === 'snow' }), 100); else this.audio.pause(true); } else if (this.state === GameState.SHOWCASE) { this.audio.pause(false); this.startLoop(); } }
  startLoop() { if (this.raf || this.lost || this.manual) return; let prev = performance.now(); const f = now => { this.raf = requestAnimationFrame(f); const ms = Math.min(100, now - prev); prev = now; this.#adapt(ms); this.step(Math.max(0.001, Math.min(0.05, ms / 1000))); this.render(); }; this.raf = requestAnimationFrame(f); }
  stopLoop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  #powerEvents() {
    return { slot: id => this.bridge.send('powerUpCollected', { id }), start: (id, d) => { this.audio.play(id === 'rocket' ? 'boost' : 'power'); this.fx.burst(this.santa.root.position, POWERS[id].color, 34, { speed: 6.5, sprite: 2, size: 0.45, vz: -this.pl.speed * 0.5 }); if (id === 'rocket') this.cam.addDip(0.8); this.bridge.send('powerStarted', { id, duration: d }); }, warn: () => this.audio.play('warn'), end: id => { this.audio.play('expire'); this.fx.burst(this.santa.root.position, POWERS[id].color, 14, { speed: 3 }); if (id === 'rocket' || id === 'wings') this.inv = Math.max(this.inv, 0.9); this.bridge.send('powerEnded', { id }); } };
  }
  #cb = {
    coin: (p, chain) => { const n = this.powers.has('doubleCoins') ? 2 : 1; this.run.coins += n; this.run.score += 10 * n * this.items.combo; this.fx.burst(p, '#ffd23f', 5, { speed: 2.4, size: 0.26, life: 0.4, vz: -this.pl.speed * 0.6 }); this.audio.play('coin', { chain }); this.bridge.add('coinCollected', 'count', n, { total: this.run.coins, combo: this.items.combo }); },
    combo: n => { this.run.bestCombo = Math.max(this.run.bestCombo, n); if (n > 1) this.audio.play('combo', { n }); this.bridge.send('combo', { multiplier: n }); },
    gift: (kind, p) => { const k = this.powers.has('doubleCoins') ? 2 : 1, v = GIFTS[kind].value * k; this.run.gifts++; this.run.giftKinds[kind]++; this.run.giftCoins += v; this.run.score += v * 5; this.fx.burst(p, GIFTS[kind].color, 20, { speed: 4.6, sprite: 2, vz: -this.pl.speed * 0.5 }); this.audio.play('gift', { rare: kind === 'glowing' || kind === 'golden' }); this.bridge.send('giftCollected', { kind, value: v, total: this.run.gifts }); },
    power: (id, p) => { this.audio.play('pickup'); this.fx.burst(p, POWERS[id].color, 22, { speed: 5, vz: -this.pl.speed * 0.5 }); this.powers.collect(id); },
    sparkle: p => this.fx.burst(p, '#d6b8ff', 1, { speed: 1, life: 0.8 }),
  };

  // ---------- simulation ----------
  step(dt) {
    this.time += dt; this.fade = damp(this.fade, 1, 3.2, dt); this.hurt = damp(this.hurt, 0, 3, dt); this.wind.update(dt); this.U.uTime.value = this.time;
    if (this.state === GameState.SHOWCASE) this.#showcaseStep(dt); else if (this.state === GameState.RUNNING || this.state === GameState.DOWN || this.state === GameState.OVER) this.#play(dt); this.#world(dt); this.bridge.flush(performance.now());
  }
  #play(dt) {
    const { pl, path, physics: ph, powers: pw, input, run } = this, down = this.state !== GameState.RUNNING; const boost = pw.has('rocket'), glide = pw.has('wings'), hw = path.half(pl.s), steer = down ? 0 : input.update(dt, ph.lat, hw - 0.4);
    const drift = !down && this.player.update(dt, input, ph.grounded, { start: () => { this.audio.play('drift'); }, end: (t, kick) => { if (kick) { this.speed.addKick(kick); this.audio.play('boost'); this.fx.burst(this.santa.root.position, '#ffd23f', 16, { speed: 4 }); } this.bridge.send('driftEnded', { time: +t.toFixed(2), boost: !!kick }); } }), ramp = this.obstacles.rampAt(pl.s, ph.lat);
    if (!down && ramp && ramp.o && !ramp.o.used && ramp.t > 0.1) { ramp.o.used = true; this.bridge.send('ramp'); }
    ph.update(dt, steer, { half: hw, ramp: pl.h <= (ramp?.h ?? 0) + 0.3 || !ph.grounded ? ramp : null, superJump: pw.has('superJump'), glide, drift, curvature: path.curvature(pl.s), speed: pl.speed }, { jump: k => { run.jumps++; this.audio.play('jump', { super: k === 'super' }); this.fx.puff(this.santa.root.position, 9, { speed: 2.2, vz: -pl.speed * 0.4 }); this.bridge.send('jump', { kind: k }); }, land: (v, t) => { this.santa.land = clamp(v / 12, 0.3, 1.1); this.audio.play('land', { impact: v }); this.fx.puff(this.santa.root.position, Math.round(8 + v * 1.4), { speed: 2.6 + v * 0.18, vz: -pl.speed * 0.5 }); this.cam.addDip(clamp(v / 14, 0.2, 0.9)); if (v > 11) this.cam.addShake(0.25); } });
    let v = this.speed.update(dt, run.distance, path.slope(pl.s), { rocket: boost, driftScale: drift ? DRIFT.speedScale : 1 }); if (down) { this.downT += dt; v = pl.speed = damp(pl.speed, 0, 2.6, dt); } const yt = path.yawT(pl.s); pl.speed = v; pl.prevS = pl.s; pl.s += v * dt / Math.sqrt(1 + yt * yt); pl.lat = ph.lat; pl.h = ph.h; pl.vLat = ph.vLat; pl.drift = drift; this.inv = Math.max(0, this.inv - dt);
    if (!down) { const d = v * dt, m = this.player.multiplier; run.distance += d; run.score += d * m; run.time += dt; run.topSpeed = Math.max(run.topSpeed, v); run.driftTime = this.player.driftTotal; run.bestDrift = this.player.longest; }
    this.obstacles.generate(pl.s, s => this.speed.cruise(s) * 1.03, this.items); this.obstacles.update(dt, this.time, pl); pw.update(dt); this.items.update(dt, this.time, pl, pw.magnetRadius, this.#cb);
    if (!down) { const o = this.hit.test(this.obstacles.active, pl, (o, kind) => { if (kind === 'slip' && ph.grounded && ph.slip < 0.3) { ph.slip = PLAYER.slipTime; this.audio.play('slip'); } }, o => { if (this.inv > 0 || boost || glide) return; run.nearMisses++; run.score += 25; this.audio.play('near'); this.bridge.send('nearMiss', { total: run.nearMisses }); }); if (o) this.#collide(o, boost, glide); }
    this.bridge.set('distanceUpdated', { distance: Math.floor(run.distance), speed: +pl.speed.toFixed(1), score: Math.floor(run.score), coins: run.coins, gifts: run.gifts, lives: run.lives, multiplier: +this.player.multiplier.toFixed(1), powers: pw.list(), slot: pw.slot });
    if (this.state === GameState.DOWN && this.downT > 1.25) { this.state = GameState.OVER; this.audio.play('gameOver'); this.bridge.flush(performance.now(), true); this.bridge.send('runStatistics', this.stats()); this.bridge.send('gameOver', { ...this.stats(), canRevive: run.revives < 1 }); }
  }
  #collide(o, boost, glide) {
    const { run, pl, powers: pw } = this, p = o.obj.position.clone(); if (o.type === 'bridge') p.copy(this.santa.root.position); p.y += 0.6; if (glide && o.type === 'bridge') return;
    const pop = () => { if (o.type !== 'bridge') o.pop = 0.55; };
    if (boost) { run.smashed++; run.score += 50; pop(); this.fx.crash(p, this.vel); this.audio.play('crash'); this.cam.addShake(0.45); this.bridge.send('smashed', { type: o.type }); return; } if (this.inv > 0) return;
    if (pw.absorb()) { pop(); this.fx.shieldHit(); this.fx.burst(p, '#8fe4ff', 30, { speed: 7, sprite: 1 }); this.audio.play('shieldHit'); this.cam.addShake(0.45); this.inv = 0.8; this.bridge.send('collisionDetected', { type: o.type, absorbed: true, lives: run.lives }); return; }
    run.lives--; run.crashes++; pop(); this.fx.crash(this.santa.root.position, this.vel); this.audio.play('crash'); this.cam.addShake(0.95); this.hurt = 1; this.santa.uHurt.value = 1; this.speed.hit(); this.hitT = 0.55; this.inv = PLAYER.hitInvulnerable; this.items.chain = 0; this.items.combo = 1; if (o.type === 'bridge') this.physics.launch(7.5); this.bridge.send('collisionDetected', { type: o.type, absorbed: false, lives: run.lives });
    if (run.lives <= 0) { this.state = GameState.DOWN; this.downT = 0; this.input.drift = false; }
  }
  stats() { const r = this.run; return { ...r, distance: Math.floor(r.distance), score: Math.floor(r.score), coinsEarned: r.coins + r.giftCoins, topSpeed: +r.topSpeed.toFixed(1), time: +r.time.toFixed(1), driftTime: +r.driftTime.toFixed(1), bestDrift: +r.bestDrift.toFixed(1), world: this.worldId, difficulty: +this.obstacles.level(r.distance).toFixed(2) }; }
  #showcaseStep(dt) { const { pl } = this; pl.prevS = pl.s; pl.speed = 0; pl.lat = 0; pl.h = 0; pl.vLat = 0; this.obstacles.update(dt, this.time, pl); }

  /** Everything that follows from the player's position: hero, camera, light, chunks, effects. */
  #world(dt) {
    const { pl, path, santa, powers: pw, U } = this, show = this.state === GameState.SHOWCASE, down = this.state === GameState.DOWN || this.state === GameState.OVER; this.chunks.update(pl.s); const base = path.ground(pl.s, pl.lat, true), root = santa.root.position, was = this.v.copy(root); path.place(pl.s, pl.lat, base + pl.h, root);
    if (dt > 0 && !show) { this.vel.subVectors(root, was).divideScalar(dt); if (this.vel.lengthSq() > 6000) this.vel.set(0, 0, -pl.speed); } else this.vel.set(0, 0, 0); const yt = path.yawT(pl.s); this.right.set(1, 0, yt).normalize();
    const g = this.physics.grounded, tl = path.ground(pl.s, pl.lat - 0.3, true), tr = path.ground(pl.s, pl.lat + 0.3, true); this.pitch = damp(this.pitch ?? 0, g ? path.pitch(pl.s) + (this.physics.groundH > 0.03 ? 0.42 : 0) : clamp(this.physics.vy * 0.018 - 0.12, -0.3, 0.2), 10, dt); santa.root.rotation.set(this.pitch, path.yaw(pl.s) - clamp(pl.vLat * 0.045, -0.4, 0.4), g ? Math.atan2(tr - tl, 0.6) * 0.7 : 0, 'YXZ');
    this.hitT = Math.max(0, (this.hitT || 0) - dt); const boost = pw.has('rocket'), glide = pw.has('wings'); santa.update(dt, { steer: this.input.steer, lateral: pl.vLat, drift: !!pl.drift, grounded: g, vy: this.physics.vy, speed: pl.speed, hit: this.hitT > 0 || down, glide, boost, idle: show, cheer: false, spin: down && this.downT < 0.65, fall: down && this.downT > 0.45 }, this.wind); santa.simulateCloth(Math.max(dt, 1e-3), this.vel, this.wind); santa.uWarm.value = damp(santa.uWarm.value, this.chunks.lanternAt(pl.s, pl.lat), 6, dt); this.fx.auraColor(pw.active, boost, santa.uAura.value); santa.root.visible = !(this.inv > 0 && this.state === GameState.RUNNING && !boost && !glide && !pw.has('shield') && Math.sin(this.time * 32) > 0.35);
    if (down && this.downT > 0.7 && Math.random() < dt * 9) { this.v.copy(root); this.v.y += 1.75; const a = this.time * 4; this.v.x += Math.cos(a) * 0.45; this.v.z += Math.sin(a) * 0.45; this.fx.burst(this.v, '#ffe27a', 1, { speed: 0.4, sprite: 2, size: 0.4, life: 0.9 }); }
    if (show) this.#showcaseCam(dt); else this.cam.update(dt, path, pl, { boost, drift: pl.drift, glide }); const em = this.em ||= []; em.length = 0; let fall = 0; for (const s of this.chunks.slots) for (const e of s.emit) { em.push(e); if (e.kind === 'mist') fall = Math.max(fall, smooth(38, 4, Math.abs(e.s - pl.s))); }
    this.fx.update(dt, { pos: root, right: this.right, vel: this.vel, speed: pl.speed, grounded: g, drift: pl.drift, steer: this.input.steer, vLat: pl.vLat, powers: pw.active, boost, glide, cam: this.camera.position, path, s: pl.s, h: pl.h, playing: !show && !down }, em); this.audio.update(dt, { speed: pl.speed, grounded: g, drift: pl.drift, steer: this.input.steer, playing: this.state === GameState.RUNNING, snow: this.w.biome === 'snow', gust: this.wind.gust, fall, boost });
    // floating origin
    if (-path.origin.z + WORLD.rebaseEvery < pl.s) this.#rebase(Math.floor(pl.s));
    // the shadow camera travels with Santa, snapped to whole texels so edges stay still
    path.place(pl.s + 9, 0, 0, this.sun.target.position); const d = this._d ||= new THREE.Vector3(); d.copy(U.uSunDir.value); d.y = Math.max(d.y, 0.40); d.normalize(); const tx = 46 / this.quality.shadow * 2, t = this.sun.target.position; t.x = Math.round(t.x / tx) * tx; t.y = Math.round(t.y / tx) * tx; t.z = Math.round(t.z / tx) * tx; this.sun.position.copy(t).addScaledVector(d, 75); U.uPlayer.value.copy(root); U.uFog.value.z = root.y; this.sky.travel = path.origin.z; this.skyY = damp(this.skyY ?? root.y, root.y, 2, dt); this.sky.update(this.camera.position, this.skyY);
  }
  /** Left out of the river's mirror image. Santa and the track show up only in the best quality. */
  #unmirrored() { const c = this.chunks.noReflect; if (this._nrFor !== c || this._nrTier !== this.tier) { this._nrFor = c; this._nrTier = this.tier; this._nr = [...c, this.fx.group, this.items.group, ...(this.tier === 'high' ? [] : [this.obstacles.group, this.santa.root])]; } return this._nr; }
  #rebase(s) { const p = this.path, oy = p.origin.y, oz = p.origin.z; p.setOrigin(s); const dy = oy - p.origin.y, dz = oz - p.origin.z; this.chunks.shift(dy, dz); this.fx.shift(dy, dz); this.santa.shift(dy, dz); this.cam.shift(dy, dz); this.santa.root.position.y += dy; this.santa.root.position.z += dz; this.skyY += dy; }
  #showcaseCam(dt) { const { path, pl, cam } = this, V = { home: { a: 2.52, d: 6.1, h: 1.55, look: 1.12, f: 44, dx: 0 }, garage: { a: 2.62, d: 5.9, h: 1.5, look: 0.55, f: 42, dx: 0 }, board: { a: 1.95, d: 5.2, h: 2.1, look: 0.0, f: 42, dx: 0 }, trail: { a: 0.55, d: 6.4, h: 2.7, look: 0.3, f: 46, dx: 0 } }[this.view] || {}; const c = this.sc ||= { ...V }; for (const k in V) c[k] = damp(c[k], V[k], 3.2, dt); const a = c.a + 0.10 * Math.sin(this.time * 0.23) + (this.turn || 0), o = this.santa.root.position; cam.cam.position.set(o.x + Math.sin(a) * c.d, o.y + c.h + 0.05 * Math.sin(this.time * 0.6), o.z + Math.cos(a) * c.d); const gy = path.cy(-(cam.cam.position.z + path.origin.z)) - path.origin.y + 0.55; cam.cam.position.y = Math.max(cam.cam.position.y, gy); cam.cam.up.set(0, 1, 0); cam.cam.lookAt(o.x, o.y + c.look, o.z); if (cam.cam.fov !== c.f) { cam.cam.fov = c.f; cam.cam.updateProjectionMatrix(); } cam.fov = c.f; }

  /** Work out what is visible, then refill the batches. */
  #cull() { this.view3.update(this.camera, this.sun.target.position, this.chunks.sun, this.chunks.grounds); this.chunks.cull(this.view3); this.obstacles.cull(this.view3); }
  render() {
    if (this.lost) return; const r = this.renderer; r.info.reset(); this.fx.setPixelScale(this.post.h, this.camera.fov); this.camera.updateMatrixWorld(); if (!this.warming) this.#cull(); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; this.water.renderReflection(r, this.scene, this.camera, this.path, this.pl.s, this.warming ? this.chunks.noReflect : this.#unmirrored());
    r.shadowMap.needsUpdate = true;      // drawn with the main view: the mirror pass hides Santa, so it must not draw the shadows
    const boost = this.powers.has('rocket') ? 1 : 0; this.spd = damp(this.spd ?? 0, boost * 0.95 + (this.speed.kick || 0) * 0.12 + 0.16 * smooth(20, 32, this.pl.speed), 5, 0.016); this.post.render(this.scene, this.camera, { sunDir: this.U.uSunDir.value, bloom: this.w.bloom * (this.state === GameState.SHOWCASE ? 0.55 : 1), rays: this.w.sky.stars ? 0.22 : 0.34, exposure: this.w.exposure, speed: this.spd, hurt: this.hurt, time: this.time, fade: this.fade });
  }
}
export { lerp, hash };

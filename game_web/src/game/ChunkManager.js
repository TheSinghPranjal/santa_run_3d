import * as THREE from 'three';
import { WORLD, LOD } from '../config.js';
import { rng, hash, lerp, noise2, smooth } from '../util.js';
import { TrackPath } from './TrackPath.js';
import { TerrainGenerator } from './TerrainGenerator.js';
import { InstancePool } from '../environment/InstancePool.js';
import { Impostors } from '../environment/Impostors.js';
import { palm, fractalTree, pine, tuft } from '../environment/FractalTrees.js';
import { displacedRock } from '../rendering/GeometryKit.js';
import { makeProps } from '../environment/Props.js';
import { Water } from '../environment/Water.js';
import { stylise, foliageDepth } from '../rendering/materials.js';

const N = WORLD.activeChunks, L = WORLD.chunkLength;

/**
 * Keeps a handful of chunks alive around the player. A chunk that falls behind
 * the camera is rebuilt in front, one small step per frame, so the mountain is
 * endless and nothing is allocated or freed while playing.
 */
export class ChunkManager {
  constructor(ctx) {
    this.ctx = ctx; this.group = new THREE.Group(); this.noReflect = []; this.queue = []; this.emitters = [];
    const { U, tex, water, quality } = ctx; this.water = water;
    this.terrain = new TerrainGenerator(U, tex, tex.water);
    this.foliageMat = stylise(new THREE.MeshStandardMaterial({ map: tex.plants, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.72, envMapIntensity: 0.55, alphaToCoverage: quality.msaa > 0 }), U, {
      wind: true, leaf: true, rim: 0.10, key: 'foliage', shadow: 0.42, vertexPars: 'attribute float aLeaf; varying float vLeaf;', vertexMain: 'vLeaf=aLeaf;', fragmentPars: 'varying float vLeaf; uniform float uSnowy;',
      colorMain: `{ float cd=length(vWP-cameraPosition); if(cd<5.0&&cd<2.0+3.0*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(0.0671,0.00584))))) discard; }          // leaves dissolve before they can block the lens
        if(uSnowy>0.5){ float n=fract(sin(dot(floor(vMapUv*220.0),vec2(12.9,78.2)))*43758.5); float sn=smoothstep(0.30,0.62,diffuseColor.g*1.2+0.30*n+0.20*sin(vOP.y*3.0+vOP.x*2.0)); diffuseColor.rgb=mix(diffuseColor.rgb*vec3(0.8,0.95,1.0),vec3(0.90,0.95,1.0),sn*0.88*vLeaf); }`,
    });
    this.foliageDepth = foliageDepth(U, tex.plants); this.impostors = new Impostors(U, 420, quality.msaa > 0); this.group.add(this.impostors.mesh); this.sun = new THREE.Vector3(0, 1, 0);
    this.rockMat = stylise(new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.5 }), U, {
      key: 'rock', rim: 0.34, shadow: 0.42, uniforms: this.terrain.uniforms, vertexPars: 'varying vec2 vRuv; varying float vUp;', vertexMain: `vRuv=uv;
        #ifdef USE_INSTANCING
          vUp=normalize(mat3(instanceMatrix)*normal).y;
        #else
          vUp=normal.y;
        #endif`,
      fragmentPars: 'varying vec2 vRuv; varying float vUp; uniform sampler2D uTRock,uTCov; uniform vec3 uRockA,uRockB,uCovA,uCovB; uniform float uSnowy; float rR; vec2 rN;',
      colorMain: 'vec4 rk=texture2D(uTRock,vRuv), cv=texture2D(uTCov,vRuv*1.6); float mk=smoothstep(mix(0.50,0.22,uSnowy),mix(0.78,0.48,uSnowy),vUp+0.55*(cv.b-0.45)); vec3 rc=mix(uRockB,uRockA,rk.b)*mix(0.62,1.0,smoothstep(-0.8,0.3,vOP.y)); diffuseColor.rgb=mix(rc,mix(uCovB,uCovA,cv.b)*mix(0.85,1.0,uSnowy),mk); rR=mix(rk.a,cv.a,mk); rN=(mix(rk.rg,cv.rg,mk)-0.5)*2.0;',
      roughMain: 'roughnessFactor=rR;', normalMain: 'normal=normalize(normal+vec3(rN.x,rN.y,0.0)*0.8);',
    });
    this.slots = Array.from({ length: N }, (_, k) => {
      const t = this.terrain.createMesh(), w = new THREE.Mesh(new THREE.BufferGeometry(), water.material), f = new THREE.Mesh(new THREE.BufferGeometry(), water.fallMat); w.renderOrder = 2; f.renderOrder = 3; f.visible = false; this.noReflect.push(w);
      this.group.add(t, w, f); return { index: -1, terrain: t, water: w, fall: f, bridge: null, base: new THREE.Vector3(), emit: [], casters: [] };
    }); this.grounds = this.slots.map(s => s.terrain);
  }
  /** Cull and sort all scenery for this frame. */
  cull(view) {
    const q = this.ctx.quality; for (const p of this.poolList) p.cull(view, q.detail, q.staticShadows) && p.cell && (this.flat = true);
    if (this.flat) { this.flat = false; this.impostors.begin(); for (const p of this.trees) p.flatten(this.impostors); this.impostors.end(); }
  }
  /** Swap biome-specific models (called when a world is loaded). */
  setWorld(w, path) {
    const { quality: q, propMat } = this.ctx, T = w.biome === 'tropical'; this.path = path; this.w = w; this.terrain.setWorld(w);
    for (const p of Object.values(this.pools || {})) p.dispose(); this.props?.forEach(P => ['bridge', 'bridgeL', 'bridgeR'].forEach(k => P[k].dispose())); this.sun.copy(this.ctx.U.uSunDir.value); this.sun.y = Math.max(this.sun.y, 0.40); this.sun.normalize();
    this.slots.forEach(s => { if (s.bridge) { this.group.remove(s.bridge); s.bridge = null; } });
    const pool = (geos, m, n, o) => { const p = new InstancePool(geos, m, Math.max(1, Math.round(n)), N, o); this.group.add(...p.meshes); return p; }, tr = q.trees;
    // trees: full model, simple model, impostor. crown = where the foliage sits, for the baked shadows
    const kinds = T ? {
      a0: [l => palm(11, 1, l), 11, [0.86, 2.5]], a1: [l => palm(23, 0.8, l), 11, [0.86, 2.4]], a2: [l => palm(5, 1.18, l), 9, [0.86, 2.6]],
      b0: [l => fractalTree(7, { height: 6.2, tint: [0.95, 1.02, 0.85], leaf: 2.1, lod: l }), 10, [0.7, 2.9]], b1: [l => fractalTree(19, { height: 5, spread: 0.78, tint: [1.05, 1, 0.8], flowers: [2.6, 0.42, 0.75], lod: l }), 7, [0.7, 2.5]],
    } : {
      a0: [l => pine(11, 7.4, l), 17, [0.4, 1.7]], a1: [l => pine(23, 5.6, l), 17, [0.4, 1.3]], a2: [l => pine(5, 9.4, l), 13, [0.4, 2.1]],
      b0: [l => fractalTree(7, { height: 5.2, tint: [0.7, 0.8, 0.9], leaf: 1.5, lod: l }), 4, [0.7, 2.3]], b1: [l => pine(41, 3.2, l), 15, [0.4, 0.8]],
    };
    kinds.xt = [l => pine(77, 3.6, l), 2 / tr, [0.4, 0.9]]; const names = Object.keys(kinds), full = names.map(n => kinds[n][0](0)), cells = this.impostors.bake(this.ctx.renderer, full, this.ctx.tex.plants, q.impostor); this.pools = {}; this.crowns = {};
    names.forEach((n, i) => { const [make, count, [h, r]] = kinds[n]; this.crowns[n] = [full[i].boundingBox.max.y * h, r]; this.pools[n] = pool([full[i], make(1)], this.foliageMat, count * tr, { depth: this.foliageDepth, at: LOD.tree, cell: cells[i] }); });
    this.trees = names.map(n => this.pools[n]);
    if (T) { this.pools.f0 = pool([tuft(3, 'fern'), tuft(3, 'fern', 1)], this.foliageMat, 40 * tr, { cast: false, at: LOD.plant, far: LOD.fernFar }); this.pools.f1 = pool([tuft(9, 'banana'), tuft(9, 'banana', 1)], this.foliageMat, 13 * tr, { depth: this.foliageDepth, at: LOD.plant, far: LOD.plantFar }); }
    this.pools.grass = pool([tuft(1, 'grass')], this.foliageMat, (T ? 420 : 110) * q.grass, { cast: false, far: LOD.grassFar });
    for (let i = 0; i < 4; i++) this.pools['r' + i] = pool([i === 3 ? 4 : 3, i === 3 ? 2 : 1].map(d => displacedRock(i + 2, d, 0.62 + i * 0.12)), this.rockMat, i === 3 ? 5 : 13, { at: LOD.rock });
    const D = this.props = [0, 1, 2].map(l => makeProps(w.biome, l)), prop = (k, n, o = {}) => pool(D.map(P => P[k]), propMat, n, { at: LOD.prop, ...o });
    const bo = this.propPools = { lantern: prop('lantern', 8), arch: prop('arch', 1), hut: prop('hut', 2), candy: prop('candy', 6, { far: LOD.plantFar }), gifts: prop('gifts', 3, { far: LOD.smallFar }), treeLights: prop('treeLights', 2, { cast: false }) };
    Object.assign(this.pools, bo); this.poolList = Object.values(this.pools);
    // too small to notice in a rippling mirror
    this.noReflect = [...this.slots.flatMap(s => [s.water, s.fall]), ...['grass', 'f0', 'f1', 'candy', 'gifts'].flatMap(n => this.pools[n]?.meshes || [])];
    this.slots.forEach(s => { s.index = -1; }); this.queue.length = 0;
  }
  /** Build everything at once (loading screen). */
  prime(first = 0) { this.slots.forEach(q => { q.index = -9; }); for (let i = 0; i < N; i++) this.#assign(this.slots[i], first + i).forEach(f => f()); this.#lod(first * L + L); }
  update(s) {
    const cur = Math.floor((s - 14) / L); // keep a chunk until the camera has passed it
    for (const sl of this.slots) if (sl.index < cur) { let i = cur; while (this.slots.some(q => q.index === i)) i++; for (const f of this.#assign(sl, i)) this.queue.push(f); }
    if (this.queue.length) this.queue.shift()(); this.#lod(s);
  }
  #lod(s) {
    const c = (s + 6) / L, shade = this.ctx.quality.staticShadows;
    for (const sl of this.slots) { const d = sl.index - c + 0.45; this.terrain.setLevel(sl.terrain, d < 0.7 ? 0 : d < 1.8 ? 1 : 2); if (sl.bridge) { const near = Math.abs(this.path.info(sl.index).creekS - s), g = this.props[near < 40 ? 0 : near < 110 ? 1 : 2][sl.bridgeName]; if (sl.bridge.geometry !== g) sl.bridge.geometry = g; sl.bridge.castShadow = shade && near < 50; } }
  }
  /** Everything that shades the ground of this slot: its own scenery and the next chunk's, which stands towards the sun. */
  #casters(slot) { const out = slot.casters.slice(), n = this.slots.find(s => s.index === slot.index + 1); if (n) for (let i = 0; i < n.casters.length; i += 5) out.push(n.casters[i] + n.base.x - slot.base.x, n.casters[i + 1] + n.base.y - slot.base.y, n.casters[i + 2] + n.base.z - slot.base.z, n.casters[i + 3], n.casters[i + 4]); return out; }
  #assign(slot, i) {
    const path = this.path, k = this.slots.indexOf(slot), s0 = i * L, info = path.info(i); slot.index = i; slot.emit = []; slot.casters = [];
    const r = rng(hash(path.seed, i + 1000)), T = this.w.biome === 'tropical', U3 = THREE.Vector3, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new U3(), p = new U3(), col = new THREE.Color();
    // lantern posts line the track; they also light the ground around them
    const lights = []; for (let j = 0; j < 7; j++) { const s = s0 + 7 + j * 13.4, side = j % 2 ? 1 : -1; if (path.creek(s) > 0 || (info.arch && Math.abs(s - s0 - 48) < 5)) continue; lights.push({ s, lat: side * (path.half(s) + 1.35), r: 1, side }); }
    const spots = [...lights]; if (info.creek) for (const d of [-3.2, 3.2]) for (const sd of [1, -1]) spots.push({ s: info.creekS + d, lat: sd * 5.8, r: 0.8 }); if (info.arch) for (const sd of [1, -1]) spots.push({ s: s0 + 48, lat: sd * 5.3, r: 1.3 });
    slot.lights = spots;
    const put = (pool, s, lat, scale, { yaw = r() * 6.283, tilt = 0, sink = 0, h = null, follow = false, color = null } = {}) => { path.place(s, lat, (h ?? path.ground(s, lat)) - sink, p); if (follow) { e.set(path.pitch(s) * (follow === 2 ? 1 : 0), path.yaw(s) + yaw, 0, 'YXZ'); } else e.set(tilt * Math.cos(yaw), yaw, tilt * Math.sin(yaw)); q.setFromEuler(e); Array.isArray(scale) ? sc.set(...scale) : sc.setScalar(scale); this.pools[pool].push(m.compose(p, q, sc));
      const z = sc.y, cr = this.crowns[pool]; if (cr) slot.casters.push(p.x - slot.base.x, p.y - slot.base.y + cr[0] * z, p.z - slot.base.z, cr[1] * z, 0.75); else if (pool === 'hut') slot.casters.push(p.x - slot.base.x, p.y - slot.base.y + 2.6, p.z - slot.base.z, 2.7, 0.9); else if (pool[0] === 'r' && z > 0.7) slot.casters.push(p.x - slot.base.x, p.y - slot.base.y + z * 0.2, p.z - slot.base.z, z * 0.85, 0.85); };
    const names = Object.keys(this.pools), foli = names.filter(n => /^[abf]\d/.test(n)), later = this.slots.find(q => q.index === i - 1), rocks = ['r0', 'r1', 'r2', 'r3'], props = Object.keys(this.propPools);
    const dry = (s, lat) => path.ground(s, lat) > TrackPath.WATER + 0.35 && path.creek(s) < 0.05;
    return [
      () => path.place(s0, 0, 0, slot.base), ...this.terrain.steps(slot.terrain, path, i, slot.base, spots),
      () => {
        Water.fill(slot.water.geometry, path, s0, L, slot.base, info.creek ? info.creekS : 0); slot.water.position.copy(slot.base);
        slot.fall.visible = info.creek; if (info.creek) { const top = Water.fillFall(slot.fall.geometry, path, info.creekS, slot.base); slot.fall.position.copy(slot.base); slot.emit.push({ kind: 'mist', s: info.creekS, lat: -path.half(info.creekS) - 10.6, h: TrackPath.WATER + 0.3, top }); }
        if (slot.bridge) slot.bridge.visible = false;
        if (info.creek) { const name = slot.bridgeName = info.broken && i > 2 ? (hash(path.seed, i) % 2 ? 'bridgeR' : 'bridgeL') : 'bridge', g = this.props[1][name]; if (!slot.bridge) { slot.bridge = new THREE.Mesh(g, this.ctx.propMat); slot.bridge.castShadow = slot.bridge.receiveShadow = true; this.group.add(slot.bridge); } slot.bridge.geometry = g; slot.bridge.visible = true; path.place(info.creekS, 0, 0.02, slot.bridge.position); slot.bridge.rotation.set(path.pitch(info.creekS), path.yaw(info.creekS), 0, 'YXZ'); }
      },
      ...foli.map(n => () => {
          const pool = this.pools[n]; pool.begin(k); const small = n[0] === 'f', count = pool.per; let guard = 0;
          for (let c = 0; c < count && guard < count * 6; guard++) {
            const s = s0 + r() * L, hw = path.half(s), z = r(); let lat;
            if (n === 'f0') lat = r() < 0.5 ? -hw - 1.6 - r() * 7 : hw + 1.5 + r() * 2.2;
            else if (z < 0.5) lat = -hw - (small ? 2.2 : 3.4) - Math.pow(r(), 1.5) * (small ? 8 : 34);
            else if (z < 0.62 && n !== 'b0' && n !== 'b1') lat = hw + 2.6 + r() * 1.2;
            else lat = path.riverStart(s) + path.riverWidth(s) + 1.4 + r() * (small ? 8 : 24);
            const g = path.ground(s, lat); if (g < TrackPath.WATER + 0.35 || path.creek(s) > 0.02) continue;
            const steep = Math.abs(path.ground(s, lat + 0.6) - path.ground(s, lat - 0.6)); if (steep > (small ? 2.2 : 1.7)) continue;
            if (info.hut < 0.6 && lat < -hw && Math.abs(s - (s0 + 74)) < 4.5 && lat > -hw - 11) continue;
            const near = Math.abs(lat) < hw + 6, sz = r.range(0.8, 1.22) * (near && !small && n[0] === 'b' ? 0.75 : 1); put(n, s, lat, sz, { sink: 0.06, tilt: r() * 0.07 }); c++;
          }
      }),
      () => {
        const g = this.pools.grass; g.begin(k); const c = g.per; for (let j = 0; j < c; j++) { const s = s0 + r() * L, hw = path.half(s), lat = r() < 0.62 ? -hw - 0.5 - Math.pow(r(), 1.7) * 11 : r() < 0.6 ? hw + 0.5 + r() * 3.2 : path.riverStart(s) + path.riverWidth(s) + 0.8 + r() * 6; if (!dry(s, lat)) continue; const z = r.range(0.65, 1.35); put('grass', s, lat, [z, z * r.range(0.7, 1.2), z]); }
      },
      () => {
        rocks.forEach(n => this.pools[n].begin(k));
        rocks.forEach((n, a) => { const pool = this.pools[n]; for (let j = 0; j < pool.per; j++) { const s = s0 + r() * L, hw = path.half(s), z = r(); let lat, size; if (n === 'r3') { lat = z < 0.65 ? -hw - 9.5 - r() * 5 : path.riverStart(s) + path.riverWidth(s) + 6 + r() * 12; size = r.range(2.2, 4.4); } else if (z < 0.34) { lat = -hw - 2.2 - r() * 6; size = r.range(0.35, 1.2); } else if (z < 0.56) { lat = path.riverStart(s) - 1.8 + r() * 2.2; size = r.range(0.4, 1.0); } else if (z < 0.8) { lat = path.riverStart(s) + 2 + r() * (path.riverWidth(s) - 4); size = r.range(0.8, 1.9); } else { lat = path.riverStart(s) + path.riverWidth(s) - 1 + r() * 3; size = r.range(0.5, 1.6); } if (path.creek(s) > 0.4 && lat > -hw - 9 && lat < hw + 3) continue; const gy = path.ground(s, lat); put(n, s, lat, [size * r.range(0.85, 1.25), size, size * r.range(0.85, 1.25)], { sink: gy < TrackPath.WATER - 0.6 && size > 0.8 ? -Math.min(1.15, (TrackPath.WATER - gy) * 0.55) : size * 0.28, tilt: r() * 0.3 }); } });
        if (info.creek) for (let j = 0; j < 7; j++) put('r' + (j % 3), info.creekS + (j % 2 ? 1 : -1) * r.range(3.4, 5.2), -path.half(s0) - 5.5 - r() * 3.6, r.range(0.7, 1.4), { sink: 0.35 });
      },
      () => {
        props.forEach(n => this.pools[n].begin(k));
        for (const l of lights) put('lantern', l.s, l.lat, 1, { yaw: l.side > 0 ? Math.PI : 0, follow: true, sink: 0.05 });
        if (info.arch) put('arch', s0 + 48, 0, 1, { yaw: 0, follow: true, h: 0 });
        if (info.hut < 0.6 && !path.creek(s0 + 74)) { const s = s0 + 74, lat = -path.half(s) - 5.6; put('hut', s, lat, 0.95, { yaw: 1.05, follow: true, h: path.ground(s, lat + 1.4) - 0.25 }); if (!T) slot.emit.push({ kind: 'smoke', s, lat: lat + 0.2, h: path.ground(s, lat) + 5.4 }); slot.lights.push({ s, lat: lat + 3, r: 1 }); }
        if (info.hut > 0.35) { const s = s0 + 20 + r() * 8, lat = path.riverStart(s) + path.riverWidth(s) + 7; put('hut', s, lat, 1.1, { yaw: -1.9, follow: true }); }
        for (let j = 0; j < 6; j++) { const s = s0 + 12 + r() * 74, sd = r() < 0.5 ? 1 : -1; if (dry(s, sd * 6.6)) put('candy', s, sd * (path.half(s) + 0.75), r.range(0.8, 1.05), { yaw: sd > 0 ? Math.PI : 0, follow: true }); }
        const xt = this.pools.xt; xt.begin(k);            // decorated Christmas trees beside a pile of presents
        for (let j = 0; j < 2; j++) { const s = s0 + 16 + j * 42 + r() * 10, lat = -path.half(s) - 3.1; if (!dry(s, lat) || (info.hut < 0.6 && Math.abs(s - s0 - 74) < 6)) continue; const h = path.ground(s, lat), z = r.range(0.9, 1.15); put('xt', s, lat, z, { h, sink: 0.05, yaw: 0 }); put('treeLights', s, lat, z, { h, yaw: 0 }); put('gifts', s - 1.3, lat + 0.9, r.range(0.6, 0.85)); }
      },
      ...(later ? this.terrain.bakeSteps(later.terrain, () => this.#casters(later), this.sun) : []), ...this.terrain.bakeSteps(slot.terrain, () => this.#casters(slot), this.sun),
    ];
  }
  /** Nearest lantern light to a point, for the warm glow on Santa. */
  lanternAt(s, lat) { let g = 0; for (const sl of this.slots) if (sl.lights) for (const l of sl.lights) { const d = (l.s - s) ** 2 + (l.lat - lat) ** 2; if (d < 80) g += l.r / (1 + d * 0.14); } return Math.min(g, 1.4); }
  shift(dy, dz) { for (const s of this.slots) for (const m of [s.terrain, s.water, s.fall, s.bridge, { position: s.base }]) if (m) { m.position.y += dy; m.position.z += dz; } for (const p of Object.values(this.pools)) p.shift(dy, dz); }
}

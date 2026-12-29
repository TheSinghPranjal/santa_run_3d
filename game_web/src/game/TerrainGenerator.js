import * as THREE from 'three';
import { stylise } from '../rendering/materials.js';
import { WORLD, SHADOW } from '../config.js';
import { clamp, smooth, noise2, fbm2 } from '../util.js';
import { TrackPath } from './TrackPath.js';

const LAT = [-78, -62, -50, -41, -34, -29, -25, -22, -20, -18.6, -17.6, -16.6, -15.4, -14, -12.6, -11.2, -9.8, -8.6, -7.6, -6.8, -6.1, -5.5, -5, -4.3, -3.2, -1.6, 0, 1.6, 3.2, 4.3, 5, 5.5, 6.1, 6.8, 7.6, 8.5, 9.5, 10.5, 11.8, 14, 18, 22, 24.5, 26.5, 28.5, 31, 34, 38, 43, 50, 60, 74, 96];
const TINT = () => ({ value: new THREE.Color() });

/** Builds chunk meshes from the path maths and shades them with blended procedural surfaces. */
export class TerrainGenerator {
  constructor(U, tex, water) {
    this.uniforms = { uPathA: TINT(), uPathB: TINT(), uCovA: TINT(), uCovB: TINT(), uRockA: TINT(), uRockB: TINT(), uBed: TINT(), uTPath: { value: tex.sand }, uTCov: { value: tex.cover }, uTRock: { value: tex.rock }, uWaterT: { value: water } }; this.tex = tex;
    this.material = stylise(new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.55 }), U, {
      key: 'terrain', rim: 0.10, shadow: 0.42, uniforms: this.uniforms,
      vertexPars: 'attribute vec4 aBlend; attribute vec4 aLight; attribute vec4 aUv; varying vec4 vBlend,vLight,vTuv; uniform float uTime;', vertexMain: 'vBlend=aBlend; vLight=aLight; vTuv=aUv;',
      fragmentPars: 'varying vec4 vBlend,vLight,vTuv; uniform vec3 uPathA,uPathB,uCovA,uCovB,uRockA,uRockB,uBed; uniform sampler2D uTPath,uTCov,uTRock,uWaterT; uniform float uSnowy,uBaked; uniform vec3 uPlayer; vec2 tN; float tR; float tSn;',
      colorMain: /* glsl */`{ vec4 p=texture2D(uTPath,vTuv.xy), g=texture2D(uTCov,vTuv.xy*0.75), r=texture2D(uTRock,vTuv.zw), mac=texture2D(uTCov,vTuv.xy*0.125);
        vec4 w=vBlend; w.x*=0.55+p.b; w.y*=0.45+g.b*1.2+0.25*uSnowy; w.z*=0.55+r.b*0.9; w=max(w-0.22*max(max(w.x,w.y),w.z),0.0); w/=w.x+w.y+w.z+1e-4;           // height-based blend: sand sits between the grass blades
        float wear=smoothstep(1.5,0.0,abs(vTuv.x*6.0))*0.5+smoothstep(0.35,0.7,mac.b)*0.5; vec3 cp=mix(uPathB,uPathA,clamp(p.b*0.75+0.35*mac.b+0.16*wear,0.0,1.0))*mix(vec3(0.90,0.88,0.86),vec3(1.0),smoothstep(0.25,0.6,mac.a)), cg=mix(uCovB,uCovA,g.b)*(0.72+0.56*mac.b), cr=mix(uRockB,uRockA,r.b); tSn=w.x*uSnowy+w.y*uSnowy;
        // moss / snow settles on the flatter parts of the rock through an alpha mask
        float top=smoothstep(0.38,0.72,vLight.w+0.45*(g.b-0.5)); cr=mix(cr,cg,top*0.85);
        vec3 c=cp*w.x+cg*w.y+cr*w.z; float dep=vBlend.w; c=mix(c,uBed*(0.62+0.5*p.b),smoothstep(-0.55,0.25,dep)*(1.0-0.55*w.z)); c*=mix(1.0,0.60,smoothstep(-0.45,0.05,dep)*(1.0-uSnowy*0.7));   // wet shoreline
        if(dep>0.0&&uSnowy<0.5){ vec2 q=vTuv.xy*1.7; float ca=pow(1.0-abs(texture2D(uWaterT,q+uTime*0.03).a+texture2D(uWaterT,q*1.3-uTime*0.035).a-1.0),7.0); c+=c*ca*1.8*exp(-dep*0.55)*uSunCol; }        // caustics
        float bk=vLight.z*max(uBaked,max(smoothstep(${(SHADOW.ahead - 8).toFixed(1)},${(SHADOW.ahead + 6).toFixed(1)},uPlayer.z-vWP.z),smoothstep(17.0,23.0,abs(vWP.x-uPlayer.x)))); c*=mix(vec3(1.0),vec3(0.50,0.54,0.68),bk);      // baked scenery shadows take over where the live ones end
        diffuseColor.rgb=c*vLight.x; tN=((p.rg-0.5)*w.x*0.62+(g.rg-0.5)*w.y*1.25)*2.0; vec2 rn=(r.rg-0.5)*2.0*w.z*(1.0-0.6*top); tN+=rn; tR=p.a*w.x+g.a*w.y+r.a*w.z-0.5*smoothstep(-0.5,0.0,dep)*(1.0-uSnowy); }`,
      roughMain: 'roughnessFactor=clamp(tR,0.18,1.0);',
      normalMain: 'normal=normalize(normal-(viewMatrix*vec4(1.0,0.0,0.0,0.0)).xyz*tN.x*0.75+(viewMatrix*vec4(0.0,0.0,1.0,0.0)).xyz*tN.y*0.75);',
      lightMain: /* glsl */`outgoingLight+=diffuseColor.rgb*uLantern*vLight.y*(1.5+0.18*sin(uTime*7.0+vWP.z));
        if(uSnowy>0.5){ vec3 sp=vec3(vTuv.xy*230.0,0.0); float gl=fract(sin(dot(floor(sp.xy),vec2(12.989,78.233)))*43758.5453); float fc=fract(sin(dot(floor(sp.xy)+floor(Vw.xz*24.0),vec2(39.3,11.1)))*24634.6); outgoingLight+=uSunCol*step(0.988,gl)*smoothstep(0.5,1.0,fc)*2.6*tSn*smoothstep(26.0,5.0,length(vViewPosition))*step(0.12,lum); }`,
    });
  }
  setWorld(w) {
    const g = w.ground, u = this.uniforms; u.uPathA.value.set(g.path[0]); u.uPathB.value.set(g.path[1]); u.uCovA.value.set(g.cover[0]); u.uCovB.value.set(g.cover[1]); u.uRockA.value.set(g.rock[0]); u.uRockB.value.set(g.rock[1]); u.uBed.value.set(g.bed);
    u.uTPath.value = g.pathKind === 'snow' ? this.tex.snow : this.tex.sand; u.uTCov.value = g.pathKind === 'snow' ? this.tex.snow : this.tex.cover;
  }
  createMesh() {
    const nx = LAT.length, nz = WORLD.rows + 1, n = nx * nz, g = new THREE.BufferGeometry();
    for (const [k, c] of [['position', 3], ['normal', 3], ['aBlend', 4], ['aLight', 4], ['aUv', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * c), c).setUsage(THREE.DynamicDrawUsage));
    // three levels of detail share one set of points. Only rows are skipped, so
    // the edge between two chunks is always identical and never cracks.
    this.levels ||= [1, 2, 4].map(st => { const I = []; for (let j = 0; j < nz - 1; j += st) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx * st; I.push(a, a + 1, b, a + 1, b + 1, b); } return new THREE.BufferAttribute(new Uint16Array(I), 1); });
    g.setIndex(this.levels[0]); g.boundingSphere = new THREE.Sphere(); const m = new THREE.Mesh(g, this.material); m.receiveShadow = true; m.castShadow = false; return m;
  }
  setLevel(mesh, l) { if (mesh.geometry.index !== this.levels[l]) mesh.geometry.setIndex(this.levels[l]); }
  /**
   * Steps that fill a mesh for chunk i, a few rows at a time so no single frame
   * pays for it. `lights` = [{s, lat, r}] lantern pools baked into the ground.
   */
  steps(mesh, path, i, base, lights) {
    const L = WORLD.chunkLength, s0 = i * L, nx = LAT.length, nz = WORLD.rows + 1, ds = L / WORLD.rows, g = mesh.geometry, A = k => g.attributes[k].array, P = A('position'), N = A('normal'), B = A('aBlend'), Q = A('aLight'), T = A('aUv');
    const H = this.H ||= new Float32Array(nx * (nz + 2)), X = this.X ||= new Float32Array(nx * (nz + 2) * 3), v = new THREE.Vector3(), out = [], slice = (from, to, n, f) => { for (let a = from; a < to; a += n) out.push(() => { for (let j = a; j < Math.min(to, a + n); j++) f(j); }); };
    // one extra row on each side gives identical normals on both sides of a seam
    slice(-1, nz + 1, 6, j => { const s = s0 + j * ds; for (let k = 0; k < nx; k++) { const h = path.ground(s, LAT[k]), q = (j + 1) * nx + k; H[q] = h; path.place(s, LAT[k], h, v); X[q * 3] = v.x - base.x; X[q * 3 + 1] = v.y - base.y; X[q * 3 + 2] = v.z - base.z; } });
    slice(0, nz, 6, j => {
      const s = s0 + j * ds, hw = path.half(s), creek = path.creek(s);
      for (let k = 0; k < nx; k++) {
        const q = (j + 1) * nx + k, o = j * nx + k, l = q - (k > 0 ? 1 : 0), r = q + (k < nx - 1 ? 1 : 0), u = q + nx, d = q - nx, lat = LAT[k], o3 = o * 3, o4 = o * 4;
        const ax = X[r * 3] - X[l * 3], ay = X[r * 3 + 1] - X[l * 3 + 1], az = X[r * 3 + 2] - X[l * 3 + 2], bx = X[u * 3] - X[d * 3], by = X[u * 3 + 1] - X[d * 3 + 1], bz = X[u * 3 + 2] - X[d * 3 + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = 1 / (Math.hypot(x, y, z) || 1); x *= m; y *= m; z *= m;
        P[o3] = X[q * 3]; P[o3 + 1] = X[q * 3 + 1]; P[o3 + 2] = X[q * 3 + 2]; N[o3] = x; N[o3 + 1] = y; N[o3 + 2] = z;
        const e = Math.abs(lat) - hw + 0.7 * noise2(lat * 0.6, s * 0.35), path_ = smooth(1.5, -0.4, e), steep = 1 - y, rock = clamp(smooth(0.22, 0.46, steep + 0.12 * noise2(lat * 0.3, s * 0.3)), 0, 1) * (1 - path_), dep = Math.abs(lat) < hw + 3 && !creek ? -1 : TrackPath.WATER - H[q];
        B[o4] = Math.max(path_, 0.8 * smooth(-1.3, -0.3, dep) * (1 - rock)); B[o4 + 1] = (1 - path_) * (1 - rock); B[o4 + 2] = rock; B[o4 + 3] = clamp(dep, -1, 6);
        // cheap baked ambient occlusion: compare with the neighbourhood
        const mean = (H[l] + H[r] + H[u] + H[d] + H[Math.max(0, q - 2)] + H[Math.min(H.length - 1, q + 2)]) / 6; const ao = clamp(1 - Math.max(0, mean - H[q]) * 0.30, 0.45, 1) * (0.94 + 0.10 * fbm2(lat * 0.12, s * 0.12, 2)) * (1 - 0.18 * smooth(1.8, 0.2, Math.abs(e - 0.6)));
        let glow = 0; for (const c of lights) { const D = (c.s - s) ** 2 + (c.lat - lat) ** 2; if (D < 90) glow += 1.25 / (1 + D * 0.32) * smooth(90, 30, D) * c.r; }
        Q[o4] = ao; Q[o4 + 1] = Math.min(glow, 1.6); Q[o4 + 2] = 0; Q[o4 + 3] = y; T[o4] = lat / 6; T[o4 + 1] = (s - s0) / 6; T[o4 + 2] = (s - s0) / 8; T[o4 + 3] = H[q] / 8 + lat * 0.05;
      }
    });
    out.push(() => { for (const k of ['position', 'normal', 'aBlend', 'aLight', 'aUv']) g.attributes[k].needsUpdate = true; this.#bounds(mesh); mesh.position.copy(base); });
    return out;
  }
  /** Bounding sphere plus the coarse ground cells the occlusion test looks at. */
  #bounds(mesh) {
    const P = mesh.geometry.attributes.position.array, nx = LAT.length, DJ = 4, DI = 4, cells = mesh.cells ||= new Float32Array(Math.floor(WORLD.rows / DJ) * Math.floor((nx - 1) / DI) * 9); let c = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let j = 0; j < WORLD.rows; j += DJ) for (let i = 0; i + DI < nx; i += DI) {
      const a = j * nx + i; for (const [q, o] of [[a, 0], [a + DI, 2], [a + DJ * nx, 4], [a + DJ * nx + DI, 6]]) { cells[c + o] = P[q * 3]; cells[c + o + 1] = P[q * 3 + 2]; }
      let low = 1e9; for (let v = 0; v <= DJ; v++) for (let u = 0; u <= DI; u++) { const y = P[(a + v * nx + u) * 3 + 1]; if (y < low) low = y; } cells[c + 8] = low; c += 9;
    }
    for (let i = 0; i < P.length; i += 3) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2]; }
    const s = mesh.geometry.boundingSphere; s.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); s.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
  }
  /**
   * Light baking: steps that trace from each ground point towards the sun and
   * store how much scenery is in the way. `casters` returns [x, y, z, radius,
   * density, ...] in the mesh's own space.
   */
  bakeSteps(mesh, casters, sun) {
    const nx = LAT.length, nz = WORLD.rows + 1, P = mesh.geometry.attributes.position.array, Q = mesh.geometry.attributes.aLight.array, out = []; let C;
    for (let a = 0; a < nz; a += 10) out.push(() => {
      C ||= casters(); for (let j = a; j < Math.min(nz, a + 10); j++) for (let k = 3; k < nx - 3; k++) {
        const o = j * nx + k, x = P[o * 3], y = P[o * 3 + 1], z = P[o * 3 + 2]; let light = 1;
        for (let c = 0; c < C.length; c += 5) { const dx = C[c] - x, dy = C[c + 1] - y, dz = C[c + 2] - z, t = dx * sun.x + dy * sun.y + dz * sun.z, r = C[c + 3]; if (t < 0 || t > 60) continue; const p = dx * dx + dy * dy + dz * dz - t * t, R = r * 1.25; if (p < R * R) light *= 1 - C[c + 4] * smooth(R, r * 0.45, Math.sqrt(Math.max(0, p))); }
        Q[o * 4 + 2] = 1 - light;
      }
      if (a + 10 >= nz) mesh.geometry.attributes.aLight.needsUpdate = true;
    });
    return out;
  }
}

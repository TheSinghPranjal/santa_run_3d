import * as THREE from 'three';
import { SKY_GLSL, FOG_GLSL } from '../rendering/materials.js';
import { TrackPath } from '../game/TrackPath.js';
import { smooth, clamp } from '../util.js';

// Chunk water is written into the same buffers every time, never re-created.
const MAXV = 12 * 33 + 15 * 7, MAXI = (11 * 32 + 14 * 6) * 6;
function write(g, name, src, k, max) { let a = g.attributes[name]; if (!a) g.setAttribute(name, a = new THREE.BufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage)); a.array.set(src); a.needsUpdate = true; }
function writeIndex(g, src, max) { if (!g.index) g.setIndex(new THREE.BufferAttribute(new Uint16Array(max), 1).setUsage(THREE.DynamicDrawUsage)); g.index.array.set(src); g.index.needsUpdate = true; g.setDrawRange(0, src.length); }
function sphere(g, P) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; } const s = g.boundingSphere ||= new THREE.Sphere(); s.center.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); s.radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; }

/**
 * River water. Planar reflection + flow-mapped ripples + depth colour + foam.
 * The river runs downhill, so the mirror plane is tilted to the local slope.
 */
export class Water {
  constructor(U, tex, quality) {
    this.U = U; this.rt = null; this.cam = new THREE.PerspectiveCamera(); this.texMat = new THREE.Matrix4(); this.plane = new THREE.Plane(); this.frame = 0;
    this.uniforms = { ...U, uWater: { value: tex }, uReflect: { value: null }, uTexMat: { value: this.texMat }, uHasRef: { value: 0 }, uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() }, uFrozen: { value: 0 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uAmb: { value: new THREE.Color() }, uSunPow: { value: 1 } };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec3 aFlow; attribute float aDepth; varying vec3 vWP,vFlow; varying vec2 vUv; varying float vDepth; varying vec4 vRef; uniform mat4 uTexMat; uniform float uTime,uFrozen;
        void main(){ vUv=uv; vFlow=aFlow; vDepth=aDepth; vec4 w=modelMatrix*vec4(position,1.0);
          w.y+=(1.0-uFrozen)*(0.035*sin(uv.y*2.25*6.283-uTime*4.0+uv.x*9.0)+0.03*sin(uv.x*3.0*6.283+uTime*2.6))*(0.4+aFlow.z*1.6);
          vWP=w.xyz; vRef=uTexMat*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`varying vec3 vWP,vFlow; varying vec2 vUv; varying float vDepth; varying vec4 vRef; uniform sampler2D uWater,uReflect; uniform float uTime,uHasRef,uFrozen,uSunPow; uniform vec3 uShallow,uDeep,uFoam,uUp,uAmb;
        ${SKY_GLSL}${FOG_GLSL}
        void main(){
          // flow map: two copies of the ripples slide along the current and cross-fade, so they never stretch
          float t=uTime*0.42*(1.0-uFrozen), p0=fract(t), p1=fract(t+0.5), k=abs(p0-0.5)*2.0; vec2 f=vFlow.xy*0.42, jit=vec2(0.37,0.61);
          vec4 a0=texture2D(uWater,vUv-f*p0), a1=texture2D(uWater,vUv+jit-f*p1), b0=texture2D(uWater,vUv*2.75-f*2.2*p0+0.3), b1=texture2D(uWater,vUv*2.75+jit-f*2.2*p1+0.3);
          vec4 A=mix(a0,a1,k), B=mix(b0,b1,k); float rapid=vFlow.z;
          vec2 n2=((A.rg-0.5)*1.25+(B.rg-0.5)*0.85)*mix(0.42+rapid*0.75,0.10,uFrozen);
          vec3 n=normalize(uUp+vec3(n2.x,0.0,-n2.y)*0.62), V=normalize(cameraPosition-vWP); float dist=length(cameraPosition-vWP);
          float nv=max(dot(n,V),0.0), fr=mix(0.035,0.12,uFrozen)+0.93*pow(1.0-nv,5.0); fr=min(fr,0.9);
          vec3 rd=reflect(-V,n); rd.y=abs(rd.y)+0.02; vec3 ref=skyBase(rd);
          if(uHasRef>0.5){ vec2 q=vRef.xy/vRef.w+n2*mix(0.055,0.02,uFrozen)*clamp(18.0/dist,0.25,1.0); vec4 r=texture2D(uReflect,clamp(q,0.002,0.998)); if(uFrozen>0.5) r=0.4*r+0.3*texture2D(uReflect,q+vec2(0.006,0.004))+0.3*texture2D(uReflect,q-vec2(0.005,0.007)); ref=mix(ref,r.rgb,smoothstep(0.0,0.02,q.x)*smoothstep(1.0,0.98,q.x)); }
          float dep=max(vDepth,0.0), ab=1.0-exp(-dep*1.05); vec3 lit=uAmb+uSunCol*uSunPow*max(uSunDir.y+0.12,0.0);
          vec3 body=mix(uShallow,uDeep,ab)*lit; body+=uShallow*uSunCol*0.35*pow(max(dot(-V,uSunDir),0.0),3.0)*(0.4+A.a);     // light glowing through the crests
          float alpha=mix(0.30,0.96,ab);
          // foam: along the banks, around drops and in rapids
          float cell=mix(A.b,B.b,0.5), edge=smoothstep(0.62,0.05,dep+0.18*sin(uTime*1.3+vUv.y*20.0)*(1.0-uFrozen)), foam=clamp(edge*smoothstep(0.30,0.75,cell+edge*0.55)+rapid*smoothstep(0.42,0.80,cell*0.8+A.a*0.45),0.0,1.0)*(1.0-uFrozen*0.75);
          if(uFrozen>0.5){ float cr=smoothstep(0.72,0.96,texture2D(uWater,vUv*0.5).b); body=mix(body,uFoam*lit*0.75,cr*0.42+0.22*smoothstep(0.35,0.7,texture2D(uWater,vUv*0.25+0.4).a)); alpha=0.97; }
          vec3 c=mix(body,ref,fr); vec3 h=normalize(V+uSunDir); float sp=pow(max(dot(n,h),0.0),mix(420.0,160.0,uFrozen)); c+=uSunCol*sp*uSunPow*1.5;
          c=mix(c,uFoam*lit*0.95,foam*0.86); alpha=max(max(alpha,foam),fr);
          gl_FragColor=vec4(atmosphere(c,vWP),clamp(alpha*smoothstep(-0.02,0.10,vDepth),0.0,1.0)); }`,
    });
    this.fallMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vWP; uniform float uTime,uFrozen; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); w.y+=0.05*(1.0-uFrozen)*sin(uv.x*17.0+uTime*7.0+uv.y*5.0); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vWP; uniform sampler2D uWater; uniform float uTime,uFrozen,uSunPow; uniform vec3 uShallow,uDeep,uFoam,uAmb; ${SKY_GLSL}${FOG_GLSL}
        void main(){ float t=uTime*(1.0-uFrozen*0.985); vec4 a=texture2D(uWater,vec2(vUv.x*1.7,vUv.y*0.55-t*0.95)), b=texture2D(uWater,vec2(vUv.x*4.3+0.3,vUv.y*0.9-t*1.45)), e=texture2D(uWater,vec2(vUv.x*0.9,vUv.y*0.3-t*0.6));
          float s=a.a*0.55+b.a*0.35+e.b*0.35; float foam=smoothstep(0.38,0.86,s+vUv.y*0.12+smoothstep(0.80,1.0,vUv.y)*0.5);
          float side=smoothstep(0.0,0.10+0.10*e.a,vUv.x)*smoothstep(1.0,0.90-0.10*e.a,vUv.x); vec3 lit=uAmb+uSunCol*uSunPow*0.42; vec3 V=normalize(cameraPosition-vWP);
          vec3 c=mix(mix(uShallow,uDeep,0.35)*lit,uFoam*lit*1.12,foam); c+=uSunCol*0.5*pow(max(dot(-V,uSunDir),0.0),4.0)*foam; c+=uSunCol*uSunPow*pow(b.a*a.a,4.0)*1.6;
          gl_FragColor=vec4(atmosphere(c,vWP),side*mix(0.72,0.98,foam)); }`,
    });
    this.setQuality(quality);
  }
  setQuality(q) { this.q = q; this.rt?.dispose(); this.rt = null; this.uniforms.uHasRef.value = 0; if (q.reflect) { this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 0 }); this.uniforms.uReflect.value = this.rt.texture; } }
  resize(w, h) { if (this.rt) this.rt.setSize(Math.max(64, Math.round(w * this.q.reflect)), Math.max(64, Math.round(h * this.q.reflect))); }
  setWorld(w, U) { const u = this.uniforms; u.uShallow.value.set(w.water.shallow); u.uDeep.value.set(w.water.deep); u.uFoam.value.set(w.water.foam); u.uFrozen.value = w.water.frozen; u.uAmb.value.set(w.ambient.sky).multiplyScalar(w.ambient.power * 0.62); u.uSunPow.value = w.sun.power / 4.2; }

  /** Render the world mirrored about the tilted river plane. */
  renderReflection(renderer, scene, camera, path, s, hide) {
    if (!this.rt || (this.frame++ % this.q.reflectEvery)) return;
    const S = s + 16, p = path.place(S, path.riverStart(S) + 6, TrackPath.WATER, new THREE.Vector3()), yt = path.yawT(S), sl = path.slope(S + 6);
    const n = new THREE.Vector3(1, 0, yt).normalize().cross(new THREE.Vector3(yt, sl, -1).normalize()).normalize(); if (n.y < 0) n.negate(); this.uniforms.uUp.value.copy(n);
    const cam = this.cam, eye = camera.position, d = n.dot(eye.clone().sub(p)); if (d < 0.05) { this.uniforms.uHasRef.value = 0; return; }
    const mir = v => v.addScaledVector(n, -2 * n.dot(v)), look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    cam.position.copy(eye).addScaledVector(n, -2 * d); mir(look); mir(up); cam.up.copy(up); cam.lookAt(cam.position.clone().add(look)); cam.near = camera.near; cam.far = Math.min(camera.far, 1600); cam.projectionMatrix.copy(camera.projectionMatrix); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    this.texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane so nothing under the surface leaks into the mirror
    this.plane.setFromNormalAndCoplanarPoint(n, p.clone().addScaledVector(n, -0.12)).applyMatrix4(cam.matrixWorldInverse); const c = new THREE.Vector4(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), P = cam.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh; hide.forEach((o, i) => { o.visible = vis[i]; }); this.uniforms.uHasRef.value = 1;
  }

  /** River (and creek) surface for one chunk, with the flow map baked per vertex. */
  static fill(geo, path, s0, L, base, creek) {
    const NX = 11, NZ = 32, P = [], U = [], F = [], D = [], I = [], v = new THREE.Vector3(), W = TrackPath.WATER;
    const grid = (nx, nz, at) => { const b = D.length; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [s, lat, fx, fz, rap] = at(i / nx, j / nz); path.place(s, lat, W, v); P.push(v.x - base.x, v.y - base.y, v.z - base.z); U.push(lat / 9, ((s - s0) / 8)); F.push(fx, fz, rap); D.push(W - path.ground(s, lat)); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i, c = a + nx + 1; I.push(a, a + 1, c, a + 1, c + 1, c); } };
    grid(NX, NZ, (u, t) => { const s = s0 + t * L, r0 = path.riverStart(s), w = path.riverWidth(s), lat = r0 - 2.4 + u * (w + 5), mid = Math.sin(Math.PI * clamp(u, 0, 1)), sl = -path.slope(s), cr = creek ? smooth(9, 0, Math.abs(s - creek)) * smooth(0.5, 0, u) : 0; return [s, lat, Math.sin(s * 0.13 + lat * 0.2) * 0.22 + cr * 0.6, 0.35 + mid * (0.7 + 2.4 * sl), clamp(smooth(0.15, 0.225, sl) * (0.5 + 0.5 * mid) + cr * 0.6, 0, 1)]; });
    if (creek) { const hw = path.half(creek); grid(14, 6, (u, t) => { const s = creek - 6 + t * 12, lat = -hw - 13 + u * (path.riverStart(creek) - 2.2 + hw + 13); return [s, lat, 1.1, 0.12, clamp(smooth(0.26, 0.0, u) * 0.95 + 0.12, 0, 1)]; }); }
    for (const [n, a, k] of [['position', P, 3], ['uv', U, 2], ['aFlow', F, 3], ['aDepth', D, 1]]) write(geo, n, a, k, MAXV); writeIndex(geo, I, MAXI); sphere(geo, P);
  }
  /** Sheet of falling water that hugs the cliff face above a creek. */
  static fillFall(geo, path, S, base) {
    const hw = path.half(S), P = [], U = [], I = [], v = new THREE.Vector3(), nx = 12, ny = 22, W = TrackPath.WATER; let top = 0;
    for (let j = 0; j <= ny; j++) { const t = j / ny, l = 17 - 6.2 * t; for (let i = 0; i <= nx; i++) { const x = i / nx * 2 - 1, s = S + x * (2.7 + 0.5 * t), g = path.ground(S + x * 0.5, -hw - l), arc = 0.35 + 0.55 * smooth(12.8, 11.4, l) - 0.12 * x * x; const h = Math.max(W, g + arc * 0.5); if (!j) top = Math.max(top, h); path.place(s, -hw - l + arc * 0.7, h, v); P.push(v.x - base.x, v.y - base.y, v.z - base.z); U.push(i / nx, t); } }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; I.push(a, a + 1, c, a + 1, c + 1, c); }
    write(geo, 'position', P, 3, P.length / 3); write(geo, 'uv', U, 2, P.length / 3); writeIndex(geo, I, I.length); sphere(geo, P); return top;
  }
}

import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
/**
 * The camera-lens stage: ambient occlusion, bloom for lanterns and magic,
 * volumetric sun shafts, filmic tone mapping, colour grade, speed blur.
 */
export class PostPipeline {
  constructor(renderer, q) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const M = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false }), t = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
    const LIN = 'uniform float uNear,uFar; float lin(float d){ float z=d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }';
    this.ao = M(/* glsl */`varying vec2 vUv; uniform sampler2D tD; uniform vec2 uTx; uniform float uProj; ${LIN}
      vec3 P(vec2 u){ float z=lin(texture2D(tD,u).r); return vec3((u*2.0-1.0)*vec2(uTx.y/uTx.x,1.0)*z/uProj,z); }
      void main(){ vec3 p=P(vUv); if(p.z>70.0){ gl_FragColor=vec4(1.0); return; } vec3 dx=dFdx(p),dy=dFdy(p); vec3 n=normalize(cross(dy,dx)); if(n.z>0.0) n=-n;
        float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(0.0671,0.00584))))*6.283, R=0.75, r=R*uProj/p.z*0.5, occ=0.0;
        for(int i=0;i<10;i++){ float fi=(float(i)+0.5)/10.0, t=a+fi*15.08; vec2 o=vec2(cos(t)*uTx.x/uTx.y,sin(t))*r*fi; vec3 q=P(vUv+o)-p; float l=length(q); occ+=max(dot(n,q/max(l,0.001))-0.12,0.0)*smoothstep(R*1.8,0.0,l); }
        gl_FragColor=vec4(vec3(1.0-clamp(occ*0.26,0.0,0.82)*smoothstep(70.0,35.0,p.z)),1.0); }`, { tD: t(), uTx: v2(), uNear: { value: 0.1 }, uFar: { value: 1000 }, uProj: { value: 1 } });
    this.aoBlur = M('varying vec2 vUv; uniform sampler2D tA; uniform vec2 uTx; void main(){ float s=0.0; for(int x=-2;x<2;x++) for(int y=-2;y<2;y++) s+=texture2D(tA,vUv+(vec2(x,y)+0.5)*uTx).r; gl_FragColor=vec4(vec3(s/16.0),1.0); }', { tA: t(), uTx: v2() });
    this.bright = M('varying vec2 vUv; uniform sampler2D tC; uniform vec2 uTx; void main(){ vec3 c=vec3(0.0); float w=0.0; for(int i=0;i<4;i++){ vec2 o=vec2(i==0||i==2?-1.0:1.0,i<2?-1.0:1.0)*uTx; vec3 s=min(texture2D(tC,vUv+o).rgb,vec3(24.0)); float k=1.0/(1.0+max(s.r,max(s.g,s.b))); c+=s*k; w+=k; } c/=w; float b=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.05,2.6,b),1.0); }', { tC: t(), uTx: v2() });
    this.down = M('varying vec2 vUv; uniform sampler2D tC; uniform vec2 uTx; void main(){ vec3 c=texture2D(tC,vUv).rgb*4.0; c+=texture2D(tC,vUv+uTx).rgb+texture2D(tC,vUv-uTx).rgb+texture2D(tC,vUv+vec2(uTx.x,-uTx.y)).rgb+texture2D(tC,vUv+vec2(-uTx.x,uTx.y)).rgb; gl_FragColor=vec4(c/8.0,1.0); }', { tC: t(), uTx: v2() });
    this.up = M('varying vec2 vUv; uniform sampler2D tC,tB; uniform vec2 uTx; uniform float uK; void main(){ vec3 c=vec3(0.0); c+=texture2D(tC,vUv+vec2(-2.0,0.0)*uTx).rgb+texture2D(tC,vUv+vec2(2.0,0.0)*uTx).rgb+texture2D(tC,vUv+vec2(0.0,2.0)*uTx).rgb+texture2D(tC,vUv+vec2(0.0,-2.0)*uTx).rgb; c+=2.0*(texture2D(tC,vUv+uTx).rgb+texture2D(tC,vUv-uTx).rgb+texture2D(tC,vUv+vec2(uTx.x,-uTx.y)).rgb+texture2D(tC,vUv+vec2(-uTx.x,uTx.y)).rgb); gl_FragColor=vec4(texture2D(tB,vUv).rgb+c/12.0*uK,1.0); }', { tC: t(), tB: t(), uTx: v2(), uK: { value: 0.85 } });
    this.mask = M(`varying vec2 vUv; uniform sampler2D tC,tD; uniform vec2 uSun; uniform float uAsp; void main(){ float d=texture2D(tD,vUv).r; vec2 q=(vUv-uSun)*vec2(uAsp,1.0); float n=smoothstep(0.62,0.0,length(q)); vec3 c=min(texture2D(tC,vUv).rgb,vec3(3.5)); gl_FragColor=vec4(c*n*step(0.99995,d),1.0); }`, { tC: t(), tD: t(), uSun: v2(), uAsp: { value: 1 } });
    this.rays = M('varying vec2 vUv; uniform sampler2D tC; uniform vec2 uSun; uniform float uLen; void main(){ vec2 d=(uSun-vUv)*uLen/12.0, u=vUv; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(0.0671,0.00584)))); u+=d*j; vec3 s=vec3(0.0); float w=1.0,t=0.0; for(int i=0;i<12;i++){ s+=texture2D(tC,u).rgb*w; t+=w; u+=d; w*=0.93; } gl_FragColor=vec4(s/t,1.0); }', { tC: t(), uSun: v2(), uLen: { value: 0.9 } });
    this.final = M(/* glsl */`varying vec2 vUv; uniform sampler2D tC,tA,tB,tR; uniform float uExp,uBloom,uRays,uSpeed,uHurt,uAo,uTime,uFade,uSat; uniform vec3 uSunCol; uniform vec2 uRes;
      vec3 aces(vec3 x){ x*=0.72; return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 q=vUv-0.5; float r=length(q*vec2(uRes.x/uRes.y,1.0)*1.25); vec3 c;
        if(uSpeed>0.02){ c=vec3(0.0); vec2 d=-q*uSpeed*0.10*smoothstep(0.10,0.7,r); for(int i=0;i<6;i++) c+=texture2D(tC,vUv+d*(float(i)/5.0)).rgb; c/=6.0; } else c=texture2D(tC,vUv).rgb;
        c=min(c,vec3(60.0)); if(uAo>0.5) c*=mix(1.0,texture2D(tA,vUv).r,0.85); c+=texture2D(tB,vUv).rgb*uBloom; c+=texture2D(tR,vUv).rgb*uRays;
        c=aces(c*uExp); float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.0-2.0*c),0.22);                       // saturation and gentle contrast
        c+=vec3(0.020,0.004,-0.012)*smoothstep(0.35,0.9,l)+vec3(-0.008,0.002,0.018)*smoothstep(0.35,0.0,l);                                   // warm highs, cool lows
        if(uSpeed>0.05){ float a=atan(q.y,q.x)*26.0; float ln=smoothstep(0.86,1.0,h(vec2(floor(a),floor(uTime*18.0))))*smoothstep(0.42,0.85,r)*smoothstep(0.0,0.4,fract(a))*smoothstep(1.0,0.6,fract(a)); c+=ln*0.35*uSpeed; }
        c*=1.0-0.30*smoothstep(0.42,1.05,r); c=mix(c,vec3(0.85,0.08,0.05),uHurt*0.42*smoothstep(0.25,0.85,r)); c*=uFade; c=pow(max(c,0.0),vec3(1.0/2.2)); c+=(h(gl_FragCoord.xy+fract(uTime)*61.0)-0.5)/200.0; gl_FragColor=vec4(c,1.0); }`,
      { tC: t(), tA: t(), tB: t(), tR: t(), uExp: { value: 1 }, uBloom: { value: 0.6 }, uRays: { value: 0 }, uSpeed: { value: 0 }, uHurt: { value: 0 }, uAo: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uSat: { value: 1.12 }, uSunCol: { value: new THREE.Color() }, uRes: v2() });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true; this.sun = new THREE.Vector3(); this.setQuality(q);
  }
  setQuality(q) { this.q = q; if (this.w) this.resize(this.w, this.h); }
  resize(w, h) {
    this.w = w; this.h = h; this.dispose(); const q = this.q, H = { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }, T = (d, o = H) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), o);
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: q.ao || q.rays ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null }); if (q.ao) { this.a0 = T(2, { depthBuffer: false }); this.a1 = T(2, { depthBuffer: false }); } this.b = q.bloom ? [1, 2, 4, 8, 16].map(d => T(d * q.bloomFrom)) : []; this.u = q.bloom ? [1, 2, 4, 8].map(d => T(d * q.bloomFrom)) : []; if (q.rays) { this.g0 = T(4); this.g1 = T(4); }
  }
  dispose() { [this.rt, this.a0, this.a1, this.g0, this.g1, ...(this.b || []), ...(this.u || [])].forEach(t => { t?.depthTexture?.dispose(); t?.dispose(); }); this.rt = this.a0 = this.a1 = this.g0 = this.g1 = null; }
  #pass(m, out, set) { const u = m.uniforms; for (const k in set) set[k]?.isTexture || typeof set[k] === 'number' ? (u[k].value = set[k]) : u[k].value.copy(set[k]); this.quad.material = m; this.r.setRenderTarget(out); this.r.render(this.scene, this.cam); }
  render(scene, cam, o) {
    const r = this.r, q = this.q, { rt } = this, tx = (t, k = 1) => this._t.set(k / t.width, k / t.height); this._t ||= new THREE.Vector2(); this._s ||= new THREE.Vector2();
    r.setRenderTarget(rt); r.clear(); r.render(scene, cam); const col = rt.texture, dep = rt.depthTexture; const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    if (q.ao) { this.#pass(this.ao, this.a0, { tD: dep, uTx: this._t.set(this.h, this.w), uNear: cam.near, uFar: cam.far, uProj: 1 / Math.tan(cam.fov * Math.PI / 360) }); this.#pass(this.aoBlur, this.a1, { tA: this.a0.texture, uTx: tx(this.a0) }); }
    if (q.bloom) { this.#pass(this.bright, this.b[0], { tC: col, uTx: tx(rt) }); for (let i = 1; i < 5; i++) this.#pass(this.down, this.b[i], { tC: this.b[i - 1].texture, uTx: tx(this.b[i - 1]) }); let last = this.b[4]; for (let i = 3; i >= 0; i--) { this.#pass(this.up, this.u[i], { tC: last.texture, tB: this.b[i].texture, uTx: tx(last), uK: 0.9 }); last = this.u[i]; } }
    let rays = 0; if (q.rays) { this.sun.copy(o.sunDir).multiplyScalar(500).add(cam.position).project(cam); const f = o.sunDir.dot(this._f ||= new THREE.Vector3(), cam.getWorldDirection(this._f)); this._s.set(this.sun.x * 0.5 + 0.5, this.sun.y * 0.5 + 0.5); const off = Math.max(Math.abs(this.sun.x), Math.abs(this.sun.y)); if (f > 0 && off < 1.9) { rays = o.rays * THREE.MathUtils.smoothstep(1.9 - off, 0, 0.7); this.#pass(this.mask, this.g0, { tC: col, tD: dep, uSun: this._s, uAsp: this.w / this.h }); this.#pass(this.rays, this.g1, { tC: this.g0.texture, uSun: this._s, uLen: 0.85 }); this.#pass(this.rays, this.g0, { tC: this.g1.texture, uSun: this._s, uLen: 0.28 }); } }
    this.#pass(this.final, null, { tC: col, tA: q.ao ? this.a1.texture : this.black, uAo: q.ao ? 1 : 0, tB: q.bloom ? this.u[0].texture : this.black, uBloom: o.bloom, tR: rays ? this.g0.texture : this.black, uRays: rays, uExp: o.exposure, uSpeed: o.speed, uHurt: o.hurt, uTime: o.time, uFade: o.fade, uRes: this._t.set(this.w, this.h) }); r.shadowMap.autoUpdate = sh;
  }
}

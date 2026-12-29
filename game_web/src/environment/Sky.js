import * as THREE from 'three';
import { SKY_GLSL, FOG_GLSL } from '../rendering/materials.js';
import { fbm2, noise2, smooth } from '../util.js';

/** Sky dome (gradient, sun, drifting clouds, stars, aurora), far ranges and the ocean. */
export class Sky {
  constructor(U, noiseTex) {
    this.U = U; this.group = new THREE.Group();
    const dome = this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...U, uNoise: { value: noiseTex } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.0,1.0); gl_Position=p.xyww; }',
      fragmentShader: /* glsl */`varying vec3 vD; uniform float uTime; uniform sampler2D uNoise; ${SKY_GLSL}
        float h21(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5); }
        void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float m=max(dot(d,uSunDir),0.0);
          float disc=smoothstep(0.9988,0.9994,m); c+=uSunCol*disc*mix(6.0,2.6,uNight)*smoothstep(-0.02,0.03,d.y);
          c+=uSunCol*0.22*pow(m,260.0);
          if(d.y>0.0){ vec2 p=d.xz/(d.y+0.16);
            float n=texture2D(uNoise,p*0.045+vec2(uTime*0.0016,0.0)).a*0.60+texture2D(uNoise,p*0.13-vec2(uTime*0.0022,0.01)).a*0.30+texture2D(uNoise,p*0.37).a*0.12;
            float cl=smoothstep(0.62,0.80,n)*smoothstep(0.02,0.14,d.y); float lit=texture2D(uNoise,p*0.045+vec2(uTime*0.0016,0.0)+uSunDir.xz*0.012).a;
            vec3 cc=mix(uCloud,uCloud*vec3(0.70,0.62,0.80),smoothstep(0.35,0.8,lit)); cc+=uSunCol*0.5*pow(m,6.0); c=mix(c,cc,cl*0.82);
            if(uNight>0.5){ vec2 q=d.xz/(d.y+0.3)*70.0, i=floor(q); float s=h21(i); vec2 f=fract(q)-0.5; float tw=0.6+0.4*sin(uTime*2.0+s*60.0); c+=vec3(0.9,0.95,1.0)*step(0.955,s)*smoothstep(0.16,0.0,length(f))*tw*(1.0-cl)*2.0*smoothstep(0.05,0.3,d.y); }
            if(uAurora>0.5){ float a=0.0; vec2 q=d.xz/(d.y+0.25); for(int i=0;i<3;i++){ float fi=float(i); float w=texture2D(uNoise,vec2(q.x*0.05+uTime*0.002*(1.0+fi)+fi*0.31,q.y*0.012+fi*0.2)).a; float b=abs(q.y*0.22+(w-0.5)*2.6+0.35-fi*0.35); a+=exp(-b*7.0)*(0.55+0.45*sin(q.x*9.0+w*14.0+uTime*0.35)); }
              c+=mix(vec3(0.08,0.95,0.55),vec3(0.45,0.25,1.0),smoothstep(0.25,0.75,d.y))*a*0.72*smoothstep(0.03,0.22,d.y); } }
          gl_FragColor=vec4(c,1.0); }`,
    }));
    dome.frustumCulled = false; dome.renderOrder = 60;      // after everything solid: only visible sky is shaded
     this.group.add(dome);

    // ocean / sea of clouds far below, always at the same distance from the player
    this.ocean = new THREE.Mesh(new THREE.RingGeometry(60, 2600, 48, 10).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...U, uNoise: { value: noiseTex }, uA: { value: new THREE.Color('#1c8fa3') }, uB: { value: new THREE.Color('#0b4a6e') }, uCloudSea: { value: 0 }, uOff: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec3 vWP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`varying vec3 vWP; uniform float uTime,uCloudSea; uniform sampler2D uNoise; uniform vec3 uA,uB; uniform vec2 uOff; ${SKY_GLSL}
        void main(){ vec3 v=vWP-cameraPosition; float d=length(v); vec3 dir=v/d; vec2 p=(vWP.xz+uOff)*0.0045;
          vec4 a=texture2D(uNoise,p+uTime*0.003), b=texture2D(uNoise,p*2.7-uTime*0.004); vec3 n=normalize(vec3((a.r+b.r-1.0)*0.5,1.0,(a.g+b.g-1.0)*0.5));
          float f=0.05+0.95*pow(1.0-max(dot(-dir,n),0.0),5.0); vec3 r=reflect(dir,n); r.y=abs(r.y); vec3 c=mix(mix(uB,uA,a.a),skyBase(r),f);
          c+=uSunCol*pow(max(dot(r,uSunDir),0.0),90.0)*5.0;
          float cs=smoothstep(0.35,0.75,a.a*0.6+b.a*0.4); c=mix(c,mix(uB,uA,cs)+uSunCol*0.12*cs,uCloudSea);
          gl_FragColor=vec4(mix(c,skyBase(vec3(dir.x,0.01,dir.z)),smoothstep(250.0,2300.0,d)),1.0); }`,
    })); this.ocean.frustumCulled = false; this.ocean.renderOrder = 59; this.group.add(this.ocean);
    this.range = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { ...U, uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() } }, vertexColors: true,
      vertexShader: 'varying vec3 vWP,vN,vC; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWP=w.xyz; vN=normal; vC=color; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`varying vec3 vWP,vN,vC; uniform vec3 uShadowTint; ${SKY_GLSL} void main(){ vec3 v=vWP-cameraPosition; float d=length(v); vec3 dir=v/d; float l=max(dot(normalize(vN),uSunDir),0.0);
        vec3 c=vC*(uSunCol*l*1.5+uShadowTint*0.5+uMid*0.28); float k=0.38+0.46*smoothstep(500.0,1500.0,d); k=mix(k,1.0,0.55*smoothstep(70.0,-60.0,vWP.y)); gl_FragColor=vec4(mix(c,skyBase(vec3(dir.x,max(dir.y,0.02),dir.z)),k),1.0); }`,
    })); this.range.frustumCulled = false; this.range.renderOrder = 58; this.group.add(this.range);
  }
  setWorld(w) {
    const snow = w.biome === 'snow', o = this.ocean.material.uniforms; o.uA.value.set(w.ocean[0]); o.uB.value.set(w.ocean[1]); o.uCloudSea.value = snow ? 1 : 0;
    // ridged mountain ring: an island chain in the tropics, alpine peaks in the snow
    const g = new THREE.PlaneGeometry(1, 1, 200, 26), P = g.attributes.position, C = new Float32Array(P.count * 3), a = new THREE.Color(), b = new THREE.Color(), t = new THREE.Color();
    a.set(snow ? '#5b6b84' : '#2e5a34'); b.set(snow ? '#f4f8ff' : '#6f8f4a');
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) + 0.5, v = P.getY(i) + 0.5, an = u * Math.PI * 2, R = 520 + v * 900, x = Math.sin(an) * R, z = -Math.cos(an) * R;
      let r = 0, am = 0.55, f = 0.0021; for (let k = 0; k < 5; k++) { r += am * (1 - Math.abs(noise2(x * f + k * 7, z * f + 3))); am *= 0.5; f *= 2.1; }
      const env = Math.sin(Math.PI * Math.min(1, v * 1.15)), gap = snow ? 1 : smooth(0.02, 0.42, fbm2(x * 0.0016 + 4, z * 0.0016, 2) + 0.22);
      const h = (snow ? 330 : 190) * Math.pow(Math.max(0, r - 0.42), 1.5) * 1.55 * env * gap - 74; P.setXYZ(i, x, h, z);
      const s = smooth(snow ? 20 : 30, snow ? 95 : 110, h + 26 * noise2(x * 0.02, z * 0.02)); t.copy(a).lerp(b, s); C.set([t.r, t.g, t.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); const N = g.attributes.normal; if (N.getY(400) < 0) for (let i = 0; i < N.count * 3; i++) N.array[i] *= -1;
    this.range.geometry.dispose(); this.range.geometry = g; this.range.material.side = THREE.DoubleSide;
  }
  update(cam, y) { this.ocean.position.set(cam.x, y - 74, cam.z); this.range.position.set(cam.x, y, cam.z); this.ocean.material.uniforms.uOff.value.set(0, this.travel || 0); }
}
export { FOG_GLSL };

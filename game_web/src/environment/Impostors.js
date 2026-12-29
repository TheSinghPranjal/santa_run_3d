import * as THREE from 'three';
import { stylise } from '../rendering/materials.js';
import { Batch } from '../rendering/Batch.js';

/**
 * Distant trees. When a world loads, each tree is photographed once into a small
 * atlas (colour, plus surface direction so it still reacts to the light). Far
 * away it is drawn as one flat card that turns to the camera: two triangles
 * instead of hundreds, and every far tree in the world shares one draw call.
 */
export class Impostors {
  constructor(U, max, msaa) {
    this.U = U; this.u = { uIA: { value: null }, uIN: { value: null }, uCells: { value: 1 } };
    this.material = stylise(new THREE.MeshStandardMaterial({ alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.55, alphaToCoverage: msaa }), U, {
      leaf: true, rim: 0.10, key: 'impostor', shadow: 0.42, uniforms: this.u, vertexPars: 'attribute vec3 aCell; varying vec2 vIuv; varying vec3 vBr,vBf; uniform float uCells;',
      vertexMain: `{ vec3 o=vec3(0.0);
        #ifdef USE_INSTANCING
          o=instanceMatrix[3].xyz;
        #endif
        vec3 f=cameraPosition-(modelMatrix*vec4(o,1.0)).xyz; f.y=0.0; f=normalize(f+vec3(0.0,0.0,1e-4)); vBf=f; vBr=vec3(f.z,0.0,-f.x); vIuv=vec2((position.x*0.5+0.5+aCell.x)/uCells,position.y*0.5+0.5); transformed=vBr*position.x*aCell.y+vec3(0.0,aCell.z+position.y*aCell.y,0.0); }`,
      fragmentPars: 'varying vec2 vIuv; varying vec3 vBr,vBf; uniform sampler2D uIA,uIN; float vLeaf;',
      colorMain: 'vec4 ia=texture2D(uIA,vIuv); vec3 ic=ia.rgb/max(ia.a,0.04); diffuseColor=vec4(ic*ic,min(ia.a*1.3,1.0));',
      normalMain: '{ vec4 nt=texture2D(uIN,vIuv)/max(ia.a,0.04); vLeaf=nt.a; vec3 nb=nt.rgb*2.0-1.0; normal=normalize((viewMatrix*vec4(vBr*nb.x+vec3(0.0,nb.y,0.0)+vBf*nb.z,0.0)).xyz); }',
    });
    const g = this.geo = new THREE.PlaneGeometry(2, 2); this.cells = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCell', this.cells); this.batch = new Batch(g, this.material, max, { receive: false }); this.mesh = this.batch.mesh; this.m = new Float32Array(16); this.m[15] = 1;
    this.shot = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: true, blending: THREE.NoBlending, uniforms: { uMap: { value: null }, uMode: { value: 0 }, uSnowy: U.uSnowy },
      vertexShader: 'attribute float aLeaf; varying vec2 vU; varying vec3 vC,vN,vP; varying float vL; void main(){ vU=uv; vC=color; vN=normal; vP=position; vL=aLeaf; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vU; varying vec3 vC,vN,vP; varying float vL; uniform sampler2D uMap; uniform float uMode,uSnowy; void main(){ vec4 t=texture2D(uMap,vU); if(t.a<0.42) discard; vec3 c=t.rgb*vC;
        if(uSnowy>0.5){ float n=fract(sin(dot(floor(vU*220.0),vec2(12.9,78.2)))*43758.5); float sn=smoothstep(0.30,0.62,c.g*1.2+0.30*n+0.20*sin(vP.y*3.0+vP.x*2.0)); c=mix(c*vec3(0.8,0.95,1.0),vec3(0.90,0.95,1.0),sn*0.88*vL); }
        gl_FragColor=uMode<0.5?vec4(sqrt(clamp(c,0.0,1.0)),1.0):vec4(normalize(gl_FrontFacing?vN:-vN)*0.5+0.5,vL); }` });
  }
  /** Photograph the trees. Returns one cell description per tree. */
  bake(renderer, trees, map, size) {
    this.free(); const n = trees.length, T = () => new THREE.WebGLRenderTarget(size * n, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), old = renderer.getRenderTarget(), scene = new THREE.Scene(), mesh = new THREE.Mesh(trees[0], this.shot), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100); mesh.frustumCulled = false; scene.add(mesh); this.shot.uniforms.uMap.value = map; this.rts = [T(), T()];
    const cells = trees.map((g, i) => { g.computeBoundingBox(); const b = g.boundingBox, cy = (b.max.y + b.min.y) / 2, half = Math.max((b.max.y - b.min.y) / 2, b.max.x, -b.min.x) * 1.05; return { i, half, cy }; });
    this.rts.forEach((rt, mode) => { this.shot.uniforms.uMode.value = mode; rt.scissorTest = true; cells.forEach(({ i, half, cy }) => { mesh.geometry = trees[i]; cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.position.set(0, cy, 50); cam.updateProjectionMatrix(); rt.viewport.set(i * size, 0, size, size); rt.scissor.set(i * size, 0, size, size); renderer.setRenderTarget(rt); renderer.setClearAlpha(0); renderer.clear(); renderer.render(scene, cam); }); });
    renderer.setRenderTarget(old); this.u.uIA.value = this.rts[0].texture; this.u.uIN.value = this.rts[1].texture; this.u.uCells.value = n; return cells;
  }
  begin() { this.batch.begin(); }
  push(M, o, cell) { const b = this.batch; if (b.n >= b.max) return; const m = this.m, s = Math.hypot(M[o], M[o + 1], M[o + 2]), k = b.n * 3, c = this.cells.array; m[0] = m[5] = m[10] = s; m[12] = M[o + 12]; m[13] = M[o + 13]; m[14] = M[o + 14]; c[k] = cell.i; c[k + 1] = cell.half; c[k + 2] = cell.cy; b.push(m); }
  end() { this.batch.end(); if (this.batch.n) { this.cells.clearUpdateRanges(); this.cells.addUpdateRange(0, this.batch.n * 3); this.cells.needsUpdate = true; } }
  free() { this.rts?.forEach(t => t.dispose()); this.rts = null; }
}

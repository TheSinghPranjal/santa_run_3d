import * as THREE from 'three';
import { WIND_GLSL } from '../environment/WindSimulation.js';

const c = v => new THREE.Color(v);
/** Uniforms shared by every material in the game. */
export function makeUniforms() {
  return {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector4(1, 0, 1, 0) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.3, -0.8).normalize() }, uSunCol: { value: c('#ffbf73') },
    uZenith: { value: c('#2f6fb0') }, uMid: { value: c('#8fb9c9') }, uHorizon: { value: c('#ffcf8a') }, uGlow: { value: c('#ff9a45') }, uCloud: { value: c('#ffe2bd') },
    uNight: { value: 0 }, uAurora: { value: 0 },
    uFog: { value: new THREE.Vector4(0.005, 0.045, 0, 420) },     // density, height falloff, ground height, far
    uFogCol: { value: c('#f3c795') }, uShadowTint: { value: c('#5a4a86') },
    uPlayer: { value: new THREE.Vector3() }, uBaked: { value: 0 } /* 1 = baked scenery shadows everywhere */, uLantern: { value: c('#ff9d3c') }, uSnowy: { value: 0 },
  };
}

/** Sky colour in any direction. Used by the dome, the fog and the water, so they always agree. */
export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir,uSunCol,uZenith,uMid,uHorizon,uGlow,uCloud; uniform float uNight,uAurora;
vec3 skyBase(vec3 d){ float h=max(d.y,0.0); vec3 s=mix(uHorizon,uMid,smoothstep(0.01,0.15,h)); s=mix(s,uZenith,smoothstep(0.07,0.50,h));
  float m=max(dot(normalize(vec3(d.x,max(d.y,-0.02),d.z)),uSunDir),0.0); s=mix(s,uGlow,0.56*pow(m,12.0)*(1.0-0.75*smoothstep(0.02,0.45,h))); s+=uSunCol*0.42*pow(m,60.0); return s; }`;
export const FOG_GLSL = /* glsl */`
uniform vec4 uFog; uniform vec3 uFogCol;
vec3 atmosphere(vec3 col, vec3 wp){ vec3 v=wp-cameraPosition; float d=length(v); vec3 dir=v/max(d,0.001);
  float hy=max(0.0,wp.y-uFog.z), f=1.0-exp(-d*uFog.x*(0.45+0.9*exp(-hy*uFog.y))); f=max(f,smoothstep(uFog.w*0.62,uFog.w*0.97,d));
  vec3 fc=mix(uFogCol,skyBase(dir),0.55+0.45*smoothstep(uFog.w*0.4,uFog.w*0.95,d));
  float m=max(dot(dir,uSunDir),0.0); fc+=uSunCol*0.13*pow(m,9.0);          // light scattering in the haze
  return mix(col,fc,clamp(f,0.0,1.0)); }`;

/**
 * Turns a standard PBR material into the game's stylised look: rim light,
 * coloured shadows, translucent leaves, wind motion and sun-lit haze.
 *  opts.wind     sway with attribute aWind (x bend, y flutter, z phase)
 *  opts.leaf     light shining through leaves
 *  opts.props    attribute aMat (roughness, metalness, glow, wood grain)
 */
export function stylise(mat, U, opts = {}) {
  mat.fog = false;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, opts.uniforms || {});
    const vs = opts.skinnedAttr || '';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vOP; ${opts.wind ? 'attribute vec3 aWind;' + WIND_GLSL : ''} ${opts.props ? 'attribute vec4 aMat; varying vec4 vMat;' : ''} ${opts.vertexPars || ''} ${vs}`)
      .replace('#include <project_vertex>', `
      vOP=position; ${opts.props ? 'vMat=aMat;' : ''}
      ${opts.wind ? WIND_VERTEX : ''} ${opts.vertexMain || ''}
      { vec4 wp=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
      #endif
      vWP=(modelMatrix*wp).xyz; }
      #include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vOP; uniform vec3 uShadowTint,uLantern; ${opts.wind ? '' : 'uniform float uTime;'} ${opts.props ? 'varying vec4 vMat;' : ''} ${SKY_GLSL}${FOG_GLSL}
      ${opts.fragmentPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${opts.props ? PROP_COLOR : ''} ${opts.colorMain || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${opts.props ? 'roughnessFactor=vMat.x;' : ''} ${opts.roughMain || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      ${opts.props ? 'metalnessFactor=vMat.y;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${opts.normalMain || ''}`)
      .replace('#include <opaque_fragment>', `
      { vec3 V=normalize(vViewPosition), Vw=normalize(cameraPosition-vWP), Nw=inverseTransformDirection(normal,viewMatrix);
        float lum=dot(outgoingLight,vec3(0.299,0.587,0.114)), dl=dot(diffuseColor.rgb,vec3(0.333));
        outgoingLight+=diffuseColor.rgb*uShadowTint*${opts.shadow ?? '0.34'}*(1.0-smoothstep(0.0,0.55*dl+0.08,lum));     // cool, never-black shadows
        float rim=pow(1.0-max(dot(normal,V),0.0),3.0), back=max(dot(-Vw,uSunDir),0.0);
        outgoingLight+=uSunCol*rim*(${opts.rim ?? '0.22'}+0.55*${opts.rim ?? '0.22'}*back)*(0.35+0.65*max(Nw.y+0.25,0.0));
        ${opts.leaf ? 'outgoingLight+=diffuseColor.rgb*uSunCol*(vec3(1.05,1.15,0.35)*(0.30+1.5*pow(back,2.5)))*vLeaf*0.62;' : ''}
        ${opts.props ? 'outgoingLight+=diffuseColor.rgb*vMat.z*6.0;' : ''}
        ${opts.lightMain || ''} }
      #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=atmosphere(gl_FragColor.rgb,vWP);');
    // the fog chunk runs after tone mapping in three's order; we render to a linear buffer so that is fine
    if (!sh.fragmentShader.includes('atmosphere(gl_FragColor')) sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=atmosphere(gl_FragColor.rgb,vWP);\n#include <tonemapping_fragment>');
  };
  mat.customProgramCacheKey = () => 'st' + JSON.stringify([opts.wind, opts.leaf, opts.props, opts.rim, opts.key]);
  return mat;
}
const WIND_VERTEX = /* glsl */`
{ vec3 org=vec3(0.0); mat3 im=mat3(1.0); float sc=1.0;
  #ifdef USE_INSTANCING
    org=instanceMatrix[3].xyz; im=mat3(instanceMatrix); sc=dot(im[0],im[0]);
  #endif
  org=(modelMatrix*vec4(org,1.0)).xyz; float g=gustAt(org.xz);
  vec3 w=transpose(im)*vec3(uWind.x,0.0,uWind.y)/sc;
  float fl=sin(uTime*(3.2+aWind.z*2.0)+aWind.z*31.0+position.x*1.7+position.y*1.3)*aWind.y;
  float sway=aWind.x*(g*0.8+0.16*sin(uTime*1.35+org.x*0.6+aWind.z*3.0)*g);
  transformed+=w*(sway+fl*0.42*g); transformed.y+=fl*0.30*g-abs(sway)*0.12; }`;
const PROP_COLOR = /* glsl */`
{ if(vMat.w>0.01){ vec3 q=vOP*vec3(1.0,1.0,1.0); float r=sin(q.x*23.0+sin(q.y*5.0+q.z*3.1)*2.2+q.z*31.0)*0.5+0.5, k=fract(sin(dot(floor(q.xz*6.0),vec2(12.9,78.2)))*437.5);
  diffuseColor.rgb*=mix(1.0,0.72+0.34*r+0.10*k,vMat.w); } }`;

/** Depth material so masked, swaying leaves also cast masked, swaying shadows. */
export function foliageDepth(U, map) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWind;' + WIND_GLSL).replace('#include <project_vertex>', WIND_VERTEX + '\n#include <project_vertex>'); };
  m.customProgramCacheKey = () => 'foliageDepth'; return m;
}

/** Shared material for every built object: colour, roughness, metal, glow and wood grain per vertex. */
export const makePropMaterial = (U, o = {}) => stylise(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, envMapIntensity: 0.9, ...o }), U, { props: true, rim: 0.2, key: 'prop' });

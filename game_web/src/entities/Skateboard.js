import * as THREE from 'three';
import { Kit } from '../rendering/GeometryKit.js';
import { stylise } from '../rendering/materials.js';
import { BOARDS } from '../config.js';
import { smooth } from '../util.js';

const LEN = 2.06, WID = 0.52;
/** Top/bottom artwork drawn for each board. */
function art(b, under) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'), D = b.deck, E = b.deck2; g.fillStyle = under ? E : D; g.fillRect(0, 0, 128, 512); const F = under ? D : E;
  g.fillStyle = F; g.strokeStyle = F;
  const star = (x, y, R, n = 5, k = 0.45) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i % 2 ? R * k : R, a = i * Math.PI / n; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.fill(); };
  if (b.art === 'stripes') { for (const x of [18, 100]) g.fillRect(x, 0, 10, 512); star(64, 256, 40); star(64, 120, 18); star(64, 392, 18); }
  if (b.art === 'candy') { for (let i = -4; i < 20; i++) { g.save(); g.translate(0, i * 60); g.rotate(-0.6); g.fillRect(-60, 0, 300, 24); g.restore(); } g.fillStyle = b.edge; g.beginPath(); g.arc(64, 256, 44, 0, 7); g.fill(); g.fillStyle = b.deck; star(64, 256, 30, 6, 0.4); }
  if (b.art === 'ice') { const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, '#eefcff'); q.addColorStop(0.5, b.deck); q.addColorStop(1, '#2d8fd0'); g.fillStyle = q; g.fillRect(0, 0, 128, 512); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; for (const y of [130, 256, 382]) for (let i = 0; i < 6; i++) { g.save(); g.translate(64, y); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -46); g.moveTo(0, -26); g.lineTo(13, -38); g.moveTo(0, -26); g.lineTo(-13, -38); g.stroke(); g.restore(); } }
  if (b.art === 'star') { const q = g.createLinearGradient(0, 0, 128, 512); q.addColorStop(0, '#fff3b8'); q.addColorStop(0.45, b.deck); q.addColorStop(1, '#9a6208'); g.fillStyle = q; g.fillRect(0, 0, 128, 512); g.fillStyle = '#fff8d6'; star(64, 256, 52, 8, 0.5); star(64, 110, 22); star(64, 402, 22); }
  if (b.art === 'grid') { g.lineWidth = 3; for (let y = 0; y < 512; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } for (let x = 0; x <= 128; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } g.fillStyle = b.edge; star(64, 256, 44, 4, 0.35); }
  if (b.art === 'aurora') { for (let i = 0; i < 5; i++) { const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, 'rgba(73,255,176,.0)'); q.addColorStop(0.5, i % 2 ? 'rgba(169,140,255,.75)' : 'rgba(73,255,176,.75)'); q.addColorStop(1, 'rgba(73,255,176,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-10 + i * 28, 0); g.bezierCurveTo(40 + i * 28, 170, -40 + i * 28, 340, 20 + i * 28, 512); g.lineTo(44 + i * 28, 512); g.bezierCurveTo(-10 + i * 28, 340, 70 + i * 28, 170, 16 + i * 28, 0); g.fill(); } g.fillStyle = '#fff'; for (let i = 0; i < 30; i++) g.fillRect((i * 53) % 128, (i * 97) % 512, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Snow/skate hybrid deck: concave, kicked nose and tail, bevelled ply edge. */
function deckGeometry(side) {
  const nx = 10, nz = 44, P = [], U = [], I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const t = j / nz * 2 - 1, u = i / nx * 2 - 1, r = Math.abs(t), w = WID / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (r - 0.66) / 0.34), 2.3)), 0.5) * (1 - 0.05 * Math.cos(t * 3)); const kick = 0.17 * Math.pow(Math.max(0, (r - 0.62) / 0.38), 1.7); P.push(u * w, kick + 0.022 * u * u + side * 0.021, t * LEN / 2); U.push(u * 0.5 + 0.5, t * 0.5 + 0.5); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; side > 0 ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function edgeGeometry() { const top = deckGeometry(1), bot = deckGeometry(-1), nx = 10, nz = 44, P = [], I = [], ring = []; for (let j = 0; j <= nz; j++) ring.push(j * (nx + 1)); for (let j = nz; j >= 0; j--) ring.push(j * (nx + 1) + nx); for (const k of ring) { P.push(top.attributes.position.getX(k), top.attributes.position.getY(k), top.attributes.position.getZ(k)); P.push(bot.attributes.position.getX(k), bot.attributes.position.getY(k), bot.attributes.position.getZ(k)); } const n = ring.length; for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; I.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }

export class Skateboard {
  static TOP = 0.215; // height of the deck above the ground
  constructor(U) {
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.body.position.y = 0.175;
    const mk = o => stylise(new THREE.MeshStandardMaterial({ roughness: 0.38, envMapIntensity: 1, side: THREE.DoubleSide, ...o }), U, { rim: 0.25, key: 'board' });
    this.top = new THREE.Mesh(deckGeometry(1), mk()); this.bot = new THREE.Mesh(deckGeometry(-1), mk()); this.edge = new THREE.Mesh(edgeGeometry(), mk({ roughness: 0.5 }));
    const k = new Kit(), M = { color: '#b9c0c9', rough: 0.28, metal: 0.95 }; for (const z of [0.56, -0.56]) { k.box(0.15, 0.03, 0.24, M, { p: [0, -0.035, z] }, 0.01); k.add(new THREE.CylinderGeometry(0.05, 0.075, 0.07, 10), { color: '#e2553d', rough: 0.6 }, { p: [0, -0.065, z] }); k.cyl(0.022, 0.022, 0.4, M, { p: [0, -0.1, z], r: [0, 0, Math.PI / 2] }, 8); k.box(0.2, 0.04, 0.05, M, { p: [0, -0.09, z] }, 0.015); for (const [a, b] of [[0.05, 0.08], [-0.05, 0.08], [0.05, -0.08], [-0.05, -0.08]]) k.cyl(0.012, 0.012, 0.03, M, { p: [a, 0.022, z + b] }, 6); }
    this.trucks = new THREE.Mesh(k.build(), null); this.wheels = []; this.wheelMat = mk({ roughness: 0.42 });
    const wg = new THREE.LatheGeometry([[0.0, -0.045], [0.03, -0.045], [0.034, -0.03], [0.055, -0.043], [0.07, -0.028], [0.072, 0.028], [0.055, 0.043], [0.034, 0.03], [0.03, 0.045], [0, 0.045]].map(p => new THREE.Vector2(...p)), 20).rotateZ(Math.PI / 2);
    for (const x of [0.2, -0.2]) for (const z of [0.56, -0.56]) { const w = new THREE.Mesh(wg, this.wheelMat); w.position.set(x, -0.1, z); this.wheels.push(w); this.body.add(w); }
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uP: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec2 v; uniform vec3 uC; uniform float uP; void main(){ float d=1.0-smoothstep(0.0,1.0,length(v)); gl_FragColor=vec4(uC*uP*d*d,1.0); }' })); this.glow.rotation.x = -Math.PI / 2; this.glow.position.y = 0.05; this.group.add(this.glow);
    this.body.add(this.top, this.bot, this.edge, this.trucks); for (const m of [this.top, this.bot, this.edge, this.trucks, ...this.wheels]) { m.castShadow = true; m.receiveShadow = true; }
  }
  setPropMaterial(m) { this.trucks.material = m; }
  equip(id) {
    const b = BOARDS[id] || BOARDS.classic; for (const [m, u] of [[this.top, 0], [this.bot, 1]]) { m.material.map?.dispose(); m.material.map = art(b, u); m.material.metalness = b.metal || 0; m.material.roughness = b.metal ? 0.25 : 0.4; m.material.emissive.set(b.glowPower > 0.8 ? '#ffffff' : '#000000'); m.material.emissiveMap = b.glowPower > 0.8 ? m.material.map : null; m.material.emissiveIntensity = 0.55; m.material.needsUpdate = true; }
    this.edge.material.color.set(b.edge); this.edge.material.emissive.set(b.glow); this.edge.material.emissiveIntensity = b.glowPower * 1.6; this.wheelMat.color.set(b.wheel); this.wheelMat.emissive.set(b.glow); this.wheelMat.emissiveIntensity = b.glowPower * 0.8; this.glow.material.uniforms.uC.value.set(b.glow); this.glow.material.uniforms.uP.value = b.glowPower * 0.55; this.data = b;
  }
  spin(d) { for (const w of this.wheels) w.rotation.x -= d / 0.072; }
}
export { smooth };

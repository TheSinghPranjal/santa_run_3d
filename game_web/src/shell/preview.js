// Minimal HTML shell so the 3D game can be played in any browser. The mobile
// app does not use this file: there, Flutter draws every menu and the HUD.
import '../main.js';
import { WORLDS, POWERS } from '../config.js';
const $ = i => document.getElementById(i), g = globalThis.__game, br = globalThis.__bridge, show = id => ['home', 'hud', 'over'].forEach(k => { $(k).hidden = k !== id; });
let world = 'tropical', paused = false;
$('how').innerHTML = matchMedia('(pointer:coarse)').matches ? 'Drag to steer. Tap to jump. Hold Drift to carve hard.' : 'Arrow keys or drag to steer. Space jumps. Hold Shift to drift. E uses a power.';
globalThis.__progress = p => { document.querySelector('#load i').style.width = p * 100 + '%'; };
globalThis.__ready = () => { $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 550); show('home'); };
for (const [id, w] of Object.entries(WORLDS)) { const b = document.createElement('button'); b.textContent = w.label; b.setAttribute('aria-pressed', id === world); b.onclick = () => { world = id; [...$('worlds').children].forEach(x => x.setAttribute('aria-pressed', x === b)); setTimeout(() => { g.applyWorld(id); g.state = 'loading'; g.showcase('home'); }, 20); }; $('worlds').append(b); }
const play = () => { $('pause').textContent = 'Pause'; paused = false; show('hud'); g.startRun({ world }); g.canvas.focus(); };
$('play').onclick = play; $('again').onclick = play; $('menu').onclick = () => { g.audio.pause(false); g.showcase('home'); show('home'); };
$('revive').onclick = () => { if (paused) { g.resume(); } else g.revive(); paused = false; show('hud'); }; $('pause').onclick = () => g.togglePause();
const hold = (el, a, b) => { el.onpointerdown = e => { e.preventDefault(); el.setPointerCapture(e.pointerId); a(); }; if (b) el.onpointerup = el.onpointercancel = b; }; hold($('jump'), () => g.jump()); hold($('drift'), () => g.setDrift(true), () => g.setDrift(false)); hold($('power'), () => g.activatePower());
g.input.attachBrowser(g.canvas, g); g.canvas.tabIndex = 0;
const stats = r => { $('st').innerHTML = [['Distance', r.distance + ' m'], ['Score', r.score.toLocaleString()], ['Coins', r.coinsEarned], ['Best drift', r.bestDrift + ' s']].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join(''); };
br.listener = m => { const d = m.data;
  if (m.type === 'distanceUpdated') { $('d').textContent = d.distance; $('c').textContent = d.coins; $('g').textContent = d.gifts; $('s').textContent = Math.round(d.speed * 3.6); $('h').innerHTML = [0, 1, 2].map(i => `<span class="${i < d.lives ? '' : 'x'}"></span>`).join(''); $('m').textContent = d.multiplier > 1.05 ? 'Drift ×' + d.multiplier.toFixed(1) : ''; $('power').disabled = !d.slot; $('power').textContent = d.slot ? POWERS[d.slot].label.split(' ').pop() : 'Power'; $('pw').innerHTML = d.powers.map(p => `<div>${POWERS[p.id].label}<u style="width:${100 * p.left / p.total}%;background:${POWERS[p.id].color}"></u></div>`).join(''); }
  if (m.type === 'gameOver') { $('ot').textContent = 'Wipeout!'; $('revive').textContent = 'Keep going'; $('revive').hidden = !d.canRevive; stats(d); show('over'); }
  if (m.type === 'paused' && g.run) { paused = true; $('ot').textContent = 'Paused'; $('revive').textContent = 'Resume'; $('revive').hidden = false; stats(g.stats()); show('over'); } };

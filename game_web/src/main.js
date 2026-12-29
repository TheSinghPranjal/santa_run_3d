import { GameManager } from './game/GameManager.js';
import { Bridge } from './bridge/Bridge.js';

const canvas = document.getElementById('game'), bridge = new Bridge(), q = new URLSearchParams(location.search);
const mem = navigator.deviceMemory || 6, cores = navigator.hardwareConcurrency || 6;
const game = new GameManager(canvas, bridge, { quality: q.get('q') || (mem <= 3 || cores <= 4 ? 'low' : matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'), auto: !q.has('q'), capture: q.has('capture') });
globalThis.__game = game; globalThis.__bridge = bridge; globalThis.__iframe = q.has('embed');

// Flutter -> game
bridge.on('startGame', d => game.startRun(d));
bridge.on('pauseGame', () => game.pause());
bridge.on('resumeGame', () => game.resume());
bridge.on('restartGame', () => game.restart());
bridge.on('reviveGame', () => game.revive());
bridge.on('showcase', d => { if (d.world && d.world !== game.worldId) { game.applyWorld(d.world); game.state = 'loading'; } game.showcase(d.view); });
bridge.on('equip', d => { if (d.outfit) game.santa.equip(d.outfit); if (d.board) game.santa.board.equip(d.board); if (d.trail) game.fx.setTrail(d.trail); });
bridge.on('setControlMode', d => game.input.setMode(d.mode));
bridge.on('updateGyroInput', d => { game.input.gyro = Math.max(-1, Math.min(1, +d.x || 0)); });
bridge.on('touch', d => { const i = game.input; if (d.phase === 'down') i.dragStart(d.x, game.physics.lat); else if (d.phase === 'move') i.dragMove(d.x); else i.dragEnd(); });
bridge.on('jump', () => game.jump());
bridge.on('setDrift', d => game.setDrift(d.on));
bridge.on('activatePower', () => game.activatePower());
bridge.on('setSensitivity', d => { game.input.sens = Math.max(0.3, Math.min(2.5, +d.value || 1)); });
bridge.on('setCamera', d => game.cam.configure(d));
bridge.on('setAudio', d => { game.audio.settings(d); game.audio.start(); });
bridge.on('updateGraphicsQuality', d => game.setQuality(d.quality));
bridge.on('setBackground', d => game.setBackground(!!d.background, !!d.music));
if (q.has('embed')) addEventListener('message', e => { if (typeof e.data === 'string') globalThis.santaReceive(e.data); });
bridge.on('turntable', d => { game.turn = (game.turn || 0) + (+d.dx || 0); });

let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => game.post && game.resize(), 60); });
document.addEventListener('visibilitychange', () => game.setBackground(document.hidden));
game.load(p => { bridge.send('loadProgress', { value: +p.toFixed(2) }); globalThis.__progress?.(p); }).then(() => { game.ready = true; bridge.send('gameReady', { protocol: 1, quality: game.tier }); globalThis.__ready?.(game); }).catch(e => { console.error(e); bridge.send('error', { code: 'load_failed', message: String(e?.stack || e) }); });

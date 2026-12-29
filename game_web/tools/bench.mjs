// Measures the built game in headless Chrome on a phone-sized screen with a slowed CPU.
//   npm run bench                         tropical, medium quality
//   npm run bench -- --world=snow --quality=low --html=/path/to/other/index.html --shots=/some/folder
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const html = resolve(arg('html', fileURLToPath(new URL('../../assets/game/index.html', import.meta.url)))), world = arg('world', 'tropical'), quality = arg('quality', 'medium'), frames = +arg('frames', 900), cpu = +arg('cpu', 4), shots = arg('shots', '');
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', dir = mkdtempSync(join(tmpdir(), 'santa-bench-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--use-angle=metal', '--enable-gpu', '--window-size=412,892', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let ws; const errors = [];
try {
  const url = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); proc.on('exit', () => no(new Error('Chrome did not start'))); });
  ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; }); let id = 0; const wait = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 1500)); };
  const raw = (method, params = {}, sessionId) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { result: { targetId } } = await raw('Target.createTarget', { url: 'about:blank' }), { result: { sessionId } } = await raw('Target.attachToTarget', { targetId, flatten: true }), send = (m, p) => raw(m, p, sessionId);
  const run = async f => { const r = await send('Runtime.evaluate', { expression: f, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 892, deviceScaleFactor: 3, mobile: true });
  await send('Page.navigate', { url: `${pathToFileURL(html)}?q=${quality}&capture` });
  for (let i = 0; !(await run('!!globalThis.__game?.ready')); i++) { if (i > 300 || errors.some(e => /Error/.test(e))) throw new Error('game did not load: ' + errors.join('\n')); await new Promise(r => setTimeout(r, 100)); }
  await run(`(()=>{ const g=__game; g.stopLoop(); g.manual=true; let a=7; Math.random=()=>{ a=(a*16807)%2147483647; return a/2147483647; }; g.startRun({ world:'${world}', seed:5 }); g.run.distance=2500; const gl=g.renderer.getContext(), px=new Uint8Array(4);
    globalThis.__tick=()=>{ g.inv=1e9; const q=Math.sin(g.time*0.8); g.input.gyro=q; g.step(1/60); g.santa.root.visible=true; g.render(); }; globalThis.__sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); })()`);
  const shot = async n => { if (!shots) return; const d = await run(`(()=>{ __tick(); return __game.canvas.toDataURL('image/jpeg',0.92).split(',')[1]; })()`); writeFileSync(join(shots, `${n}.jpg`), Buffer.from(d, 'base64')); };
  // The first frames of a run show shader-compile hitches, so they are reported on their own.
  await send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const measure = n => run(`(async()=>{ const T=[],C=[],R=[],t0=__game.pl.s; for(let i=0;i<${n};i++){ const a=performance.now(); __tick(); const b=performance.now(); __sync(); const c=performance.now(); C.push(b-a); T.push(c-a); const q=__game.renderer.info.render; R.push([q.calls,q.triangles]); if(i%30===29) await new Promise(r=>setTimeout(r)); }
    const s=a=>[...a].sort((x,y)=>x-y), p=(a,k)=>+s(a)[Math.min(a.length-1,Math.floor(a.length*k))].toFixed(2), m=a=>+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2); return { metres:Math.round(__game.pl.s-t0), frame:{ mean:m(T), p95:p(T,0.95), p99:p(T,0.99), worst:p(T,1) }, js:{ mean:m(C), p99:p(C,0.99), worst:p(C,1) }, over16ms:T.filter(x=>x>16.7).length, drawCalls:Math.round(m(R.map(x=>x[0]))), triangles:Math.round(m(R.map(x=>x[1]))) }; })()`);
  const start = await measure(90); await shot(`${world}-${quality}-a`); const steady = await measure(frames); await shot(`${world}-${quality}-b`); await measure(200); await shot(`${world}-${quality}-c`);
  console.log(JSON.stringify({ world, quality, cpuSlowdown: cpu, firstFrames: start, steady, errors: [...new Set(errors)] }, null, 1).replace(/\n\s{2,}/g, ' '));
} finally { ws?.close(); proc.kill(); await new Promise(r => setTimeout(r, 300)); rmSync(dir, { recursive: true, force: true }); }

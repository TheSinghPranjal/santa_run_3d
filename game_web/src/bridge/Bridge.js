import { PROTOCOL_VERSION } from '../config.js';

/**
 * Versioned JSON messages between Flutter and the game. See docs/BRIDGE.md.
 *   { v: 1, type: 'coinCollected', seq: 42, data: { ... } }
 * Frequent values are merged and flushed ten times a second.
 */
export class Bridge {
  constructor() { this.seq = 0; this.handlers = {}; this.batch = {}; this.last = 0; globalThis.santaReceive = m => this.receive(m); }
  on(type, fn) { this.handlers[type] = fn; }
  receive(raw) {
    let list; try { list = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return this.send('error', { code: 'bad_json' }); }
    for (const m of Array.isArray(list) ? list : [list]) {
      if (!m || m.v !== PROTOCOL_VERSION) { this.send('error', { code: 'version', expected: PROTOCOL_VERSION, got: m?.v }); continue; }
      const h = this.handlers[m.type]; if (!h) { this.send('error', { code: 'unknown_type', type: m.type }); continue; } try { h(m.data || {}); } catch (e) { this.send('error', { code: 'handler', type: m.type, message: String(e?.message || e) }); }
    }
  }
  send(type, data = {}) { const m = { v: PROTOCOL_VERSION, type, seq: ++this.seq, data }; const s = JSON.stringify(m); if (globalThis.SantaChannel?.postMessage) globalThis.SantaChannel.postMessage(s); else if (globalThis.parent && globalThis.parent !== globalThis && globalThis.__iframe) globalThis.parent.postMessage(s, '*'); this.listener?.(m); }
  /** Merge counters (coins) until the next flush. */
  add(type, key, n, extra) { const b = (this.batch[type] ||= {}); b[key] = (b[key] || 0) + n; if (extra) Object.assign(b, extra); }
  set(type, data) { this.batch[type] = { ...this.batch[type], ...data }; }
  flush(now, force) { if (!force && now - this.last < 100) return; this.last = now; for (const [t, d] of Object.entries(this.batch)) this.send(t, d); this.batch = {}; }
}

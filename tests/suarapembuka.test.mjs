// Suara pembuka: disintesis Web Audio (tanpa file), bunyi kalau AudioContext boleh jalan, diam kalau diblokir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts } from './_util.mjs';
const src = html();
const intro = inlineScripts(src).find(c => c.includes("getElementById('intro')"));
function mockAC(state) {
  const log = { osc: 0, started: 0, closed: 0, ramps: [] };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime(v) { log.ramps.push(['lin', v]); }, exponentialRampToValueAtTime(v) { if (!(v > 0)) throw new Error('exp ramp ke ' + v); log.ramps.push(['exp', v]); }, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, gain: param(), frequency: param(), Q: param(), type: '' });
  class AC {
    constructor() { this.state = state; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; log.ctx = this; }
    resume() { return Promise.resolve(); }
    close() { log.closed++; }
    createGain() { return node(); }
    createDynamicsCompressor() { return node(); }
    createBiquadFilter() { return node(); }
    createOscillator() { log.osc++; return { ...node(), start() { log.started++; }, stop() {} }; }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { return { ...node(), start() { log.started++; }, stop() {} }; }
  }
  return { AC, log };
}
function runIntro(state) {
  const { AC, log } = mockAC(state);
  const handlers = {}, timers = [];
  const o = { classList: { add() {} }, remove() { log.removed = true; }, addEventListener: (k, f) => { handlers[k] = f; } };
  const g = { document: { getElementById: () => o }, sessionStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false }), AudioContext: AC, setTimeout: (f, ms) => timers.push([f, ms]) };
  new Function('window', 'document', 'sessionStorage', 'matchMedia', 'setTimeout', intro)(g, g.document, g.sessionStorage, g.matchMedia, g.setTimeout);
  return { log, handlers, timers };
}
test('AudioContext boleh jalan: nada dan desir dijadwalkan tanpa error', () => {
  const { log } = runIntro('running');
  assert.ok(log.osc >= 12, 'akor, sub, denting, tik');
  assert.ok(log.started >= 13);
});
test('diblokir browser: tidak ada nada, konteks ditutup, intro tetap jalan', async () => {
  const { log, timers } = runIntro('suspended');
  await Promise.resolve();
  assert.equal(log.osc, 0);
  timers.filter(([, ms]) => ms === 300).forEach(([f]) => f());
  assert.equal(log.closed, 1);
  assert.ok(timers.some(([, ms]) => ms === 2200), 'intro tetap ditutup sendiri');
});
test('ketuk untuk melewati intro: suara dipudarkan', () => {
  const { log, handlers } = runIntro('running');
  handlers.pointerdown();
  assert.ok(log.removed);
  assert.deepEqual(log.ramps.at(-1), ['lin', 0]);
});
test('tidak memakai file audio dari luar', () => {
  assert.doesNotMatch(intro, /new Audio\(|\.mp3|\.ogg|\.wav/);
});

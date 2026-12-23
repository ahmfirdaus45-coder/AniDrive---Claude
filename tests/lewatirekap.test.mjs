// "Lewati Rekap" seperti Netflix: data rekap dari AniSkip (skipType recap) memunculkan tombol di bagian rekap,
// data lama tanpa rekap diambil ulang sekali, dan tetap dipakai kalau AniSkip sedang tak terjangkau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, extractConst } from './_util.mjs';

const src = html();
const code = ['MOVIE_CATS', 'introGuess', 'askPart', 'skipNow', 'askFetch', 'askLoad'].map(n => { const x = extractConst(src, n).replace(/^const /, 'var '); return /^function (askFetch|askLoad)\(/.test(x) ? 'async ' + x : x; }).join('\n');

function ctx(extra = {}) {
  const c = { SKIPLEN: 85, intro: {}, askCur: null, skipDone: false, skipEd: false, skipRc: false, edCountdown: () => false,
    V: { duration: 1440 }, curS: { id: 's', cat: 'Anime', eps: [{ id: 'e1' }, { id: 'e2' }] }, ...extra };
  c.curE = c.curS.eps[1];
  vm.createContext(c); vm.runInContext(code, c);
  return c;
}

test('tombol Lewati Rekap muncul di bagian rekap, lalu Lewati Intro', () => {
  const c = ctx();
  c.askCur = { r: [{ y: 'recap', s: 0, e: 70, l: 0 }, { y: 'op', s: 70, e: 160, l: 0 }] };
  assert.equal(JSON.stringify(c.skipNow(10)), JSON.stringify({ k: 'rc', to: 70, lab: 'Lewati Rekap' }));
  c.skipRc = true;
  assert.equal(c.skipNow(10), null, 'sudah dilewati: tidak muncul lagi');
  assert.equal(c.skipNow(80).lab, 'Lewati Intro');
});

test('tanpa data rekap: perilaku lama (perkiraan intro)', () => {
  const c = ctx();
  c.askCur = { r: [] };
  assert.equal(c.skipNow(10).lab, 'Lewati Intro');
});

test('AniSkip diminta dengan jenis recap', () => {
  assert.match(src, /types=mixed-ed&types=recap'/);
  assert.match(src, /types\[\]=mixed-ed&types\[\]=recap'/);
});

test('data lama (tanpa v:2) diambil ulang; kalau gagal, data lama tetap dipakai', async () => {
  const old = { t: Date.now(), r: [{ y: 'op', s: 10, e: 100, l: 0 }] };
  let calls = 0, ok = false;
  const c = ctx({ ASK: { '5:2': old }, alOf: () => ({ mal: 5 }), askEp: () => 2, sv() {},
    fetch: async () => { calls++; if (!ok) throw new Error('offline'); return { status: 200, ok: true, json: async () => ({ found: true, results: [{ skipType: 'recap', interval: { startTime: 0, endTime: 60 }, episodeLength: 0 }] }) }; } });
  await c.askLoad(c.curS, c.curE);
  assert.ok(calls > 0, 'data lama memicu ambil ulang');
  assert.equal(c.askCur, old, 'gagal ambil: data lama tetap dipakai');
  ok = true; calls = 0;
  await c.askLoad(c.curS, c.curE);
  assert.equal(calls, 1);
  assert.equal(c.ASK['5:2'].v, 2);
  assert.equal(c.askCur.r[0].y, 'recap');
  calls = 0;
  await c.askLoad(c.curS, c.curE);
  assert.equal(calls, 0, 'data baru tidak diambil ulang');
});

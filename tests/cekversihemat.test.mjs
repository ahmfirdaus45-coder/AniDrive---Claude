// Cek versi baru tidak lagi mengunduh seluruh app tiap balik ke app: alamat tetap + cache:'no-cache' (jawaban 304),
// ETag yang sama -> isi tidak dibaca, dan balik ke app dicek paling sering sekali per menit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html } from './_util.mjs';

function block() {
  const h = html(), a = h.indexOf('(()=>{let base=null;const t0=Date.now(),h=t=>');
  assert.ok(a > 0, 'blok cek versi ketemu');
  const b = h.indexOf('})();', a);
  return h.slice(a, b + 5);
}

const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

function setup(responses) {
  const calls = [], timers = [], vis = [], el = { classList: { add() { el.shown = true; } }, onclick: null };
  let now = 1e6;
  const ctx = {
    Date: { now: () => now }, sessionStorage: { getItem: () => null },
    $: () => el, A: { paused: true }, V: { paused: true },
    caches: { open: async () => ({ put: async () => {} }) },
    navigator: { serviceWorker: { addEventListener() {} } },
    document: { hidden: false, activeElement: null, addEventListener: (t, f) => vis.push(f) },
    setTimeout: f => timers.push(f), setInterval() {}, Response: class { constructor(t) { this.t = t; } },
    fetch: async (u, o) => { calls.push([u, o]); const r = responses.shift(); return { ok: true, headers: { get: k => k === 'etag' ? r.tag : null }, text: async () => { r.read = 1; return r.body; } }; },
    saveA() {}, saveNav() {}, rlWhy() {}, location: { reload() {} },
  };
  vm.runInNewContext(block(), ctx);
  return { ctx, calls, timers, vis, el, tick: ms => { now += ms; } };
}

test('cek versi: alamat tetap, revalidasi, tanpa ?_v / no-store', async () => {
  const src = block();
  assert.doesNotMatch(src, /\?_v=/);
  assert.doesNotMatch(src, /no-store/);
  const r = [{ tag: '"a"', body: 'v1' }, { tag: '"a"', body: 'v1' }, { tag: '"b"', body: 'v2' }];
  const t = setup(r);
  await t.timers[0]();
  assert.equal(JSON.stringify(t.calls[0]), JSON.stringify(['/', { cache: 'no-cache' }]));
  t.tick(61000); t.vis[0](); await flush();
  assert.equal(r.length, 1, 'balik ke app sesudah 1 menit dicek');
  assert.equal(t.el.shown, undefined);
  t.tick(61000); t.vis[0](); await flush();
  assert.equal(t.el.shown, true, 'versi berubah -> tombol Muat ulang');
});

test('ETag sama: isi tidak dibaca; balik ke app < 1 menit tidak dicek', async () => {
  const a = { tag: '"a"', body: 'v1' }, b = { tag: '"a"', body: 'v1' };
  const t = setup([a, b]);
  await t.timers[0]();
  assert.equal(a.read, 1);
  t.tick(10000); t.vis[0](); await flush();
  assert.equal(t.calls.length, 1, 'terlalu cepat, tidak ada permintaan');
  t.tick(60000); t.vis[0](); await flush();
  assert.equal(t.calls.length, 2);
  assert.equal(b.read, undefined, 'isi tidak dibaca saat ETag sama');
});

// Unduhan ASMR offline: kalau penyimpanan penuh, unduhan file itu langsung dihentikan (tidak menghabiskan kuota
// sampai selesai), tidak ada galat "Uncaught (in promise)", dan tombol Unduh tidak macet di "…".
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

function mk({ open, putFails, chunks = 400 }) {
  const src = html();
  const fn = 'async ' + extractConst(src, 'dlWork');
  const log = { toasts: [], pulled: 0, canceled: false, unhandled: 0 };
  const onUn = () => { log.unhandled++; };
  process.on('unhandledRejection', onUn);
  const body = () => new ReadableStream({
    pull(c) { log.pulled++; if (log.pulled > chunks) c.close(); else c.enqueue(new Uint8Array(1024)); },
    cancel() { log.canceled = true; },
  });
  const cache = {
    put: async (k, r) => {
      if (putFails) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
      await r.arrayBuffer();
    },
  };
  const env = {
    wifiOnly: false, cellNow: () => false, toast: t => log.toasts.push(t), dlBtn() {}, sendTok() {}, renderA() {}, sysNotify() {},
    sv() {}, $: () => null, offl: {},
    navigator: {},
    caches: { open: open || (async () => cache) },
    fetch: async () => new Response(body(), { headers: { 'Content-Length': String(chunks * 1024) } }),
  };
  const run = new Function(...Object.keys(env), `let dlBusy=false;${fn};return {dlWork,busy:()=>dlBusy};`)(...Object.values(env));
  return { ...run, log, env, done: () => process.off('unhandledRejection', onUn) };
}

test('penyimpanan penuh: unduhan file dihentikan cepat, pesan "penyimpanan penuh", tombol tidak macet', async () => {
  const t = mk({ putFails: true });
  await t.dlWork({ title: 'X', eps: [{ id: 'a', name: 'Trek 1' }, { id: 'b', name: 'Trek 2' }] });
  await new Promise(r => setTimeout(r, 20));
  t.done();
  assert.equal(t.busy(), false);
  assert.ok(t.log.pulled < 50, `masih mengunduh ${t.log.pulled} potongan sesudah gagal disimpan`);
  assert.deepEqual(t.log.toasts, ['Gagal mengunduh Trek 1 (penyimpanan penuh)']);
  assert.equal(t.log.unhandled, 0);
  assert.deepEqual(t.env.offl, {});
});

test('penyimpanan unduhan tidak bisa dibuka: ada pesan dan tombol Unduh kembali normal', async () => {
  const t = mk({ open: async () => { throw new Error('SecurityError'); } });
  await t.dlWork({ title: 'X', eps: [{ id: 'a', name: 'Trek 1' }] });
  t.done();
  assert.equal(t.busy(), false);
  assert.deepEqual(t.log.toasts, ['Unduhan tidak bisa dimulai di perangkat ini']);
});

test('unduhan normal tetap tersimpan dengan ukurannya', async () => {
  const t = mk({ chunks: 8 });
  await t.dlWork({ title: 'X', eps: [{ id: 'a', name: 'Trek 1' }] });
  t.done();
  assert.equal(t.busy(), false);
  assert.deepEqual(t.env.offl, { a: 8 * 1024 });
  assert.deepEqual(t.log.toasts, ['Tersimpan untuk didengar offline']);
});

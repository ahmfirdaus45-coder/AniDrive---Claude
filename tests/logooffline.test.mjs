// Logo/ikon app tetap tampil saat offline: service worker menyimpan salinan dan memakainya kalau jaringan gagal.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './_util.mjs';

function sw(net) {
  const store = new Map(), L = {};
  const cache = {
    match: async k => store.get(typeof k === 'string' ? k : new URL(k.url).pathname + new URL(k.url).search)?.clone(),
    put: async (k, r) => { store.set(k, r); },
    keys: async () => [...store.keys()].map(k => ({ url: 'https://x' + k })),
    delete: async k => store.delete(new URL(k.url).pathname + new URL(k.url).search),
  };
  const ctx = {
    self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' } },
    caches: { open: async () => cache }, Response, Headers, URL, setTimeout,
    fetch: async () => net(),
  };
  vm.runInNewContext(read('sw.js'), ctx);
  const get = async path => {
    let resp; const bg = [];
    L.fetch({ request: { url: 'https://x' + path, method: 'GET', mode: 'no-cors', destination: 'image', headers: new Headers() }, respondWith: p => { resp = p; }, waitUntil: p => bg.push(p) });
    if (!resp) return 'tidak ditangani';
    const r = await resp; await Promise.all(bg); return r;
  };
  return { get, store };
}


test('logo diambil dari jaringan dan salinannya disimpan', async () => {
  const s = sw(() => { const r = new Response('logo-baru'); Object.defineProperty(r, 'type', { value: 'basic' }); return r; });
  const r = await s.get('/logo-96.png?v=3');
  assert.equal(await r.text(), 'logo-baru');
  assert.ok(s.store.has('/logo-96.png?v=3'));
});

test('offline: logo dari salinan, bukan gambar rusak', async () => {
  let online = true;
  const s = sw(() => { if (!online) throw new TypeError('offline'); const r = new Response('logo'); Object.defineProperty(r, 'type', { value: 'basic' }); return r; });
  await s.get('/logo-96.png?v=3');
  online = false;
  const r = await s.get('/logo-96.png?v=3');
  assert.equal(await r.text(), 'logo');
});

test('versi logo lama (?v= lain) dibuang', async () => {
  const s = sw(() => { const r = new Response('x'); Object.defineProperty(r, 'type', { value: 'basic' }); return r; });
  await s.get('/logo-96.png?v=2');
  await s.get('/logo-96.png?v=3');
  assert.deepEqual([...s.store.keys()], ['/logo-96.png?v=3']);
});

test('file Drive dan halaman lain tidak ikut aturan logo', async () => {
  const s = sw(() => new Response('x'));
  assert.equal(await s.get('/api/tmdb'), 'tidak ditangani');
});

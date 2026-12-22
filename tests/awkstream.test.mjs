// File Awanku Drive (awk_<id>) di service worker: potongan diminta ke halaman lewat MessageChannel,
// jawaban Range/416/200 utuh, gambar disimpan supaya tidak diambil ulang dari Telegram.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './_util.mjs';

const SIZE = 3 * 1048576 + 5;
const DATA = new Uint8Array(SIZE).map((_, i) => (i * 7) & 255);

function sw({ fail } = {}) {
  const store = new Map(), L = {}, asks = [];
  const cache = {
    match: async k => store.get(typeof k === 'string' ? k : new URL(k.url).pathname + new URL(k.url).search)?.clone(),
    put: async (k, r) => { store.set(k, r); },
    keys: async () => [...store.keys()].map(k => ({ url: 'https://x' + k })),
    delete: async k => store.delete(typeof k === 'string' ? k : new URL(k.url).pathname + new URL(k.url).search),
  };
  // halaman AniDrive palsu: menjawab potongan dari DATA
  const client = {
    id: 'c1', focused: true,
    postMessage(m, [port]) {
      asks.push(m);
      setTimeout(() => {
        if (fail) port.postMessage({ ok: false, status: fail, err: 'x' });
        else if (m.th) port.postMessage({ ok: true, buf: new Uint8Array([1, 2, 3]).buffer, size: 3, mime: 'image/jpeg' });
        else { const b = DATA.slice(Math.min(m.start, SIZE), Math.min(m.end + 1, SIZE)); port.postMessage({ ok: true, buf: b.buffer, size: SIZE, mime: 'video/mp4' }); }
        port.close();
      }, 1);
    },
  };
  const ctx = {
    self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' }, clients: { get: async () => client, matchAll: async () => [client] } },
    caches: { open: async () => cache }, Response, Headers, URL, setTimeout, clearTimeout, MessageChannel, ReadableStream, TransformStream, Uint8Array,
    fetch: async () => { throw new Error('tidak boleh ke jaringan'); },
  };
  vm.runInNewContext(read('sw.js'), ctx);
  const get = async (path, { range, dest = 'video' } = {}) => {
    let resp; const bg = [];
    const headers = new Headers(range ? { Range: range } : {});
    L.fetch({ request: { url: 'https://x' + path, method: 'GET', mode: 'no-cors', destination: dest, headers }, clientId: 'c1', respondWith: p => { resp = p; }, waitUntil: p => bg.push(p) });
    if (!resp) return null;
    const r = await resp; r.bg = bg; return r;
  };
  return { get, asks, store };
}
const bytes = async r => new Uint8Array(await r.arrayBuffer());

test('Range terbuka dari awal: 206 dengan Content-Range dan isi benar', async () => {
  const s = sw();
  const r = await s.get('/drive/awk_abc', { range: 'bytes=0-' });
  assert.equal(r.status, 206);
  // maks 1 MB per jawaban (seperti Awanku Drive): browser meminta lanjutannya sendiri
  assert.equal(r.headers.get('Content-Range'), `bytes 0-${1048576 - 1}/${SIZE}`);
  assert.equal(r.headers.get('Content-Type'), 'video/mp4');
  const b = await bytes(r);
  assert.equal(b.length, 1048576);
  assert.deepEqual(b.slice(1048560, 1048576), DATA.slice(1048560, 1048576));
  const r2 = await s.get('/drive/awk_abc', { range: 'bytes=1048570-' });
  assert.equal(r2.headers.get('Content-Range'), `bytes 1048570-${1048570 + 1048576 - 1}/${SIZE}`);
  assert.deepEqual((await bytes(r2)).slice(0, 20), DATA.slice(1048570, 1048590));
  assert.ok(s.asks.every(a => a.type === 'awk-read' && a.id === 'awk_abc'));
});

test('Range tertutup, ekor (bytes=-n), dan di luar ukuran', async () => {
  const s = sw();
  let r = await s.get('/drive/awk_abc', { range: 'bytes=100-199' });
  assert.equal(r.headers.get('Content-Range'), `bytes 100-199/${SIZE}`);
  assert.deepEqual(await bytes(r), DATA.slice(100, 200));
  r = await s.get('/drive/awk_abc', { range: 'bytes=-10' });
  assert.equal(r.headers.get('Content-Range'), `bytes ${SIZE - 10}-${SIZE - 1}/${SIZE}`);
  assert.deepEqual(await bytes(r), DATA.slice(SIZE - 10));
  r = await s.get('/drive/awk_abc', { range: `bytes=${SIZE}-` });
  assert.equal(r.status, 416);
  assert.equal(r.headers.get('Content-Range'), `bytes */${SIZE}`);
});

test('tanpa Range (unduhan offline): 200 utuh dengan Content-Length', async () => {
  const s = sw();
  const r = await s.get('/drive/awk_abc', { dest: '' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Length'), String(SIZE));
  assert.deepEqual(await bytes(r), DATA);
});

test('gambar kecil (?th=1) dan gambar disimpan: permintaan kedua tidak ke halaman', async () => {
  const s = sw();
  let r = await s.get('/drive/awk_cov?th=1', { dest: 'image' });
  assert.deepEqual([...await bytes(r)], [1, 2, 3]);
  await Promise.all(r.bg);
  const n = s.asks.length;
  r = await s.get('/drive/awk_cov?th=1', { dest: 'image' });
  assert.deepEqual([...await bytes(r)], [1, 2, 3]);
  assert.equal(s.asks.length, n);
});

test('halaman menjawab gagal: status diteruskan (404 file hilang, 503 belum tersambung)', async () => {
  assert.equal((await sw({ fail: 404 }).get('/drive/awk_x', { range: 'bytes=0-' })).status, 404);
  assert.equal((await sw({ fail: 503 }).get('/drive/awk_x', { range: 'bytes=0-' })).status, 503);
});

test('file Google Drive tidak lewat jalur Awanku', async () => {
  const s = sw();
  await assert.rejects(s.get('/drive/1AbcDefGhi', { range: 'bytes=0-' }));
  assert.equal(s.asks.length, 0);
});

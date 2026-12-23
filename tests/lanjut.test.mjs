// Video MP4 yang dilanjutkan dari posisi terakhir (atau digeser ke bagian yang belum termuat) harus tetap bisa diputar.
// Potongan pertama (bytes=0-) dibuat ulang oleh service worker; kalau potongan berikutnya diserahkan langsung dari Drive
// (asal lain), Chrome menolaknya ("data source error") dan muncul "Video ini nggak bisa diputar di browser".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './_util.mjs';

function loadSw(bytes) {
  const L = {}, drive = [];
  const sw = {
    addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' },
    clients: { get: async () => ({ postMessage: () => {} }), matchAll: async () => [] },
  };
  const c = {
    self: sw, caches: { open: async () => ({ match: async () => null, put: async () => {} }) },
    Response, Headers, URL, TransformStream, setTimeout, clearTimeout, MessageChannel, TextDecoder, Uint8Array, Set, Map, Math,
    importScripts: () => vm.runInNewContext(read('mkvsub.js'), c),
    fetch: async (u, o) => {
      const a = +(/bytes=(\d+)-/.exec(o.headers.get('Range') || '') || [0, 0])[1];
      const r = new Response(bytes.slice(a), { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${a}-${bytes.length - 1}/${bytes.length}` } });
      drive.push(r);
      return r;
    },
  };
  vm.runInNewContext(read('sw.js'), c);
  const get = async range => {
    let resp;
    L.fetch({ request: { url: 'https://x/drive/mp4id?mkv=1', destination: 'video', mode: 'no-cors', headers: new Headers({ Range: range }) }, clientId: 'c1', respondWith: p => { resp = p; } });
    return resp;
  };
  return { get, drive };
}

test('sw.js: semua potongan video MP4 bertanda ?mkv=1 dibuat ulang oleh SW, termasuk dari tengah file', async () => {
  // file MP4 (bukan MKV): info trek tidak pernah terbaca
  const bytes = new Uint8Array(4096).map((_, i) => i % 251);
  const { get, drive } = loadSw(bytes);
  const r0 = await get('bytes=0-');
  assert.notEqual(r0, drive[0]);
  await r0.arrayBuffer();
  const mid = 3000;
  const r1 = await get(`bytes=${mid}-`);
  assert.notEqual(r1, drive[1], 'potongan tengah tidak diserahkan langsung dari Drive (asal berbeda dari potongan pertama)');
  assert.equal(r1.status, 206);
  assert.equal(r1.headers.get('Content-Range'), `bytes ${mid}-${bytes.length - 1}/${bytes.length}`);
  assert.equal(r1.headers.get('Content-Type'), 'video/mp4');
  const got = new Uint8Array(await r1.arrayBuffer());
  assert.equal(got.length, bytes.length - mid);
  assert.ok(got.every((b, i) => b === bytes[mid + i]), 'byte video tidak berubah');
});

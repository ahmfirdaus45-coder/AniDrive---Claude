// Tombol Download untuk episode Awanku Drive: dulu menuju halaman unduhan Google Drive dengan id "awk_..." yang tidak
// ada (halaman error Google). Sekarang file dialirkan service worker sebagai lampiran dari /drive/awk_<id>?dl=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, html, extractConst } from './_util.mjs';

const SIZE = 2 * 1048576 + 9;
const DATA = new Uint8Array(SIZE).map((_, i) => (i * 13) & 255);

function sw({ fail } = {}) {
  const L = {}, asks = [];
  const cache = { match: async () => undefined, put: async () => {}, keys: async () => [], delete: async () => false };
  const client = {
    id: 'c1', focused: true,
    postMessage(m, [port]) {
      asks.push(m);
      setTimeout(() => {
        if (fail) port.postMessage({ ok: false, status: fail, err: 'x' });
        else { const b = DATA.slice(Math.min(m.start, SIZE), Math.min(m.end + 1, SIZE)); port.postMessage({ ok: true, buf: b.buffer, size: SIZE, mime: 'video/x-matroska' }); }
        port.close();
      }, 1);
    },
  };
  const ctx = {
    self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' }, clients: { get: async () => null, matchAll: async () => [client] } },
    caches: { open: async () => cache }, Response, Headers, URL, setTimeout, clearTimeout, MessageChannel, ReadableStream, TransformStream, Uint8Array,
    fetch: async () => { throw new Error('tidak boleh ke jaringan'); },
  };
  vm.runInNewContext(read('sw.js'), ctx);
  const nav = async (path, mode = 'navigate', dest = 'document') => {
    let resp;
    L.fetch({ request: { url: 'https://x' + path, method: 'GET', mode, destination: dest, headers: new Headers() }, clientId: '', respondWith: p => { resp = p; }, waitUntil: () => {} });
    return resp ? await resp : null;
  };
  return { nav, asks };
}

test('download Awanku: lampiran utuh, octet-stream, nama file dari tautan', async () => {
  const s = sw();
  const r = await s.nav('/drive/awk_abc?dl=1&n=' + encodeURIComponent('Ep 01 – Awal.mkv'));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(r.headers.get('Content-Length'), String(SIZE));
  const cd = r.headers.get('Content-Disposition');
  assert.match(cd, /^attachment; filename="Ep 01 _ Awal\.mkv"; filename\*=UTF-8''Ep%2001%20%E2%80%93%20Awal\.mkv$/);
  const b = new Uint8Array(await r.arrayBuffer());
  assert.equal(b.length, SIZE);
  assert.deepEqual(b.slice(2097150, 2097160), DATA.slice(2097150, 2097160));
});

test('nama file berbahaya dibersihkan, tanpa nama memakai id', async () => {
  const s = sw();
  const r = await s.nav('/drive/awk_abc?dl=1&n=' + encodeURIComponent('a"\r\nb/../c.mkv'));
  assert.doesNotMatch(r.headers.get('Content-Disposition'), /[\r\n]|\.\.\//);
  const r2 = await s.nav('/drive/awk_xyz?dl=1');
  assert.match(r2.headers.get('Content-Disposition'), /filename="awk_xyz"/);
});

test('Awanku belum tersambung: pesan teks biasa, bukan halaman', async () => {
  const r = await sw({ fail: 503 }).nav('/drive/awk_abc?dl=1&n=x.mkv');
  assert.equal(r.status, 503);
  assert.match(r.headers.get('Content-Type'), /^text\/plain/);
});

test('navigasi /drive/ tanpa dl=1 tetap tidak dilayani, id Google tidak lewat jalur ini', async () => {
  const s = sw();
  assert.equal(await s.nav('/drive/awk_abc'), null);
  assert.equal(await s.nav('/drive/1AbcGoogleId?dl=1'), null);
});

test('dlA: Google ke halaman unduhan Drive, Awanku ke service worker dengan ekstensi dari jenis file', () => {
  const src = html();
  const env = { isAwkId: id => /^awk_/.test(id), AWM: { awk_e1: { m: 'video/x-matroska' } }, esc: s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') };
  const f = new Function(...Object.keys(env), extractConst(src, 'dlUrl') + extractConst(src, 'AWK_EXT') + extractConst(src, 'dlA') + 'return dlA;')(...Object.values(env));
  assert.match(f({ id: '1abc', name: 'Ep 1' }), /^href="https:\/\/drive\.google\.com\/uc\?export=download&id=1abc" target="_blank"/);
  const a = f({ id: 'awk_e1', name: 'Ep 01 "Awal"' });
  assert.equal(a, 'href="/drive/awk_e1?dl=1&amp;n=Ep%2001%20%22Awal%22.mkv" download="Ep 01 &quot;Awal&quot;.mkv"');
  assert.match(f({ id: 'awk_e2', name: 'Ep 2' }), /n=Ep%202"/, 'jenis tidak dikenal: tanpa ekstensi tambahan');
});

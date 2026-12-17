// Cek konfigurasi: CSP mengizinkan semua layanan luar yang dipanggil, dan semua file yang dirujuk benar-benar ada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, read, html } from './_util.mjs';

const vercel = JSON.parse(read('vercel.json'));
const csp = vercel.headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value;
const dir = name => (csp.split(';').map(s => s.trim()).find(s => s.startsWith(name + ' ')) || '').split(/\s+/).slice(1);
const allowed = (list, host) => list.some(s => {
  const h = s.replace(/^https:\/\//, '');
  return h === host || (h.startsWith('*.') && host.endsWith(h.slice(1)));
});

test('vercel.json dan manifest valid', () => {
  assert.ok(csp.includes("default-src 'self'"));
  const m = JSON.parse(read('manifest.webmanifest'));
  // ?v=N hanya untuk membuang cache ikon lama; file-nya sendiri tanpa ?v=
  for (const i of m.icons) assert.ok(existsSync(join(ROOT, i.src.split('?')[0])), `ikon ${i.src} tidak ada`);
});

test('setiap host yang di-fetch dari browser ada di connect-src CSP', () => {
  const h = html();
  const hosts = new Set([...h.matchAll(/fetch\(\s*[`'"]https:\/\/([\w.-]+)/g)].map(m => m[1]));
  // alamat yang disimpan dulu di konstanta (const X='https://...' atau const u=`https://...`)
  for (const m of h.matchAll(/(?:\bconst\s+|[,{]\s*)\w+\s*=\s*[`']https:\/\/([\w.-]+)/g)) hosts.add(m[1]);
  assert.ok(hosts.size >= 3, 'tidak ada host yang ditemukan; pola fetch berubah?');
  const conn = dir('connect-src'), media = dir('media-src'), frame = dir('frame-src'), script = dir('script-src');
  // host yang hanya dipakai untuk link biasa/gambar/iframe tidak butuh connect-src
  const skip = /^(drive\.google\.com|www\.youtube\.com|www\.youtube-nocookie\.com|i\.ytimg\.com|img\.youtube\.com|accounts\.google\.com)$/;
  const missing = [...hosts].filter(x => !skip.test(x) && !allowed(conn, x) && !allowed(media, x) && !allowed(frame, x) && !allowed(script, x));
  assert.deepEqual(missing, [], 'Tambahkan host ini ke connect-src di vercel.json');
});

test('file lokal yang dirujuk index.html ada di repo', () => {
  // ?v=N di belakang nama file hanya untuk membuang cache lama (mis. logo baru), file-nya tetap harus ada
  const refs = [...html().matchAll(/(?:href|src)="\/([\w.-]+\.(?:png|svg|js|webmanifest|ico|jpg))(?:\?[\w=.&-]*)?"/g)].map(m => m[1]);
  assert.ok(refs.length >= 3);
  for (const f of refs) assert.ok(existsSync(join(ROOT, f)), `${f} dirujuk tapi tidak ada`);
});

test('nama file di README benar-benar ada', () => {
  const names = [...read('README.md').matchAll(/`([\w./-]+\.(?:html|js|json|png|svg|webmanifest|yml|py|md|apk))`/g)].map(m => m[1]);
  // nama tanpa folder (mis. `tmdb.js` di bagian api/) cukup ada di salah satu folder repo
  const all = new Set();
  const walk = d => readdirSync(join(ROOT, d), { withFileTypes: true }).forEach(e => {
    if (e.name === '.git' || e.name === 'node_modules') return;
    const p = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p); else { all.add(p); all.add(e.name); }
  });
  walk('');
  const missing = names.filter(f => !all.has(f));
  assert.deepEqual(missing, []);
});

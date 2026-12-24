// Unduhan yang dihapus sendiri tidak diunduh lagi oleh Unduhan Pintar; dialog hapus milik app, bukan confirm() bawaan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
test('hapus manual dicatat, Unduhan Pintar melewatinya, unduh manual membuka lagi', () => {
  assert.match(h, /async function dlRemove\(ids,auto\)\{if\(!auto\)\{sdNo\(ids,true\)/);
  assert.match(h, /await dlRemove\(rm\.filter\(id=>offl\[id\]\),true\)/);
  assert.match(h, /&&!offl\[e\.id\]&&!no\[e\.id\]&&!dqState\(e\.id\)\)/);
  assert.match(h, /function dqAdd\(s,es\)\{sdNo\(es\.map\(e=>e\.id\),false\)/);
  const data = {}; const sdNo = new Function('ld', 'sv', 'return ' + /const sdNo=(.*);$/m.exec(h)[1])((k, f) => data[k] ?? f, (k, v) => { data[k] = v; });
  sdNo(['a', 'b'], true); assert.deepEqual(Object.keys(data.lk2_sdno), ['a', 'b']);
  sdNo(['a'], false); assert.deepEqual(Object.keys(data.lk2_sdno), ['b']);
});
test('tidak ada confirm() bawaan browser', () => {
  assert.doesNotMatch(h.replace(/^\/\/.*$/gm, ''), /[^\w.]confirm\(/);
  assert.match(h, /if\(e\.t==='ask'\)\{askShut\(askV\);return\}/);
});
test('gerakan dimatikan kalau pengguna minta gerak dikurangi, dan tidak ada yang berulang tanpa henti di halaman baru', () => {
  const css = h.slice(h.indexOf('/* ---------- gerak halaman Jadwal'), h.indexOf('/* dialog konfirmasi */'));
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{/); assert.doesNotMatch(css, /infinite/);
});
test('pemutar ASMR: bagian bawah berisi karya berikutnya, gerak berhenti saat dijeda atau layar digelapkan', () => {
  assert.match(h, /id="mpmore"/);
  assert.match(h, /\.mp\.paused \.mpbi,\.mp:has\(\.mpdim\.on\) \.mpbi/);
});
test('mode terang: latar memakai warna poster, tombol & penanda memakai warna aksen', () => {
  assert.match(h, /html\.light \.bgtint\{display:block!important;/);
  assert.match(h, /html\.light,html\.light \.sheet\.acc\{--btn:oklch\(from var\(--acc\)/);
});

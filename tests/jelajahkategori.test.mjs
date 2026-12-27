// Jelajahi Kategori di bawah Beranda: kotak per kategori/genre dengan poster dari koleksi sendiri.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html(), src = h.slice(h.indexOf('function katGrid(){'), h.indexOf("$('rows').addEventListener('click',e=>{const b=e.target.closest('[data-kg]"));
const isHen = new Function('return ' + h.match(/const isHen=(g=>[^\n]+?);\n/)[1])();
const run = S => new Function('S', 'CT', 'sGen', 'gLab', 'posterSrc', 'rates', 'alOf', 'esc', 'imgTag', 'isHen', src + 'return katGrid()')(S, ['Anime'], s => s.g, g => g, s => s.id, {}, () => null, String, u => `[${u}]`, isHen);
const mk = (n, g) => Array.from({ length: n }, (_, i) => ({ id: g[0][0] + i, cat: 'Anime', g }));
test('genre dewasa tidak ditampilkan, jumlah kotak kelipatan tiga', () => {
  const o = run([...mk(4, ['Action']), ...mk(4, ['Romance']), ...mk(4, ['Hentai']), ...mk(4, ['Drama'])]);
  assert.equal(o.match(/class="kt"/g).length, 3);
  assert.doesNotMatch(o, /Hentai/);
  assert.match(o, /data-kc="Anime"[\s\S]*data-kg="Action"/);
});
test('nama kategori tampil tanpa ikon (Iyos 24 Des: keramean)', () => {
  const o = run([...mk(4, ['Action']), ...mk(4, ['Romance'])]);
  assert.match(o, /<span class="kh"><b>Anime<\/b><\/span>/);
  assert.doesNotMatch(o, /<svg/);
});
test('koleksi tanpa data genre tidak menampilkan bagian kosong', () => assert.equal(run(mk(5, ['Hentai'])), ''));
test('tiap kotak paling banyak 3 poster', () => {
  const o = run([...mk(9, ['Action', 'Drama', 'Comedy'])]);
  for (const k of o.split('class="kt"').slice(1)) assert.equal(k.match(/<i>/g).length, 3);
});

const ks = h.slice(h.indexOf("const KOLK='"), h.indexOf('const kolBits=')), mkK = S => new Function('S', 'isAsmr', 'posterSrc', 'sGen', 'isFilm', 'alOf', 'rates', 'isHen', ks + 'return kolNow')(S, () => false, s => s.id, s => s.g, () => false, () => null, {}, isHen);
const G = (n, g) => Array.from({ length: n }, (_, i) => ({ id: g[0] + i, title: g[0] + i, g }));
test('koleksi pilihan: tema mengikuti tanggal, dan tidak memuat judul yang tidak cocok', () => {
  const f = mkK([...G(8, ['Slice of Life']), ...G(8, ['Horror', 'Romance']), ...G(8, ['Fantasy', 'Adventure'])]);
  assert.equal(f(new Date(2026, 11, 24)).T.k, 'libur');
  assert.ok(f(new Date(2026, 11, 24)).l.every(s => !s.g.includes('Horror')));
  assert.equal(f(new Date(2026, 9, 31)).T.k, 'seram');
  assert.ok(['jelajah', 'santai', 'bara'].includes(f(new Date(2026, 5, 10)).T.k));
});
test('koleksi terlalu sedikit: spanduk tidak ditampilkan', () => assert.equal(mkK(G(3, ['Romance']))(new Date(2026, 1, 14)), null));
test('kelas header Klip tidak bentrok dengan judul halaman kategori', () => {
  assert.match(h, /<div class="chd"><button class="bk" id="catback"/);
  assert.doesNotMatch(h, /\.chd\{position:absolute/);
});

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

const ks = h.slice(h.indexOf('const kalF='), h.indexOf('const kolBits=')), mkK = S => new Function('S', 'isAsmr', 'posterSrc', 'sGen', 'isFilm', 'alOf', 'rates', 'isHen', ks + 'return kolNow')(S, () => false, s => s.id, s => s.g, () => false, () => null, {}, isHen);
const G = (n, g) => Array.from({ length: n }, (_, i) => ({ id: g[0] + i, title: g[0] + i, g }));
test('koleksi pilihan: tema mengikuti tanggal, dan tidak memuat judul yang tidak cocok', () => {
  const f = mkK([...G(8, ['Slice of Life']), ...G(8, ['Horror', 'Romance']), ...G(8, ['Fantasy', 'Adventure'])]);
  assert.equal(f(new Date(2026, 11, 24)).T.k, 'natal');
  assert.ok(f(new Date(2026, 11, 24)).l.every(s => !s.g.includes('Horror')));
  assert.equal(f(new Date(2026, 9, 31)).T.k, 'seram');
  assert.ok(['jelajah', 'santai', 'bara'].includes(f(new Date(2026, 5, 10)).T.k));
});
test('koleksi terlalu sedikit: spanduk tidak ditampilkan', () => assert.equal(mkK(G(3, ['Romance']))(new Date(2026, 1, 14)), null));
test('kelas header Klip tidak bentrok dengan judul halaman kategori', () => {
  assert.match(h, /<div class="chd"><button class="bk" id="catback"/);
  assert.doesNotMatch(h, /\.chd\{position:absolute/);
});

test('nama koleksi mengikuti hari besar kalender, lalu akhir pekan, lalu tema mingguan', () => {
  const f = mkK([...G(8, ['Slice of Life', 'Comedy']), ...G(8, ['Fantasy', 'Adventure']), ...G(8, ['Action', 'Sports']), ...G(8, ['Romance']), ...G(8, ['Horror'])]);
  const at = (y, m, d, j = 12) => f(new Date(y, m - 1, d, j)).T.k;
  assert.equal(at(2027, 1, 1), 'baru');
  assert.equal(at(2027, 1, 5), 'libur');
  assert.equal(at(2026, 12, 17), 'libur');
  assert.equal(at(2026, 12, 25), 'natal');
  assert.equal(at(2027, 2, 6), 'imlek');
  assert.equal(at(2027, 2, 15), 'puasa');
  assert.equal(at(2027, 3, 10), 'lebaran');
  assert.equal(at(2027, 5, 17), 'adha');
  assert.equal(at(2027, 6, 28), 'sekolah');
  assert.equal(at(2027, 8, 17), 'merdeka');
  assert.equal(at(2027, 4, 17), 'pekan');
  assert.equal(at(2027, 4, 16, 18), 'pekan');
  assert.ok(['jelajah', 'santai', 'bara'].includes(at(2027, 4, 14)));
});
test('mode ringan tidak menghapus latar koleksi, hanya animasinya', () => {
  assert.doesNotMatch(h, /\.ringan \.kbg\{display:none\}/);
  assert.match(h, /\.ringan \.kbg i\{animation:none/);
});
test('tiap tema koleksi punya latar', () => {
  for (const [, k, c] of ks.matchAll(/\{k:'(\w+)',(?:c:'(\w+)',)?t:/g)) assert.ok(h.includes(`.k-${c || k}{--k1:`), k);
});

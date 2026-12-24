// Cover judul YouTube yang sudah didapat dari AniList/Kitsu/Jikan tampil di Cari, tapi halaman kategori (mis. Anime)
// tidak ikut digambar ulang saat cover baru masuk, jadi masih thumbnail YouTube. Judul YouTube yang belum ketemu
// juga baru dicari lagi 14 hari kemudian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
test('alUi ikut menggambar ulang halaman kategori yang sedang terbuka', () => {
  const i = src.indexOf('function alUi(){');
  const body = src.slice(i, src.indexOf('}', src.indexOf('redraw()', i)) + 1);
  assert.match(body, /curView==='cat'&&catC\)showCat\(catC\)/);
});

test('alDone: judul YouTube tanpa hasil dicoba lagi sesudah 2 hari, judul Drive sesudah 14 hari', () => {
  const now = Date.now(), day = 864e5;
  const AL = {};
  const alName = s => s.title;
  const f = new Function('AL', 'alName', extractConst(src, 'alDone') + '\nreturn alDone;')(AL, alName);
  const yt = { id: 'y', title: 'A', yt: 1, alq: ['A'] }, dr = { id: 'd', title: 'B' };
  AL.y = { n: 'A', t: now - 3 * day, v: 5 }; AL.d = { n: 'B', t: now - 3 * day, v: 6 };
  assert.equal(f(yt), false); // dicari lagi
  assert.equal(f(dr), true);
  AL.y.t = now - day;
  assert.equal(f(yt), true);
  AL.y = { n: 'A', t: now - 30 * day, v: 5, m: { p: 'x' } };
  assert.equal(f(yt), true); // sudah ketemu: tidak dicari lagi
});

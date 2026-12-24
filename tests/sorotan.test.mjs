// Sorotan beranda: keterangan di bawah judul mengikuti jenis judulnya (film, ASMR, serial bermusim),
// bukan selalu "N episode".
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const featSub = (() => {
  const src = html();
  const code = "const MOVIE_CATS=['movie'],alOf=()=>null;\n" + ['isFilm', 'fmt', 'ssList', 'featSub'].map(n => extractConst(src, n)).join('\n') + '\nreturn featSub;';
  return new Function(code)();
})();

test('film satu file: durasi, atau "Film" kalau durasi belum diketahui', () => {
  assert.equal(featSub({ eps: [{ dur: 6125 }] }), '1:42:05');
  assert.equal(featSub({ cat: 'MOVIE', eps: [{ dur: 0 }] }), 'Film');
  assert.equal(featSub({ cat: 'Anime', eps: [{ dur: 0 }] }), '1 episode'); // seri yang baru punya satu episode
});

test('ASMR memakai "trek", serial tetap "episode", season ikut disebut', () => {
  assert.equal(featSub({ aud: 1, eps: [{}, {}, {}] }), '3 trek');
  assert.equal(featSub({ aud: 1, eps: [{ dur: 300 }] }), '5:00');
  assert.equal(featSub({ eps: [{}, {}] }), '2 episode');
  assert.equal(featSub({ eps: [{ ss: 1 }, { ss: 1 }, { ss: 2 }] }), '2 season · 3 episode');
});

test('sorotan memakai featSub, bukan "N episode" tetap', () => {
  const s = html();
  assert.match(s, /<span>\$\{esc\(featSub\(s\)\)\}<\/span><\/div><div class="btns">/);
  assert.doesNotMatch(s, /<span>\$\{s\.eps\.length\} episode<\/span>/);
});

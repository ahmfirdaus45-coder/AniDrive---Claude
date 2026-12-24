// Halaman ASMR ala album (Iyos 23 Des: "Untuk ASMR tampilannya jelek") dan sampul AniList sebagai cadangan sampul folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('sampul ASMR di halaman detail memenuhi lebar (4:3, cover), tanpa latar blur di HP', () => {
  assert.match(html, /\.sheet>\.art\.tall\.aud>img\.blur\{display:none!important\}/);
  assert.match(html, /\.sheet>\.art\.tall\.aud>img:not\(\.blur\)\{[^}]*width:100%[^}]*aspect-ratio:4\/3;object-fit:cover/);
});

test('judul ASMR dipotong 2 baris + tombol lihat judul lengkap; Putar & Download berdampingan', () => {
  assert.match(html, /\.in\.aud>h3\{display:-webkit-box;-webkit-line-clamp:2/);
  assert.match(html, /<div class="in\$\{isAsmr\(s\)\?' aud':''\}"><h3>\$\{esc\(s\.title\)\}<\/h3>\$\{isAsmr\(s\)\?'<button class="tmore" data-tmore hidden>/);
  assert.match(html, /\.in\.aud\{display:grid;grid-template-columns:1fr 1fr/);
  assert.match(html, /\.in\.aud>\.b\{grid-column:auto/);
  assert.match(html, /Download\$\{one\|\|isAsmr\(s\)\?'':/);
});

test('tFit: tombol hanya muncul kalau judul terpotong', () => {
  const src = /function tFit\(\)\{[^\n]*/.exec(html)[0];
  const mk = (sh, ch, open) => {
    const b = { hidden: true };
    const h = { scrollHeight: sh, clientHeight: ch, classList: { contains: () => open } };
    const document = { querySelector: (q) => (q.includes('h3') ? h : b) };
    new Function('document', src + '\ntFit();')(document);
    return b.hidden;
  };
  assert.equal(mk(120, 52, false), false);
  assert.equal(mk(52, 52, false), true);
  assert.equal(mk(120, 120, true), false);
});

test('sampul folder gagal dimuat -> sampul AniList (bukan untuk ASMR)', () => {
  const src = /const posterFb=[^\n]*/.exec(html)[0];
  const f = new Function('isAsmr', 'alOf', 'alCv', src + '\nreturn posterFb;');
  const fb = f((s) => !!s.aud, (s) => ({ p: 'https://s4.anilist.co/x.jpg' }), () => '');
  assert.equal(fb({ cover: 'awk_1' }), 'https://s4.anilist.co/x.jpg');
  assert.equal(fb({ cover: 'awk_1', aud: 1 }), '');
  assert.equal(fb({}), '');
  assert.match(html, /imgTag\(posterSrc\(s\),'','',posterFb\(s\)\)/);
  assert.match(html, /imgTag\(po,'','',hero\|\|posterFb\(s\),sm\)/);
});

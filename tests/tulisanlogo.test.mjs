// Tulisan logo AniDrive (Iyos 27 Des: "Logo AniDrive nya jelek", bagian tulisannya): kapital berjarak, ANI warna teks,
// DRIVE koral merek. Tidak ada lagi gradasi ungu-biru, dan teks aslinya tetap "AniDrive" untuk pembaca layar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
test('header, layar masuk & intro memakai tulisan logo yang sama', () => {
  assert.match(h, /<div class="logo"><img [^>]*><span class="wm">Ani<b>Drive<\/b><\/span><\/div>/);
  assert.match(h, /<h1 class="wm">Ani<b>Drive<\/b><\/h1>/);
  assert.match(h, /\.wm\{font-weight:700;text-transform:uppercase;letter-spacing:\.14em;margin-right:-\.14em;white-space:nowrap\}/);
  assert.match(h, /\.in-t\{font:700 30px\/1 Outfit[^}]*letter-spacing:\.14em;[^}]*text-transform:uppercase/);
});
test('tanpa ungu-biru di tulisan logo', () => {
  for (const c of ['#b46bff', '#7d8bff', '#5fb4ff']) assert.ok(!h.includes(c), c);
  assert.doesNotMatch(h, /\.logo b\{color:var\(--acc\)\}/); // warna DRIVE kini lewat .wm b
  assert.match(h, /\.wm b\{font-weight:700;color:var\(--acc\)\}/);
});

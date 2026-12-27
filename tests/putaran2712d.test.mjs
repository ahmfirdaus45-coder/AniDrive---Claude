// Putaran cek 27 Des 19.21 WIB: pemutar lagu Music/ASMR (3.9).
// (1) Lagu tanpa sampul: ikon not di gambar besar & sampul kecil dulu nempel di pojok kiri atas, karena ".mp .mpstage .mpart"
//     memakai display:block (menimpa grid tengah) dan #mpth ikut ".mp .mpti span{display:block}".
// (2) Layar lebar (>=700px): gambar besar dulu selebar kolom tapi tingginya dibatasi 58vh, jadi sampul music (kotak) terpotong
//     jadi 556x445 di 1366x768. Kini lebarnya ikut tinggi maks x rasio, di tengah.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
test('ikon sampul kosong di tengah gambar besar dan sampul kecil', () => {
  assert.match(h, /\.mp \.mpart>svg\{position:absolute;inset:0;margin:auto\}/);
  assert.match(h, /\.mp \.mpti \.mpth\{display:grid;margin-top:0\}/);
  // .mpart tetap jadi acuan posisi (video .mpv & ikon absolut)
  assert.match(h, /\.mp \.mpart\{position:relative\}/);
  assert.match(h, /id="mpth" aria-hidden="true"/);
});
test('layar lebar: gambar besar mengikuti rasio sampul, tidak terpotong', () => {
  assert.match(h, /@media\(min-width:700px\)\{\.mp \.mpstage\{margin:8px 0 0\}\.mp \.mpstage \.mpart\{width:min\(100%,calc\(min\(58vh,620px\)\*var\(--ar\)\)\);margin-inline:auto;/);
  // batas tinggi yang sama dengan aturan dasar, supaya lebar = tinggi x rasio
  assert.match(h, /\.mp \.mpstage \.mpart\{display:block;[^}]*max-height:min\(58vh,620px\);aspect-ratio:var\(--ar\)/);
  // HP miring pendek tetap pakai aturannya sendiri (lebar auto, tinggi layar), ditulis sesudahnya
  const a = h.indexOf('@media(min-width:700px){.mp .mpstage{'), b = h.indexOf('@media (orientation:landscape) and (max-height:560px){.mp .mpstage{');
  assert.ok(a > 0 && b > a);
});

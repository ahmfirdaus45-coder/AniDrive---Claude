// Temuan dari rekaman layar (24 Des): kilatan biru saat ditekan, tulisan banner berkedip, tahun film salah, dsb.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';
const h = html();
test('nama film dengan dua judul / "The Movie" dicoba dengan beberapa kata kunci', () => {
  const { drvVar } = load(['drvVar']);
  assert.deepEqual(drvVar('Kimi No Nawa (Your Name)', 1).slice(0, 3), ['Kimi No Nawa Your Name', 'Your Name', 'Kimi No Nawa']);
  assert.equal(drvVar('Kimetsu no Yaiba – The Movie (Infinity Castle)', 1)[0], 'Kimetsu no Yaiba Infinity Castle');
  assert.ok(drvVar('Sword Art Online Progressive Movie – Hoshi Naki Yoru no Aria', 1).includes('Sword Art Online Progressive'));
  assert.deepEqual(drvVar('Gintama'), []);
});
test('tahun di halaman judul bukan tahun filenya diunggah', () => { assert.doesNotMatch(h, /yr=al\?\.y\|\|\(s\.added/); });
test('tanpa kilatan biru, tulisan banner tidak berkedip saat digeser', () => { assert.match(h, /\*\{-webkit-tap-highlight-color:transparent\}/); assert.doesNotMatch(h, /\.fs\.cur \.fin>\*\{animation/); });
test('label Baru hanya untuk 12 judul terakhir', () => { assert.match(h, /sort\(\(a,b\)=>b-a\)\[11\]/); });
test('batas bawah gambar judul ditutup, tidak ada garis kelap-kelip saat zoom', () => {
  assert.match(h, /\.sheet>\.art\+\.in::before\{[^}]*top:-3px;height:4px;background:var\(--bg\)/);
  assert.match(h, /html \.sheet>\.art::after[^{]*\{bottom:-4px/);
});

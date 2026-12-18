// Klip: judul panjang tidak menutupi layar, tanda › tetap kelihatan, lingkaran sampul tidak kosong.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const css = () => [...html().matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

test('judul Klip maks 2 baris', () => {
  const r = /\.cinfo h3\{([^}]*)\}/.exec(css());
  assert.ok(r, 'aturan judul Klip hilang');
  assert.match(r[1], /-webkit-line-clamp:2/);
  assert.match(r[1], /overflow:hidden/);
});

test('tanda › ada di tombol, bukan di dalam judul yang dipotong', () => {
  const c = css();
  assert.doesNotMatch(c, /\.ctt h3::after/, 'tanda › di dalam judul akan ikut terpotong');
  assert.match(c, /\.ctt::after\{content:"\\203A"/);
});

test('lingkaran sampul Klip: warna cadangan tetap ada di bawah gambar, jadi tidak kosong kalau gambarnya gagal', () => {
  const h = html();
  assert.match(h, /<button class="cpos"[^>]*>\$\{phTag\(x\.s,1\)\}\$\{imgTag\(po\|\|x\.e\.thumb,'',''\)\}<\/button>/,
    'phTag selalu dirender, gambar di atasnya');
  assert.match(h, /\.cpos img,\.cpos \.ph\{position:absolute;inset:0/, 'gambar & cadangan saling menumpuk');
});

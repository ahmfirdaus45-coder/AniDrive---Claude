import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const H = html();

test('tombol buka pemutar mini dinamai dari judul yang tampil, plus petunjuk tersembunyi', () => {
  const b = H.match(/<button class="miniopen" id="miniopen"[^>]*>.*?<\/button>/)?.[0] || '';
  assert.ok(b, 'tombol ada');
  assert.ok(!/aria-label/.test(b.split('>')[0]), 'aria-label "Buka pemutar" menyembunyikan judul trek');
  assert.match(b, /<span class="vh">Buka pemutar: <\/span>/);
  assert.match(b, /id="minitt"/);
});

test('teks kecil pemutar mini cukup kontras di latar warna sampul (alfa >= 0.8)', () => {
  const c = H.match(/\.mini \.mtx small\{[^}]*color:#ffffff([0-9a-f]{2})/)?.[1];
  assert.ok(c, 'warna putih beralfa');
  // latar terang terburuk: kanal maks 150 dicampur 62% dengan #111 -> ~99; butuh >= 224 untuk 4,5:1
  assert.ok(99 + (255 - 99) * (parseInt(c, 16) / 255) >= 224);
});

test('pemutar mini tipis & panjang, menyatu dengan menu bawah di HP; judul panjang bergeser', () => {
  const w = 'width:min\\(calc\\(100% - 24px\\),520px\\);';
  assert.match(H, new RegExp('\\.mini\\{[^}]*' + w + 'height:50px'));
  assert.match(H, new RegExp('body\\.live\\.hasmini:not\\(\\.clipon\\) \\.tabs\\{[^}]*' + w + 'height:58px'));
  assert.match(H, /body\.live \.mini\{bottom:calc\(66px \+ var\(--sb\)\)/);
  assert.match(H, /function miniT\(t\)\{[^\n]*esc\(t\)[^\n]*classList\.add\('mq'\)/);
});

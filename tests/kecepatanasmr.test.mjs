// Tombol kecepatan pemutar ASMR: nama untuk pembaca layar / kontrol suara memuat angka yang terlihat (mis. "1x").
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('label tombol kecepatan ASMR memuat teks yang terlihat', () => {
  const s = html();
  const m = s.match(/<button id="mprate" aria-label="([^"]*)">([^<]*)</);
  assert.ok(m, 'tombol mprate hilang');
  assert.ok(m[1].includes(m[2]), `label "${m[1]}" tidak memuat "${m[2]}"`);
  // ikut diperbarui saat kecepatan diubah
  assert.match(s, /\$\('mprate'\)\.textContent=r;\$\('mprate'\)\.setAttribute\('aria-label','Kecepatan '\+r\)/);
});

test('label timer tidur ASMR ikut menyebut sisa waktu yang terlihat', () => {
  const s = html();
  assert.match(s, /\$\('mpsl'\)\.textContent=t;\$\('mpsleep'\)\.setAttribute\('aria-label',on\?'Timer tidur '\+t:'Timer tidur'\)/);
});

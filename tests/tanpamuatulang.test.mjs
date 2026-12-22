// Balik ke app dari aplikasi lain dulu memuat ulang halaman (layar penuh pulih lewat reload), dan beranda
// digambar ulang tiap kembali. Kini muat ulang hanya saat baru dibuka, sekali per sesi; sesudahnya status bar
// disembunyikan pada ketukan berikutnya, dan cek isi baru saat kembali paling sering tiap 15 menit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
const get = n => new Function(extractConst(src, n) + `\nreturn ${n};`)();

test('fsMayReload: hanya di 15 detik pertama dan sekali per sesi', () => {
  const f = get('fsMayReload');
  assert.equal(f(2000, 0), true);
  assert.equal(f(2000, 1), false);
  assert.equal(f(60000, 0), false); // balik dari aplikasi lain: tidak muat ulang
});

test('balik ke app tidak lagi langsung memanggil location.reload tanpa syarat', () => {
  const i = src.indexOf('const fix=()=>');
  const body = src.slice(i, src.indexOf('const watch=', i));
  assert.match(body, /fsMayReload\(/);
  assert.match(body, /armFs\(\)/);
  assert.doesNotMatch(body, /n>=3/);
});

test('bgBack: cek isi baru saat kembali paling sering tiap 15 menit', () => {
  const f = get('bgBack');
  assert.equal(f(10 * 60000, 0), false);
  assert.equal(f(16 * 60000, 0), true);
  assert.match(src, /visibilitychange',\(\)=>\{if\(!document\.hidden&&bgBack\(Date\.now\(\),libChk\)\)bgLib\(\)\}/);
});

test('tidak memuat ulang saat pemutar terbuka atau halaman dipulihkan sesudah dibuang Android', () => {
  assert.match(src, /\|\|\$\('player'\)\.classList\.contains\('on'\)\|\|document\.wasDiscarded\)\{armFs\(\);return\}/);
});

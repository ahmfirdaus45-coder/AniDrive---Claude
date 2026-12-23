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

test('pemulihan layar penuh tidak pernah memuat ulang halaman (Iyos: "Nonaktifkan reload otomatis")', () => {
  const i = src.indexOf('const fix=()=>');
  const body = src.slice(i, src.indexOf('const watch=', i));
  assert.match(body, /armFs\(\)/);
  assert.doesNotMatch(body, /location\.reload/);
});

test('bgBack: cek isi baru saat kembali paling sering tiap 15 menit', () => {
  const f = get('bgBack');
  assert.equal(f(10 * 60000, 0), false);
  assert.equal(f(16 * 60000, 0), true);
  assert.match(src, /visibilitychange',\(\)=>\{if\(!document\.hidden&&bgBack\(Date\.now\(\),libChk,isAwk\(\)\)\)bgLib\(\)\}/);
});

test('versi baru dan pemasangan pertama tidak memuat ulang sendiri', () => {
  const i = src.indexOf('const fresh=()=>');
  assert.doesNotMatch(src.slice(i, src.indexOf('const chk=', i)), /apply\(\)/);
  assert.doesNotMatch(src, /sessionStorage\.setItem\('lk2_r',1\);location\.reload\(\)/);
  assert.match(src, /addEventListener\('controllerchange',r,\{once:true\}\)/);
});

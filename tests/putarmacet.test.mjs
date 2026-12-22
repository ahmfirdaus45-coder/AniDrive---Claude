// Jalur putar dikembalikan ke versi yang jalan (2cbe720) sesudah #205/#206 membuat semua video AniDrive tak bisa diputar.
// Iyos: "Menyiapkan pemutaran" terus dengan unduhan 0,01 KB/dtk (tidak ada data masuk), dan halaman masih dimuat ulang
// saat balik dari aplikasi lain. Sambungan Telegram yang mati diam-diam (biasanya sesudah app di latar belakang) dulu
// membuat permintaan menunggu tanpa akhir. Kini tiap langkah punya batas waktu dan disambung ulang, tahap yang ditunggu
// tampil di layar, dan penyebab muat ulang disebutkan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();

test('halaman: tahap penyiapan tampil', () => {
  assert.match(src, /<small id="bufs">/);
  assert.match(src, /else if\(m\.name==='stage'\)awkStage\(m\.data\)/);
  assert.match(src, /Belum ada data dari Telegram/);
});

test('rlCause: penyebab muat ulang disebutkan', () => {
  const f = new Function(extractConst(src, 'rlCause') + '\nreturn rlCause;')();
  assert.match(f('versi', false, 'reload'), /versi baru/);
  assert.match(f('layar', false, 'reload'), /layar penuh/);
  assert.match(f('', true, 'navigate'), /Android/);
  assert.match(f('', false, 'reload'), /Chrome/);
  assert.equal(f('', false, 'navigate'), '');
});

test('reload hanya dari tombol: versi baru lewat tombol Muat ulang (ditandai)', () => {
  assert.match(src, /rlWhy\('versi'\);location\.reload\(\)/);
  assert.match(src, /\$\('updb'\)\.onclick=apply/);
});

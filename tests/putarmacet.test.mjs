// Iyos: "Menyiapkan pemutaran" terus dengan unduhan 0,01 KB/dtk (tidak ada data masuk), dan halaman masih dimuat ulang
// saat balik dari aplikasi lain. Sambungan Telegram yang mati diam-diam (biasanya sesudah app di latar belakang) dulu
// membuat permintaan menunggu tanpa akhir. Kini tiap langkah punya batas waktu dan disambung ulang, tahap yang ditunggu
// tampil di layar, dan penyebab muat ulang disebutkan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, read, extractConst } from './_util.mjs';

const src = html(), w = read('tgsrc/worker.js');

test('worker: sambung, cari file, server file, unduh punya batas waktu dan sambung ulang', () => {
  assert.match(w, /await withTimeout\(client\.connect\(\), 20000/);
  assert.match(w, /withTimeout\(client\.getMessages\(peer, \{ ids: miss \}\), 20000\)/);
  assert.match(w, /withTimeout\(client\.getSender\(d\.dcId\), 25000/);
  assert.match(w, /if \(e\.timeout && a < 3\) \{ senderOk\.delete\(d\.dcId\); await dropSender\(d\.dcId, sender\); continue; \}/);
  assert.match(w, /dataPut, ping \};/);
  assert.match(read('tg-worker.js'), /Server file Telegram tidak menjawab/);
});

test('withTimeout menolak dengan e.timeout', async () => {
  const fn = new Function(w.slice(w.indexOf('function withTimeout'), w.indexOf('// tahap penyiapan')) + '\nreturn withTimeout;')();
  await assert.rejects(fn(new Promise(() => {}), 10, 'x'), (e) => e.timeout && e.message === 'x');
  assert.equal(await fn(Promise.resolve(5), 100), 5);
});

test('halaman: tahap penyiapan tampil, sambungan dicek saat balik ke app', () => {
  assert.match(src, /<small id="bufs">/);
  assert.match(src, /else if\(m\.name==='stage'\)awkStage\(m\.data\)/);
  assert.match(src, /if\(!document\.hidden&&isAwk\(\)&&TG\.ok\)tgCall\('ping'\)/);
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

test('versi baru tidak memuat ulang halaman yang baru dibuka lagi dengan pemutar/halaman sebelumnya', () => {
  assert.match(src, /idle\(\)&&!restoring\(\)\)\{/);
  assert.match(src, /rlWhy\('versi'\);location\.reload\(\)/);
  assert.match(src, /rlWhy\('layar'\);location\.reload\(\)/);
});

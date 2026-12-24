// APK 2.7: aplikasi pulih sendiri kalau mesin tampilan mati, koneksi putus, atau dibuka tanpa internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, read } from './_util.mjs';
const J = f => read('android/app/src/main/java/com/anidrive/app/' + f + '.java');
test('mesin tampilan mati tidak menutup aplikasi', () => {
  const w = J('Web');
  assert.match(w, /onRenderProcessGone[\s\S]*?return true;/);
  assert.match(w, /Pump\.failAll/); assert.match(w, /act\.rebuild/);
});
test('gagal memuat = layar AniDrive sendiri, bukan halaman galat browser', () => {
  assert.match(J('Web'), /onReceivedError[\s\S]*?act\.failed\(\)/);
  assert.match(J('MainActivity'), /registerDefaultNetworkCallback/);
});
test('pemutar menyambung lagi sendiri, tanpa emoji sebagai ikon', () => {
  const p = J('PlayerActivity');
  assert.match(p, /tries < /); assert.match(p, /MediaSession\.Builder/);
  assert.doesNotMatch(p + J('Touch'), /[\u{1F300}-\u{1FAFF}\u2600]/u);
});
test('laporan bug menyertakan alasan aplikasi berhenti', () => {
  assert.match(html(), /natCrash\?'Aplikasi pernah berhenti/);
  assert.match(J('App'), /getHistoricalProcessExitReasons/);
});

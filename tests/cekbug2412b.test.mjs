// Cek bug 24 Des malam: pemutar aplikasi tidak lagi salah menyalahkan subtitel, sambung ulang 5 kali untuk video tanpa subtitel,
// tombol pemutar tidak muncul di jendela kecil saat permukaan diganti, kecerahan awal benar di HP berskala >255, nomor telepon disensor utuh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, read } from './_util.mjs';
const PA = read('android/app/src/main/java/com/anidrive/app/PlayerActivity.java');
const TC = read('android/app/src/main/java/com/anidrive/app/Touch.java');
const err = PA.slice(PA.indexOf('public void onPlayerError'), PA.indexOf('showError(e);', PA.indexOf('public void onPlayerError')));

test('daftar subtitel kosong tidak dianggap punya subtitel (natSubs selalu mengirim daftar)', () => {
  assert.doesNotMatch(err, /optJSONArray\("files"\) == null/);
  assert.match(err, /fs != null && fs\.length\(\) > 0/);
  assert.match(err, /tries < \(hasSubs && subFail \? 2 : 5\)/);
});

test('lanjut tanpa subtitel hanya kalau berkas subtitelnya yang gagal', () => {
  assert.match(err, /if \(hasSubs && subFail\) \{/);
  assert.match(PA, /addAnalyticsListener\(new AnalyticsListener\(\) \{[\s\S]{0,300}onLoadError\([\s\S]{0,300}!info\.uri\.equals\(PumpSource\.wrap\(src\)\)\) subFail = true/);
  // tiap episode mulai dari nol
  const ld = PA.slice(PA.indexOf('private void load(String json)'), PA.indexOf('private void load(String json)') + 1500);
  assert.match(ld, /subFail = false;/);
  for (const i of ['analytics.AnalyticsListener', 'source.LoadEventInfo', 'source.MediaLoadData']) assert.match(PA, new RegExp('import androidx\\.media3\\.exoplayer\\.' + i.replace('.', '\\.') + ';'));
});

test('permukaan baru di jendela kecil tanpa tombol pemutar', () => {
  const mk = PA.slice(PA.indexOf('private PlayerView makePv'), PA.indexOf('return v;', PA.indexOf('private PlayerView makePv')));
  assert.match(mk, /SDK_INT >= 24 && isInPictureInPictureMode\(\)\) v\.setUseController\(false\)/);
});

test('kecerahan awal: skala HP lebih dari 255 dikenali', () => {
  const f = TC.slice(TC.indexOf('private float brightness()'));
  assert.match(f, /config_screenBrightnessSettingMaximum/);
  assert.doesNotMatch(f, /SCREEN_BRIGHTNESS\) \/ 255f/);
  const pick = raw => { let max = 255; if (raw > max) max = raw <= 1023 ? 1023 : raw <= 2047 ? 2047 : 4095; return Math.min(1, raw / max); };
  assert.ok(pick(1000) < 1 && pick(2047) === 1 && pick(128) > .4);
});

test('nomor telepon dengan + disensor tanpa sisa tanda +', () => {
  const { lgSafe } = load(['lgSafe']);
  assert.equal(lgSafe('kirim ke +6281234567890 gagal'), 'kirim ke [nomor] gagal');
  assert.equal(lgSafe('id 0812345678901'), 'id [nomor]');
  assert.equal(lgSafe('versi 2.7 build 14'), 'versi 2.7 build 14');
});

test('Klip trailer/Shorts: ikon jeda AniDrive disembunyikan, cukup ikon di tengah video', () => {
  const h = read('index.html');
  assert.match(h, /\.cl\.ctr \.cpaused,\.cl\.ctr\.paused \.cpaused\{display:none\}/);
  // klip video sendiri (Klipmu) tetap punya ikon jeda
  assert.match(h, /\.cl\.paused \.cpaused\{display:grid\}/);
});

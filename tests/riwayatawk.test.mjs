// Sumber Awanku Drive: riwayat tonton disimpan lewat Telegram (AniDrive Data/anidrive-state.json), jadi sinkronnya
// tidak boleh menunggu login Google. Dulu bootAwk hanya memanggil syncLoad kalau token Google masih berlaku, dan saat
// app dibuka lagi (visibilitychange) juga dicek token Google, sehingga masuk lewat Telegram saja atau token Google yang
// sudah kedaluwarsa (1 jam) membuat riwayat tidak pernah dibaca maupun disimpan ke Awanku Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
const mk = (env) => new Function(...Object.keys(env), extractConst(src, 'syncCan') + extractConst(src, 'syncWhere') + 'return {syncCan,syncWhere}')(...Object.values(env));

test('syncCan: Awanku cukup login Telegram, Google tetap butuh token', () => {
  assert.equal(mk({ isAwk: () => true, tgOn: () => true, token: null }).syncCan(), true);
  assert.equal(mk({ isAwk: () => true, tgOn: () => false, token: 'x' }).syncCan(), false);
  assert.equal(mk({ isAwk: () => false, tgOn: () => true, token: null }).syncCan(), false);
  assert.equal(mk({ isAwk: () => false, tgOn: () => false, token: 'x' }).syncCan(), true);
});

test('bootAwk memanggil syncLoad tanpa syarat token Google', () => {
  const i = src.indexOf('async function bootAwk(');
  const body = src.slice(i, src.indexOf('\n', src.indexOf('restoreNav()', i)));
  assert.match(body, /restoreNav\(\);syncLoad\(\);/);
  assert.doesNotMatch(body, /if\(token\)syncLoad\(\)/);
});

test('kembali ke app: sinkron memakai syncCan, bukan token Google', () => {
  assert.match(src, /else if\(syncCan\(\)&&!\$\('app'\)\.hidden\)syncLoad\(\)\}\)/);
  assert.doesNotMatch(src, /else if\(token&&!\$\('app'\)\.hidden\)syncLoad\(\)/);
});

test('catatan sinkron menyebut Awanku Drive saat sumbernya Awanku', () => {
  assert.equal(mk({ isAwk: () => true, tgOn: () => true, token: null }).syncWhere(), ' · riwayat tersimpan di Awanku Drive');
  assert.equal(mk({ isAwk: () => false, tgOn: () => true, token: null }).syncWhere(), ' · riwayat tersimpan di Drive');
  const i = src.indexOf('function renderSyncNote(');
  const fn = src.slice(i, src.indexOf('\n', i));
  assert.doesNotMatch(fn, /'· riwayat tersimpan di Drive'|' · riwayat tersimpan di Drive'/);
  assert.match(fn, /syncOk\?syncWhere\(\):''/);
});

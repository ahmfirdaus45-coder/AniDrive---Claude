// Unduhan Pintar mati kecuali dinyalakan sendiri; unduhan otomatis diberi label dan sakelarnya ada di halaman Unduhan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
test('mati dari awal', () => assert.match(h, /natSdOn=ld\('lk2_sdon',false\)/));
test('sakelar di halaman Unduhan, bukan di Aplikasi', () => {
  assert.match(h, /grp\('dl','Unduhan',`<div class="pgsto" id="pgsto"><\/div><div id="pgdls"[^\n]*\$\{natDlHtml\(\)\}/);
  assert.match(/function natDlHtml\(\).*/.exec(h)[0], /pgTg\('pgsd'/);
  assert.doesNotMatch(/function natPrefsHtml\(\)[\s\S]*?\nfunction/.exec(h)[0], /pgTg\('pgsd'/);
});
test('dimatikan: semua unduhan otomatis dihapus, unduhan sendiri tetap', () => {
  const f = new Function('SD', 'prog', 'natSdOn', 'return Object.keys(SD).filter(id=>prog[id]?.done||!natSdOn)');
  assert.ok(h.includes('rm=Object.keys(SD).filter(id=>prog[id]?.done||!natSdOn)'));
  assert.deepEqual(f({ a: 1, b: 1 }, {}, false), ['a', 'b']);
});

// Mode terang: kotak promo Klip ("Bingung mau nonton apa?") bertulisan putih. Kalau gambarnya belum/tidak termuat
// (offline, banner gagal), latarnya tidak boleh putih (var(--card) di mode terang) supaya tulisannya tetap terbaca.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const lum = hex => {
  const c = hex.replace('#', '').match(/../g).map(x => parseInt(x, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

test('mode terang: latar cadangan promo Klip gelap, tulisan putih kontras >= 4.5', () => {
  const h = html();
  const m = h.match(/html\.light \.kp\{background:(#[0-9a-f]{6})\}/i);
  assert.ok(m, 'html.light .kp punya latar cadangan sendiri');
  assert.match(h, /html\.light \.fs,html\.light \.kp\{color:#fff\}/);
  const ratio = (1 + 0.05) / (lum(m[1]) + 0.05);
  assert.ok(ratio >= 4.5, `kontras ${ratio.toFixed(2)}`);
});

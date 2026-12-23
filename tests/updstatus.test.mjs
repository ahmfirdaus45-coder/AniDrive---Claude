// Spanduk "Versi baru tersedia" muncul tanpa fokus; pembaca layar perlu mengumumkannya (role=status), sama seperti #reauth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('spanduk versi baru & sambungan Google diumumkan pembaca layar', () => {
  const h = html();
  assert.match(h, /<div class="upd" id="upd" role="status">Versi baru tersedia<button id="updb">Muat ulang<\/button>/);
  assert.match(h, /<div class="upd" id="reauth" role="status">/);
});

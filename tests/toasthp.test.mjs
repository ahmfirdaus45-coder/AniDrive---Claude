// Pesan singkat (toast) dan snackbar "Urungkan": dulu satu baris tanpa batas lebar (white-space:nowrap), jadi pesan
// panjang seperti "Unduhan hanya lewat Wi-Fi. Ubah di Pengaturan Aplikasi." atau nama judul salinan terpotong di kiri
// dan kanan layar HP (~360 px). Juga belum diumumkan pembaca layar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const h = html();
const rule = (sel) => { const i = h.indexOf(sel + '{position:fixed'); assert.ok(i >= 0, sel); return h.slice(i, h.indexOf('}', i) + 1); };

test('toast: muat di layar HP, pesan panjang turun ke baris berikutnya', () => {
  const r = rule('.toast');
  assert.match(r, /max-width:calc\(100% - 32px\)/);
  assert.match(r, /width:max-content/);
  assert.match(r, /white-space:normal/);
  assert.doesNotMatch(r, /nowrap/);
});

test('snackbar: teks boleh turun baris, tombol Urungkan tetap utuh', () => {
  const r = rule('.snack');
  assert.match(r, /max-width:calc\(100% - 24px\)/);
  assert.doesNotMatch(r, /nowrap/);
  assert.match(h, /\.snack button\{[^}]*white-space:nowrap;flex:none\}/);
});

test('toast dan teks snackbar diumumkan pembaca layar', () => {
  assert.match(h, /<div class="toast" id="toast" role="status" aria-live="polite"><\/div>/);
  assert.match(h, /<span id="snackt" role="status" aria-live="polite"><\/span>/);
});

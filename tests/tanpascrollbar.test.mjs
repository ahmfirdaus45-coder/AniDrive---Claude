// 23 Des Iyos: garis gulir (scrollbar) di kanan tidak boleh ada di mana pun, di web maupun aplikasi asli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, read } from './_util.mjs';

test('CSS menyembunyikan scrollbar semua elemen tanpa mematikan gulir', () => {
  const h = html();
  assert.match(h, /\*\{scrollbar-width:none\}\*::-webkit-scrollbar\{display:none;width:0;height:0\}/);
  assert.ok(!/overflow-y:hidden\}\*::-webkit-scrollbar/.test(h));
});

test('WebView aplikasi asli tidak menggambar scrollbar', () => {
  const w = read('android/app/src/main/java/com/anidrive/app/Web.java');
  assert.match(w, /setVerticalScrollBarEnabled\(false\)/);
  assert.match(w, /setHorizontalScrollBarEnabled\(false\)/);
});

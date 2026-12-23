// Jarak isi ke tepi layar diatur satu variabel --gx: di HP (<=600px) 10px, di layar lebar tetap max(4vw,16px).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('jarak tepi lewat --gx, di HP lebih rapat', () => {
  const h = html();
  assert.doesNotMatch(h, /max\(4vw,16px\)(?!\})/, 'tidak ada lagi jarak tepi yang ditulis langsung');
  assert.match(h, /:root\{--st:0px;--sb:0px;--gx:max\(4vw,16px\)\}/);
  assert.match(h, /@media \(max-width:600px\)\{:root\{--gx:10px\}\}/);
  assert.ok((h.match(/var\(--gx\)/g) || []).length >= 19);
});

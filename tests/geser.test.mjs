import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const src = html();
test('geseran dari tepi atas/bawah tidak mengatur kecerahan/volume', () => {
  const { swEdge: f } = new Function(extractConst(src, 'swEdge') + ';return{swEdge}')();
  for (const y of [0, 20, 55]) assert.equal(f(y, 393), true);
  for (const y of [90, 200, 340]) assert.equal(f(y, 393), false);
  assert.equal(f(385, 393), true);
});
test('garis scroll disembunyikan juga di HP', () => {
  assert.match(src, /\nhtml,\.sheet,\.player,\.ppanel,\.ssmenu\{scrollbar-width:none\}/);
});

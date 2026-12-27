// 27 Des: versi desktop dulu cuma tampilan HP yang ditarik lebar (menu bawah menutupi konten, video terpotong).
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
const i = h.indexOf('@media (min-width:1000px) and (min-height:561px) and (hover:hover) and (pointer:fine){');
const css = h.slice(i, h.indexOf('</style>', i));

test('tata letak desktop hanya untuk layar lebar dengan mouse, tidak untuk aplikasi Android', () => {
  assert.ok(i > 0);
  for (const l of css.split('\n').slice(1)) for (const [, sel] of l.matchAll(/([^{}]+)\{[^}]*\}/g))
    if (!sel.trim().startsWith('/*') && sel.trim()) assert.match(sel, /html(\.light)?:not\(\.nat\)/, sel);
});
test('menu di samping, video tidak dipotong, tombol layar penuh tetap ada', () => {
  assert.match(css, /body\.live\{padding-left:var\(--rl\)\}/);
  assert.match(css, /\.tabs\{left:0;top:0;bottom:0/);
  assert.match(css, /:not\(\.zoom\) video\{object-fit:contain\}/);
  assert.match(css, /\.player\.land #pfs\{display:flex\}/);
});

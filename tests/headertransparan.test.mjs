// Bilah atas transparan saat digulir: gradasi tipis tanpa latar pekat dan tanpa blur, logo & ikon diberi bayangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('header transparan bergradasi saat digulir', () => {
  const h = html();
  assert.match(h, /\nbody\.scrolled header\{background:linear-gradient\(180deg,#000000a6 0,#00000059 60%,#0000 100%\)\}/);
  assert.match(h, /body\.scrolled header :is\(\.logo,button\)\{filter:drop-shadow/);
  assert.match(h, /html\.light body\.scrolled header\{background:linear-gradient/);
  assert.doesNotMatch(h, /body\.scrolled header\{[^}]*backdrop-filter/);
});

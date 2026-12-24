// Permintaan pemilik (dua kali): belakang logo & ikon transparan saat digulir. Semua aturan latar header diperiksa,
// jadi aturan pekat yang ditambahkan belakangan di tempat lain juga ketahuan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('header transparan saat digulir, di mode gelap dan terang', () => {
  const h = html(), rules = [...h.matchAll(/body\.scrolled header\{([^}]*)\}/g)].map(m => m[1]);
  assert.equal(rules.length, 2);
  for (const r of rules) {
    assert.doesNotMatch(r, /backdrop-filter/);
    const a = [...r.matchAll(/#(?:000000|ffffff)([0-9a-f]{2})\b/g)].map(m => parseInt(m[1], 16) / 255);
    assert.ok(a.length && Math.max(...a) <= 0.35, r);
    assert.match(r, /(#0000|#fff0) 100%/);
  }
  assert.match(h, /body\.scrolled header :is\(\.logo,button\)\{filter:drop-shadow/);
});

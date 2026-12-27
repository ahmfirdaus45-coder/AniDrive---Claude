import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// Daftar episode memakai class "eps dle". Halaman Unduhan pernah memakai nama "dle" juga, sehingga tombol unduh melebar penuh dan episodenya hilang.
test('gaya "dle" hanya untuk daftar episode', () => {
  assert.match(html, /<ul class="eps dle">/);
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  const semua = css.match(/(?:\.eps)?\.dle(?![\w-])/g);
  assert.ok(semua.length >= 2);
  assert.deepEqual(semua.filter(x => x !== '.eps.dle'), []);
  assert.doesNotMatch(html, /class="dle"/);
});

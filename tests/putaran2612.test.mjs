import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Pengaturan: judul kelompok h3 sesudah h2 "Pengaturan" (dulu h4, urutan judul loncat)', () => {
  assert.match(html, /`<h3 class="pgbt">\$\{t\}<\/h3>/);
  assert.doesNotMatch(html, /<h4 class="pgbt">/);
});

test('Gaya subtitel: h3 di Pengaturan, tetap h5 di panel pemutar', () => {
  const i = html.indexOf('function subStyleHtml(');
  const fn = html.slice(i, html.indexOf('\n', i));
  assert.match(fn, /^function subStyleHtml\(h='h5'\)/);
  assert.doesNotMatch(fn, /<h5>/);
  assert.equal((fn.match(/<\$\{h\}>/g) || []).length, 5);
  assert.match(html, /<div class="pgsst" id="pgsst">\$\{subStyleHtml\('h3'\)\}/);
  assert.match(html, /\$\('pgsst'\)\.innerHTML=subStyleHtml\('h3'\)\+sPrev\(\)/);
  assert.match(html, /function subStylePanel\(\)\{panel\(phb\('Gaya subtitel'\)\+subStyleHtml\(\)/);
  assert.match(html, /\.pgsst :is\(h3,h5\)\{margin:12px 0 4px/);
  // fungsi tetap jalan
  const subSt = { sz: 'm', bg: 'sh', cl: 'w', pos: 'n', lang: 'santai' };
  const f = new Function('subSt', fn + ';return subStyleHtml');
  const out3 = f(subSt)('h3'), out5 = f(subSt)();
  assert.equal((out3.match(/<h3>/g) || []).length, 5);
  assert.equal((out5.match(/<h5>/g) || []).length, 5);
  assert.match(out3, /aria-pressed="true">Sedang/);
});

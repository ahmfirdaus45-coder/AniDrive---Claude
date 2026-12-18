import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const H = html();
const sCard = H.split('\n').find(l => l.startsWith('const sCard='));
const top = H.split('\n').find(l => l.includes("row('Top 10 Minggu Ini'"));

test('kartu judul tak pakai aria-label, jadi namanya = semua tulisan di kartu', () => {
  assert.ok(sCard, 'sCard ada');
  assert.ok(!/aria-label/.test(sCard), 'aria-label judul saja menyembunyikan jumlah episode & Baru');
  assert.match(sCard, /<span class="cap">\$\{esc\(s\.title\)\}<\/span>/);
});

test('Top 10 tetap menyebut nomor urut lewat teks tersembunyi', () => {
  assert.match(top, /<span class="vh">Nomor \$\{i\+1\}: <\/span>/);
  assert.match(top, /class="tn" aria-hidden="true"/);
  assert.ok(!/aria-label="Nomor/.test(top));
});

test('kelas .vh benar-benar tak terlihat tapi tetap dibaca', () => {
  const css = H.match(/\.vh\{[^}]*\}/)?.[0] || '';
  assert.match(css, /position:absolute/);
  assert.match(css, /clip/);
  assert.ok(!/display:none|visibility:hidden/.test(css));
});

test('kartu episode juga dinamai dari tulisannya (episode + judul)', () => {
  const l = H.split('\n').find(x => x.includes('<button class="card w" data-e="${esc(e.id)}"'));
  assert.ok(l);
  assert.ok(!/data-e="\$\{esc\(e\.id\)\}" aria-label/.test(l));
});

// Jelajahi Kategori di bawah Beranda: kotak per kategori/genre dengan poster dari koleksi sendiri.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html(), src = h.slice(h.indexOf('const KI={'), h.indexOf("$('rows').addEventListener('click',e=>{const b=e.target.closest('[data-kg]"));
const run = S => new Function('S', 'CT', 'sGen', 'gLab', 'posterSrc', 'rates', 'alOf', 'esc', 'imgTag', src + 'return katGrid()')(S, ['Anime'], s => s.g, g => g, s => s.id, {}, () => null, String, u => `[${u}]`);
const mk = (n, g) => Array.from({ length: n }, (_, i) => ({ id: g[0][0] + i, cat: 'Anime', g }));
test('genre dewasa tidak ditampilkan, jumlah kotak kelipatan tiga', () => {
  const o = run([...mk(4, ['Action']), ...mk(4, ['Romance']), ...mk(4, ['Hentai']), ...mk(4, ['Drama'])]);
  assert.equal(o.match(/class="kt"/g).length, 3);
  assert.doesNotMatch(o, /Hentai/);
  assert.match(o, /data-kc="Anime"[\s\S]*data-kg="Action"/);
});
test('koleksi tanpa data genre tidak menampilkan bagian kosong', () => assert.equal(run(mk(5, ['Ecchi'])), ''));
test('tiap kotak paling banyak 3 poster', () => {
  const o = run([...mk(9, ['Action', 'Drama', 'Comedy'])]);
  for (const k of o.split('class="kt"').slice(1)) assert.equal(k.match(/<i>/g).length, 3);
});

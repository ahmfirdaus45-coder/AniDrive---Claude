// Iyos: penyiapan pemutaran sesudah #203/#204 malah lebih lambat daripada sebelumnya, dan app jadi sering dimuat
// ulang saat balik. Penyiapan awal (warm), cache potongan di HP (ad-awkedge) dan antrean berprioritas dibuang;
// jalur putar kembali seperti #194. Sisa cache potongan di HP dihapus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './_util.mjs';

test('penyiapan awal ringan: tanpa cache potongan di HP dan antrean berprioritas lama; potongan kecil punya jalur cadangan', () => {
  const h = read('index.html'), w = read('tgsrc/worker.js'), s = read('tgsrc/span.mjs'), sw = read('sw.js');
  assert.match(h, /function awkWarm\(e\)\{if\(.*\|\|saver/);
  assert.match(w, /jatuh ke jalur biasa/);
  assert.doesNotMatch(w, /edgeLoad|makeSched/);
  assert.doesNotMatch(s, /makeSched/);
  assert.doesNotMatch(sw, /pr: 0|awkSid/);
  assert.match(h, /caches\.delete\('ad-awkedge'\)/);
  assert.match(w, /const p = fetchChunk\(msgId, offset, limit\);/);
});

// Awanku Drive: Telegram kadang minta menunggu (FLOOD_WAIT) saat potongan video diambil. Jeda di atas 60 detik dulu
// ditunggu tanpa batas, jadi video diam berputar tanpa pesan; sekarang jeda pendek ditunggu, jeda panjang dilaporkan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floodDelay } from '../tgsrc/span.mjs';
import { read } from './_util.mjs';

test('floodDelay: jeda pendek ditunggu maks. 3 kali, jeda panjang langsung gagal', () => {
  assert.equal(floodDelay({ seconds: 5 }, 0), 5300);
  assert.equal(floodDelay({ seconds: 30 }, 2), 30300);
  assert.equal(floodDelay({ seconds: 5 }, 3), -1);
  assert.equal(floodDelay({ seconds: 31 }, 0), -1);
  assert.equal(floodDelay({ seconds: 900 }, 0), -1);
  assert.equal(floodDelay({}, 0), 0);
  assert.equal(floodDelay(null, 0), 0);
});

test('worker memakai floodDelay dan melapor 429, tidak lagi tidur tanpa batas', () => {
  const w = read('tgsrc/worker.js');
  const i = w.indexOf('async function fetchChunk(');
  const fn = w.slice(i, w.indexOf('\nfunction chunk(', i));
  assert.match(fn, /floodDelay\(e, a\)/);
  assert.match(fn, /e\.status = 429/);
  assert.doesNotMatch(fn, /if \(e\.seconds\) \{ await sleep\(e\.seconds \* 1000 \+ 300\); continue; \}/);
  assert.match(read('tg-worker.js'), /meminta menunggu/);
  assert.match(read('index.html'), /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

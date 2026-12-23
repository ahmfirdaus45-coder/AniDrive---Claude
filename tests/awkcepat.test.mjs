// readRange di worker: potongan kecil dulu, 1 MB menyusul, dan jatuh ke jalur biasa kalau potongan kecil ditolak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './_util.mjs';
import { readSpan, smallPiece, SMALL, ramp } from '../tgsrc/span.mjs';
const w = read('tgsrc/worker.js');
const src = w.slice(w.indexOf('const runs'), w.indexOf('/**\n * Pemanasan'));
const MB = 1048576, size = 3 * MB + 5000, file = new Uint8Array(size).map((_, i) => (i * 31) % 251);
function mk(tolak) {
  const log = [], cache = new Map();
  const chunk = (id, off, limit = MB) => { const k = `1:x:${off}${limit === MB ? '' : ':' + limit}`; if (!cache.has(k)) { log.push([off, limit]); cache.set(k, tolak && limit !== MB ? Promise.reject(new Error('LIMIT_INVALID')) : Promise.resolve(file.slice(off, off + limit))); } return cache.get(k); };
  const f = new Function('ensureDocs', 'smallPiece', 'SMALL', 'CHUNK', 'cache', 'docs', 'chunk', 'readSpan', 'isLost', 'ramp', src + 'return readRange')(async () => [{ msgId: 1, size }], smallPiece, SMALL, MB, cache, new Map([[1, { doc: { id: 'x' } }]]), chunk, readSpan, () => false, ramp);
  return { f, log };
}
for (const tolak of [false, true]) test('readRange benar' + (tolak ? ' walau potongan kecil ditolak' : ', potongan kecil diminta lebih dulu'), async () => {
  const { f, log } = mk(tolak);
  for (const [a, b] of [[0, SMALL - 1], [2 * MB + 77, 2 * MB + SMALL - 1], [size - 10, size - 1], [SMALL, MB - 1]])
    assert.deepEqual((await f({ g: [1], start: a, end: b })).buf, file.slice(a, b + 1));
  assert.deepEqual(log[0], [0, SMALL]);
  for (const [o, l] of log) assert.equal(o % l, 0, 'offset kelipatan ukuran');
});
test('ramp: baca-duluan naik saat menyambung, kembali 0 sesudah lompat', () => {
  const st = new Map();
  const r = (a, b) => ramp(st, 1, a, b);
  assert.deepEqual([r(0, 9), r(10, 19), r(20, 29), r(30, 39), r(40, 49), r(50, 59)], [0, 1, 2, 3, 4, 4]);
  assert.equal(r(500, 509), 0);
  assert.equal(r(510, 519), 1);
});

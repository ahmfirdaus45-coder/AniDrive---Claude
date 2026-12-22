// Awal putar video Awanku Drive ("Menyiapkan pemutaran…") lama: potongan Telegram berikutnya baru diminta sesudah
// potongan sekarang tiba, dan mulai di tengah file (lanjut tonton/geser waktu) menunggu dua potongan berturut-turut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readSpan } from '../tgsrc/span.mjs';
import { read } from './_util.mjs';

const CH = 8;
const parts = [{ size: 40 }];
const src = new Uint8Array(40).map((_, i) => i);

test('readSpan: potongan sesudahnya diminta bersamaan, sebelum potongan pertama tiba', async () => {
  const asked = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const get = (pi, off) => { asked.push(off); return off === 0 ? gate.then(() => src.slice(0, CH)) : Promise.resolve(src.slice(off, off + CH)); };
  const p = readSpan(parts, 0, 7, get, { prefetch: 3, chunk: CH });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, [0, 8, 16, 24], 'potongan 1-3 sudah diminta walau potongan 0 belum tiba');
  release();
  assert.deepEqual([...await p], [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('readSpan: isi tetap benar lintas potongan dan lintas bagian file', async () => {
  const P = [{ size: 12 }, { size: 20 }];
  const all = new Uint8Array(32).map((_, i) => 100 + i);
  const get = (pi, off) => Promise.resolve(all.slice((pi ? 12 : 0) + off, (pi ? 12 : 0) + Math.min(off + CH, P[pi].size)));
  assert.deepEqual([...await readSpan(P, 5, 25, get, { prefetch: 2, chunk: CH })], [...all.slice(5, 26)]);
});

test('service worker: potongan pertama dari tengah file berhenti di batas 1 MB', () => {
  const sw = read('sw.js');
  assert.match(sw, /const first = await awkAsk\(c, \{ id, start: a, end: Math\.min\(want, a - \(a % AWK_CH\) \+ AWK_CH - 1\), pr: 0, sid \}\);/);
  assert.match(read('index.html'), /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

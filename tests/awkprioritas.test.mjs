// "Menyiapkan pemutaran" lama, terutama Lanjutkan Menonton: diukur di Chrome dengan service worker asli dan Telegram
// tiruan (jeda 250 ms, 1,5 MB/dtk). Pemutar MKV membaca awal file, lalu indeks Cues di ujung, lalu posisi lanjut
// tonton. Dulu potongan indeks & posisi itu antre di belakang 4 MB baca-duluan dan sisa aliran lama: 6,9 dtk.
// Dengan antrean berprioritas: 3,4 dtk (mulai dari awal tetap ~1 dtk, tanpa tambahan tersendat).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSched, readSpan } from '../tgsrc/span.mjs';
import { read } from './_util.mjs';

const tick = () => new Promise((r) => setTimeout(r, 0));

test('makeSched: prioritas lebih tinggi jalan lebih dulu, paling banyak max', async () => {
  const s = makeSched(1), order = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  s.add(1, async () => { order.push('a'); await gate; });
  s.add(2, async () => { order.push('pre'); });
  s.add(1, async () => { order.push('b'); });
  s.add(0, async () => { order.push('seek'); });
  await tick();
  assert.deepEqual(order, ['a']);
  release();
  await tick(); await tick(); await tick(); await tick(); await tick(); await tick();
  assert.deepEqual(order, ['a', 'seek', 'b', 'pre']);
});

test('makeSched: baca-duluan tidak dikirim selama ada permintaan lain berjalan', async () => {
  const s = makeSched(3), order = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  s.add(1, async () => { order.push('a'); await gate; });
  s.add(2, async () => { order.push('pre'); });
  await tick(); await tick();
  assert.deepEqual(order, ['a']);
  release();
  await tick(); await tick(); await tick(); await tick();
  assert.deepEqual(order, ['a', 'pre']);
});

test('makeSched: drop membuang yang belum jalan, bump menaikkan prioritas', async () => {
  const s = makeSched(1), order = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  s.add(1, async () => { order.push('a'); await gate; });
  const p1 = s.add(2, async () => order.push('p1'));
  const p2 = s.add(2, async () => order.push('p2'));
  let dropped = 0;
  p1.onDrop = () => dropped++;
  s.bump(p2, 1);
  s.drop((j) => j.prio >= 2);
  await assert.rejects(p1.p, (e) => e.skipped);
  assert.equal(dropped, 1);
  release();
  await p2.p;
  assert.deepEqual(order, ['a', 'p2']);
});

test('readSpan: potongan yang diminta memakai prio, baca-duluan prio 2', async () => {
  const seen = [];
  const parts = [{ size: 5 * 4 }];
  await readSpan(parts, 0, 3, (pi, off, prio) => { seen.push([off, prio]); return Promise.resolve(new Uint8Array(4)); }, { prefetch: 2, chunk: 4, prio: 0 });
  assert.deepEqual(seen, [[0, 0], [4, 2], [8, 2]]);
});

test('jalur pemutar membawa prioritas: SW → halaman → worker', () => {
  const sw = read('sw.js'), w = read('tgsrc/worker.js'), h = read('index.html');
  assert.match(sw, /pr: 0, sid \}\);/);
  assert.match(sw, /pr: 1, sid \}\);/);
  assert.match(h, /pr:d\.pr===0\?0:1,sid:\+d\.sid\|\|0\}/);
  assert.match(w, /if \(prio === 0\) sched\.drop\(\(j\) => j\.prio >= 2\)/);
  assert.match(w, /sid < curSid \? 1\.5 : 1/);
  assert.match(read('tg-worker.js'), /dilewati/);
});

test('halaman memberi tahu kalau Android membuang AniDrive dari memori (bukan reload dari kode)', () => {
  assert.match(read('index.html'), /const wasDisc=\(\)=>!!document\.wasDiscarded/);
});

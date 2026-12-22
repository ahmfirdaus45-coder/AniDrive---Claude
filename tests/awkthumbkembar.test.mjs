// Thumbnail episode di Awanku Drive (AniDrive Data/thumb-<id episode>.jpg): dua perangkat bisa membuat thumbnail episode
// yang sama sebelum saling tahu (daftar folder data hanya dibaca ulang saat seluruh channel dibaca). Dulu tiap perangkat
// mengunggah kembarannya sendiri dan daftar memakai yang paling lama; sekarang yang sudah ada dipakai, dan yang terbaru menang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, dataOf, latestFile, latestState, STATE_NAME } from '../tgsrc/awkindex.mjs';
import { read } from './_util.mjs';

const cap = (meta) => `${meta.n}\n\n#awkdrive ${JSON.stringify(meta)}`;
let mid = 500;
const msg = (meta, doc) => ({ msgId: mid--, text: cap(meta), ...(doc || {}) });

test('dataOf: thumbnail kembar -> yang terakhir diubah', () => {
  const ch = [ // terbaru dulu, seperti iterMessages
    msg({ id: 'tB', k: 'f', n: 'thumb-awk_ep1.jpg', p: 'dat', cr: 20, e: 20 }, { size: 4 }),
    msg({ id: 'tA', k: 'f', n: 'thumb-awk_ep1.jpg', p: 'dat', cr: 10, e: 10 }, { size: 3 }),
    msg({ id: 't2', k: 'f', n: 'thumb-awk_ep2.jpg', p: 'dat', cr: 5, e: 5 }, { size: 3 }),
    msg({ id: 'dat', k: 'd', n: 'AniDrive Data', p: 'root' }),
  ];
  const d = dataOf(buildIndex(ch));
  assert.equal(d.th.awk_ep1.id, 'tB');
  assert.equal(d.th.awk_ep2.id, 't2');
  // urutan pesan terbalik pun tetap yang terbaru
  assert.equal(dataOf(buildIndex([...ch].reverse())).th.awk_ep1.id, 'tB');
});

test('latestFile: thumbnail yang sudah ada di folder data', () => {
  const raw = [
    { msgId: 7, text: cap({ id: 'a', k: 'f', n: 'thumb-awk_x.jpg', p: 'dat', e: 3 }), size: 9 },
    { msgId: 8, text: cap({ id: 'b', k: 'f', n: 'thumb-awk_x.jpg', p: 'lain', e: 9 }), size: 9 },
    { msgId: 9, text: cap({ id: 'c', k: 'f', n: 'thumb-awk_xy.jpg', p: 'dat', e: 9 }), size: 9 },
  ];
  assert.deepEqual(latestFile(raw, 'dat', 'thumb-awk_x.jpg'), { id: 'a', g: [7], s: 9, cr: 0, e: 3 });
  assert.equal(latestFile(raw, 'dat', 'thumb-awk_z.jpg'), null);
  // latestState tetap sama
  assert.equal(latestState([{ msgId: 1, text: cap({ id: 's', k: 'f', n: STATE_NAME, p: 'dat', e: 1 }), size: 2 }], 'dat').id, 's');
});

test('worker: thumbPut mencari thumbnail yang sudah ada sebelum mengunggah', () => {
  const w = read('tgsrc/worker.js');
  const i = w.indexOf('async function thumbPut(');
  const fn = w.slice(i, w.indexOf('\n}\n', i));
  assert.match(fn, /getMessages\(peer, \{ search: name/);
  assert.match(fn, /latestFile\(/);
  assert.ok(fn.indexOf('latestFile(') < fn.indexOf('upload(name'));
  assert.match(read('tg-worker.js'), /thumb-/);
  assert.match(read('index.html'), /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

// Iyos masih melihat folder "AniDrive Data" di Drive Saya (root). Sebelum daftar terbaca, worker dulu memakai
// id folder yang diingat halaman (bisa folder kembar lama di root) dan membuat folder baru di root kalau folder
// sumber belum diketahui. Kini folder di dalam folder sumber diutamakan dan folder baru tak pernah dibuat di root.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickDataFolder } from '../tgsrc/awkindex.mjs';
import { read } from './_util.mjs';

const d = (id, p, cr = 1, x = {}) => ({ id, k: 'd', n: 'AniDrive Data', p, cr, ...x });

test('folder data di dalam folder sumber diutamakan, walau halaman mengingat folder kembar di root', () => {
  const r = pickDataFolder([d('kembar', 'root', 1), d('utama', 'src', 5)], 'src', 'kembar');
  assert.deepEqual(r, { id: 'utama' });
});

test('tanpa folder di folder sumber: pakai yang diingat halaman, lalu yang paling lama', () => {
  assert.deepEqual(pickDataFolder([d('a', 'root', 1), d('b', 'root', 9)], 'src', 'b'), { id: 'b' });
  assert.deepEqual(pickDataFolder([d('a', 'root', 1), d('b', 'root', 9)], 'src', ''), { id: 'a' });
});

test('folder terhapus, versi lama, atau nama lain diabaikan', () => {
  const r = pickDataFolder([d('t', 'src', 1, { t: true }), d('v', 'src', 1, { vh: 1 }), { id: 'x', k: 'd', n: 'Lain', p: 'src' }, null], 'src', '');
  assert.deepEqual(r, { create: 'src' });
});

test('folder sumber belum diketahui dan tidak ada folder data: jangan buat di root', () => {
  assert.equal(pickDataFolder([], '', ''), null);
  assert.deepEqual(pickDataFolder([], '', 'f1'), { id: 'f1' });
});

test('worker tidak lagi membuat folder data dengan induk root', () => {
  const w = read('tgsrc/worker.js');
  assert.doesNotMatch(w, /p: rootF \|\| 'root'/);
  assert.match(w, /pickDataFolder\(metas, rootF, f\)/);
  assert.match(read('tg-worker.js'), /Folder sumber AniDrive belum terbaca/);
  assert.match(read('index.html'), /tg-worker\.js\?v=\d+/);
});

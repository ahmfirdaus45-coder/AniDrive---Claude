// Kartu yang disembunyikan dari "Lanjutkan Menonton" (tekan lama) harus ikut tersinkron ke HP/PC lain.
// Dulu tanda 'h' ditambahkan tanpa mengubah waktu entri, jadi penggabungan sync (yang membandingkan 'at') tidak pernah
// membawanya ke perangkat lain, dan salinan dari perangkat lain bisa menimpanya hingga kartunya muncul lagi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { progMerge } = load(['pStamp', 'progMerge']);

test('sembunyikan kartu di satu perangkat terbawa ke perangkat lain', () => {
  const t0 = 1000;
  const lain = { a: { t: 300, d: 1400, at: t0, done: false } };
  const remote = { a: { t: 300, d: 1400, at: t0, done: false, h: 1, ha: t0 + 50 } };
  const r = progMerge(lain, remote);
  assert.equal(r.ch, true);
  assert.equal(lain.a.h, 1, 'kartu ikut tersembunyi');
  assert.equal(lain.a.at, t0, 'urutan tonton tidak berubah');
});

test('perangkat lain yang belum tahu tidak menimpa tanda sembunyi, malah minta kirim ulang', () => {
  const t0 = 1000;
  const sini = { a: { t: 300, d: 1400, at: t0, done: false, h: 1, ha: t0 + 50 } };
  const remote = { a: { t: 300, d: 1400, at: t0, done: false } };
  const r = progMerge(sini, remote);
  assert.equal(r.ch, false);
  assert.equal(r.need, true, 'salinan di Drive diperbarui');
  assert.equal(sini.a.h, 1);
});

test('urungkan (munculkan lagi) juga menang atas tanda sembunyi lama', () => {
  const sini = { a: { t: 300, d: 1400, at: 1000, done: false, ha: 2000 } };
  const remote = { a: { t: 300, d: 1400, at: 1000, done: false, h: 1, ha: 1500 } };
  progMerge(sini, remote);
  assert.equal(sini.a.h, undefined);
});

test('menonton lagi sesudah disembunyikan tetap menang (entri baru tanpa tanda)', () => {
  const sini = { a: { t: 600, d: 1400, at: 3000, done: false } };
  const remote = { a: { t: 300, d: 1400, at: 1000, done: false, h: 1, ha: 2000 } };
  const r = progMerge(sini, remote);
  assert.equal(sini.a.h, undefined);
  assert.equal(r.need, true);
});

test('entri kosong di file sync tidak menggagalkan penggabungan', () => {
  const sini = { a: { t: 1, d: 2, at: 5 } };
  assert.doesNotThrow(() => progMerge(sini, { b: null, a: { t: 1, d: 2, at: 4 } }));
  assert.deepEqual(Object.keys(sini), ['a']);
});

test('tekan lama dan urungkan mencatat waktu ha, dan syncLoad memakai progMerge', () => {
  const h = html();
  assert.match(h, /now=Date\.now\(\);ids\.forEach\(x=>\{prog\[x\]\.h=1;prog\[x\]\.ha=now\}\)/);
  assert.match(h, /const t=Date\.now\(\);ids\.forEach\(x=>\{const q=prog\[x\];if\(q\)\{delete q\.h;q\.ha=t\}\}\)/);
  assert.match(h, /progMerge\(prog,d\.prog\|\|\{\}\)/);
});

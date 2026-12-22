// "Lanjutkan Menonton" ala Netflix: sesudah satu episode selesai, kartunya menampilkan episode berikutnya.
// Dulu kartu judul itu langsung hilang dari beranda begitu episodenya selesai (episode selesai dibuang).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './_util.mjs';

const { contPick, contSame, contSrc } = load(['contPick', 'contSame', 'contSrc']);
const A = { id: 'A', eps: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] };
const B = { id: 'B', eps: [{ id: 'b1' }, { id: 'b2' }] };
const R = { id: 'R', aud: 1, eps: [{ id: 'r1', aud: 1 }, { id: 'r2', aud: 1 }] }; // ASMR / audio
const M = { id: 'M', eps: [{ id: 'm1' }, { id: 'm2', aud: 1 }] }; // video lalu trek audio
const all = [A, B, R, M];
const byId = id => { for (const s of all) { const e = s.eps.find(x => x.id === id); if (e) return [s, e]; } return []; };
const pick = P => contPick(P, byId).map(([s, e]) => e.id);

test('episode selesai -> kartu episode berikutnya, urutan tetap dari yang terakhir ditonton', () => {
  assert.deepEqual(pick({ a1: { t: 1400, at: 9, done: true }, b1: { t: 50, at: 3 } }), ['a2', 'b1']);
});

test('ep 1 ditonton ulang sesudah ep 2 selesai: lanjutan ep 1 (ep 2) sudah selesai, jadi kartunya ep 3', () => {
  assert.deepEqual(pick({ a1: { t: 1, at: 9, done: true }, a2: { t: 1, at: 5, done: true } }), ['a3']);
});

test('episode berikutnya yang sudah punya progres tetap tampil dengan progresnya', () => {
  assert.deepEqual(pick({ a1: { t: 1400, at: 9, done: true }, a2: { t: 300, at: 2 } }), ['a2']);
});

test('tidak ada lanjutan: episode terakhir, berikutnya sudah selesai/disembunyikan, judul audio, atau trek audio', () => {
  assert.deepEqual(pick({ a3: { t: 1, at: 9, done: true } }), []);
  assert.deepEqual(pick({ b1: { t: 1, at: 9, done: true }, b2: { t: 0, at: 1, h: 1, ha: 2 } }), []);
  assert.deepEqual(pick({ r1: { t: 1, at: 9, done: true } }), []);
  assert.deepEqual(pick({ m1: { t: 1, at: 9, done: true } }), []);
});

test('episode terakhir selesai tapi episode lain judul itu masih setengah jalan: yang setengah jalan dipakai', () => {
  assert.deepEqual(pick({ a3: { t: 1, at: 9, done: true }, a1: { t: 300, at: 2 } }), ['a1']);
});

test('tandai seluruh judul sudah ditonton: tidak muncul di Lanjutkan Menonton', () => {
  assert.deepEqual(pick({ a1: { t: 1, at: 7, done: true }, a2: { t: 1, at: 8, done: true }, a3: { t: 1, at: 9, done: true } }), []);
});

test('sembunyikan kartu episode berikutnya: episode selesai sebelumnya yang disembunyikan', () => {
  const P = { a1: { t: 1400, at: 9, done: true } };
  assert.equal(contSrc(P, A, 'a2'), 'a1');
  assert.deepEqual(contSame(P, A, contSrc(P, A, 'a2')), ['a1']);
  P.a1.h = 1;
  assert.deepEqual(pick(P), []);
  // kartu biasa / tanpa judul: id sendiri
  assert.equal(contSrc({ a2: { t: 50 } }, A, 'a2'), 'a2');
  assert.equal(contSrc({}, A, 'a1'), 'a1');
  assert.equal(contSrc({}, undefined, 'x'), 'x');
});

test('maksimal 12 kartu', () => {
  const S = Array.from({ length: 15 }, (_, i) => ({ id: 'S' + i, eps: [{ id: 's' + i + 'a' }, { id: 's' + i + 'b' }] }));
  const by = id => { for (const s of S) { const e = s.eps.find(x => x.id === id); if (e) return [s, e]; } return []; };
  const P = Object.fromEntries(S.map((s, i) => [s.eps[0].id, { t: 1, at: i, done: true }]));
  const r = contPick(P, by);
  assert.equal(r.length, 12);
  assert.equal(r[0][1].id, 's14b');
});

// "Lanjutkan Menonton" menampilkan satu kartu per judul, dan menyembunyikan kartu ikut menyembunyikan episode lain judul itu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { contPick, contSame } = load(['contPick', 'contSame']);
const A = { id: 'A', eps: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] }, B = { id: 'B', eps: [{ id: 'b1' }] };
const byId = id => { for (const s of [A, B]) { const e = s.eps.find(x => x.id === id); if (e) return [s, e]; } return []; };

test('dua episode setengah jalan dari judul yang sama jadi satu kartu (yang terakhir ditonton)', () => {
  const P = { a1: { t: 100, at: 1 }, a3: { t: 200, at: 5 }, b1: { t: 50, at: 3 } };
  assert.deepEqual(contPick(P, byId).map(([s, e]) => e.id), ['a3', 'b1']);
});

test('episode tersembunyi atau baru 15 detik tidak dihitung; episode terakhir yang selesai tidak punya lanjutan', () => {
  const P = { a3: { t: 1400, at: 9, done: true }, a2: { t: 10, at: 8 }, a1: { t: 200, at: 1, h: 1 }, b1: { t: 50, at: 3 } };
  assert.deepEqual(contPick(P, byId).map(([s, e]) => e.id), ['b1']);
});

test('sembunyikan kartu: semua episode setengah jalan judul itu ikut', () => {
  const P = { a1: { t: 100, at: 1 }, a2: { t: 300, at: 2, done: true }, a3: { t: 200, at: 5 } };
  assert.deepEqual(contSame(P, A, 'a3').sort(), ['a1', 'a3']);
  assert.deepEqual(contSame(P, undefined, 'x'), ['x']);
});

test('beranda dan tekan lama memakai aturan ini', () => {
  const h = html();
  assert.match(h, /const cont=aman\(\(\)=>contPick\(prog,epById\),\[\]\)/);
  assert.match(h, /contSame\(prog,s0,id\)/);
  assert.match(h, /id=contSrc\(prog,s0,id0\)/);
});

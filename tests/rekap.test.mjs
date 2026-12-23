// Rekap tontonan: total jam, bulan ini, per bulan, hari favorit, genre favorit, judul paling sering, episode/judul tamat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { rekapData } = load(['rekapData']);
const S = [
  { id: 'a', title: 'A', eps: [{ id: 'a1' }, { id: 'a2' }] },
  { id: 'b', title: 'B', eps: [{ id: 'b1' }, { id: 'b2' }] },
  { id: 'c', title: 'C', eps: [{ id: 'c1' }] },
];
const G = { a: ['Action', 'Fantasy'], b: ['Romance'], c: ['Action'] };

test('angka rekap dari statistik & riwayat', () => {
  const now = new Date(2026, 11, 23, 12).getTime();
  const st = { s: { a: 7200, b: 1800, c: 30, x: 999 }, d: { '2026-12-20': 3600, '2026-12-21': 1800, '2026-11-02': 600, '2026-10-01': 60 } };
  const pg = { a1: { done: true }, a2: { done: true }, b1: { done: true }, b2: { t: 10 } };
  const r = rekapData(st, pg, S, s => G[s.id], now);
  assert.equal(r.sec, 7200 + 1800 + 30 + 999);
  assert.equal(r.month, 5400);
  assert.deepEqual(r.months.map(x => x[0]), ['2026-10', '2026-11', '2026-12']);
  assert.equal(r.eps, 3);
  assert.equal(r.fin, 1, 'hanya judul banyak episode yang semua selesai');
  assert.deepEqual(r.top.map(x => x[0].id), ['a', 'b'], 'judul < 1 menit & yang sudah tak ada tidak masuk');
  assert.deepEqual(r.genres.map(x => x[0]), ['Action', 'Fantasy', 'Romance']);
  assert.equal(r.wd.indexOf(Math.max(...r.wd)), new Date(2026, 11, 20).getDay());
});

test('tanpa data: nol semua, tidak error', () => {
  const r = rekapData({ s: {}, d: {} }, {}, S, () => null);
  assert.equal(r.sec, 0); assert.equal(r.eps, 0); assert.equal(r.top.length, 0); assert.equal(r.genres.length, 0);
});

test('tombol rekap di Statistik & terpasang di akun', () => {
  const h = html();
  assert.match(h, /id="torekap"[^>]*>Lihat rekap tontonan</);
  assert.match(h, /\$\('torekap'\)&&\(\$\('torekap'\)\.onclick=openRekap\)/);
});

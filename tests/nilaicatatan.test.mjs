// Nilai bintang & catatan pribadi per judul: ikut sinkron (per judul, yang lebih baru menang) dan ke AniList kalau tersambung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { load, html, extractConst } from './_util.mjs';

const { noteMerge } = load(['noteMerge']);

test('noteMerge: per judul, yang lebih baru menang; data lama tanpa notes tidak menghapus', () => {
  const L = { a: { s: 3, at: 10 }, b: { s: 5, n: 'x', at: 30 } };
  const r = noteMerge(L, { a: { s: 4, at: 20 }, b: { s: 1, at: 5 }, c: { s: 2, at: 1 } });
  assert.equal(L.a.s, 4); assert.equal(L.b.s, 5); assert.equal(L.c.s, 2);
  assert.equal(r.ch, true); assert.equal(r.need, true);
  const L2 = { a: { s: 3, at: 10 } };
  const r2 = noteMerge(L2, {});
  assert.equal(L2.a.s, 3); assert.equal(r2.need, true); assert.equal(r2.ch, false);
});

test('alnFlush: nilai bintang -> scoreRaw, catatan -> notes, judul baru di AniList jadi PLANNING/CURRENT', async () => {
  const src = html();
  const code = 'async ' + extractConst(src, 'alnFlush');
  const calls = [];
  const ctx = {
    ALN: { 7: 'awk_a', 8: 'awk_b' }, NOTES: { awk_a: { s: 4, n: 'mantap', at: 1 }, awk_b: { s: 0, n: '', at: 1 } }, alnBusy: false,
    SA: [{ id: 'awk_a', eps: [{ id: 'e1' }] }, { id: 'awk_b', eps: [{ id: 'e2' }] }], prog: { e1: { t: 5 } },
    alOk: () => true, navigator: { onLine: true }, sv() {},
    alGql: async (q, v) => { calls.push([q.startsWith('mutation') ? 'save' : 'get', v]); return q.startsWith('query') ? { Media: { id: v.m * 10, mediaListEntry: v.m === 8 ? { id: 1, status: 'COMPLETED' } : null } } : {}; },
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  await ctx.alnFlush();
  const saves = calls.filter(c => c[0] === 'save').map(c => JSON.stringify(c[1]));
  assert.deepEqual(saves, [JSON.stringify({ id: 70, sc: 80, n: 'mantap', st: 'CURRENT' }), JSON.stringify({ id: 80, sc: 0, n: '' })]);
  assert.equal(Object.keys(ctx.ALN).length, 0);
});

test('terpasang di halaman judul & state sinkron', () => {
  const h = html();
  assert.ok(h.includes('<div class="rpr">${rateBtns(s.id,1)}</div>${noteHtml(s)}</div>'));
  assert.match(h, /clips:myc,clipsAt:mycAt,notes:NOTES,t:Date\.now\(\)/);
  assert.match(h, /const r=noteMerge\(NOTES,d\.notes\|\|\{\}\)/);
});

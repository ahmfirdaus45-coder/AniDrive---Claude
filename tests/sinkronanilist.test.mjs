// Sinkron progres ke AniList: episode selesai dicatat, progres tidak pernah mundur, antrean saat gagal, login terpisah.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { load, html, extractConst } from './_util.mjs';

const { alPlan } = load(['alPlan']);

test('alPlan: tidak memundurkan progres, COMPLETED di episode terakhir', () => {
  assert.equal(alPlan(3, { progress: 5, status: 'CURRENT' }, 12), null);
  assert.equal(alPlan(5, { progress: 5, status: 'CURRENT' }, 12), null);
  assert.equal(JSON.stringify(alPlan(6, { progress: 5, status: 'CURRENT' }, 12)), JSON.stringify({ progress: 6, status: 'CURRENT' }));
  assert.equal(alPlan(12, null, 12).status, 'COMPLETED');
  assert.equal(alPlan(2, { progress: 1, status: 'REPEATING' }, 12).status, 'REPEATING');
  assert.equal(alPlan(1, null, 0).status, 'CURRENT', 'jumlah episode belum diketahui');
});

test('alFlush: kirim yang perlu, hapus dari antrean; gagal jaringan tetap di antrean', async () => {
  const src = html();
  const code = ['alPlan', 'alFlush'].map(n => { const x = extractConst(src, n).replace(/^const /, 'var '); return x.startsWith('function alFlush') ? 'async ' + x : x; }).join('\n');
  const calls = [];
  let fail = false;
  const ctx = {
    ALQ: { 100: 4, 200: 1 }, alBusy: false, alSyncOn: true, navigator: { onLine: true }, alOk: () => true, sv() {},
    alGql: async (q, v) => {
      if (fail) throw new Error('net');
      calls.push([q.startsWith('mutation') ? 'save' : 'get', v]);
      if (q.startsWith('query')) return { Media: v.m === 100 ? { id: 9, episodes: 12, mediaListEntry: { progress: 2, status: 'CURRENT' } } : { id: 8, episodes: 1, mediaListEntry: { progress: 1, status: 'COMPLETED' } } };
      return {};
    },
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  await ctx.alFlush();
  assert.deepEqual(calls.filter(c => c[0] === 'save').map(c => JSON.stringify(c[1])), [JSON.stringify({ id: 9, p: 4, s: 'CURRENT' })]);
  assert.equal(Object.keys(ctx.ALQ).length, 0);
  ctx.ALQ = { 300: 2 }; fail = true;
  await ctx.alFlush();
  assert.equal(ctx.ALQ[300], 2, 'tetap di antrean');
});

test('terpasang: tanda selesai di saveProg, bagian Pengaturan, login AniList terpisah', () => {
  const h = html();
  assert.match(h, /const was=!!prog\[curE\.id\]\?\.done;prog\[curE\.id\]=\{[^}]*\};if\(!was&&prog\[curE\.id\]\.done\)alMark\(curS,curE\);/);
  assert.match(h, /\$\{grp\('al','AniList',alSyncHtml\(\)\)\}/);
  assert.match(h, /https:\/\/anilist\.co\/api\/v2\/oauth\/authorize\?client_id='\+v\+'&response_type=token'/);
  assert.match(h, /href="https:\/\/anilist\.co\/settings\/developer"/);
  assert.match(h, /const AL_CID='61221'/);
  assert.match(h, /id="alcon"[^>]*>Hubungkan AniList</);
});

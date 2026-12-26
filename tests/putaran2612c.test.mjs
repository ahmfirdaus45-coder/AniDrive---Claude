// Putaran cek 26 Des 15.21 WIB: antrean sinkron AniList tidak macet karena satu judul, "Perbaiki" tidak mematikan mode aman.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { load, html, extractConst, inlineScripts } from './_util.mjs';

const H = html();
const { alPlan } = load(['alPlan']);
const mk = names => names.map(n => { const x = extractConst(H, n).replace(/^const /, 'var '); return /^function al(n?)Flush/.test(x) ? 'async ' + x : x; }).join('\n');
const err = (st, gone) => Object.assign(new Error('AniList ' + st), { st, ...(gone ? { gone: 1 } : {}) });

test('alFlush: judul yang tidak ada di AniList (404) dibuang, antrean lain tetap terkirim', async () => {
  const saves = [];
  const ctx = {
    ALQ: { 111: 3, 222: 5, 333: 2 }, alBusy: false, alSyncOn: true, navigator: { onLine: true }, alOk: () => true, sv() {},
    alGql: async (q, v) => {
      if (q.startsWith('mutation')) { saves.push(v.id); return {}; }
      if (v.m === 111) throw err(404);
      return { Media: { id: v.m * 10, episodes: 12, mediaListEntry: null } };
    },
  };
  vm.createContext(ctx); vm.runInContext(mk(['alDrop', 'alPlan', 'alFlush']), ctx);
  await ctx.alFlush();
  assert.deepEqual(saves, [2220, 3330], 'dulu berhenti di 111 dan tak pernah mengirim yang lain');
  assert.equal(Object.keys(ctx.ALQ).length, 0);
});

test('alFlush: jaringan, 429, 5xx, dan login berakhir tetap menyimpan antrean', async () => {
  for (const e of [new Error('net'), err(429), err(503), err(401, true)]) {
    const ctx = {
      ALQ: { 111: 3, 222: 5 }, alBusy: false, alSyncOn: true, navigator: { onLine: true }, alOk: () => true, sv() {},
      alGql: async () => { throw e; },
    };
    vm.createContext(ctx); vm.runInContext(mk(['alDrop', 'alPlan', 'alFlush']), ctx);
    await ctx.alFlush();
    assert.deepEqual({ ...ctx.ALQ }, { 111: 3, 222: 5 }, e.message);
  }
});

test('alnFlush: nilai judul yang tidak ada di AniList dibuang, catatan judul lain tetap terkirim', async () => {
  const saves = [];
  const ctx = {
    ALN: { 7: 'awk_a', 8: 'awk_b' }, NOTES: { awk_a: { s: 4, at: 1 }, awk_b: { s: 2, at: 1 } }, alnBusy: false,
    SA: [{ id: 'awk_a', eps: [] }, { id: 'awk_b', eps: [] }], prog: {}, alOk: () => true, navigator: { onLine: true }, sv() {},
    alGql: async (q, v) => {
      if (q.startsWith('mutation')) { saves.push(v.id); return {}; }
      if (v.m === 7) throw err(404);
      return { Media: { id: 80, mediaListEntry: { id: 1, status: 'CURRENT' } } };
    },
  };
  vm.createContext(ctx); vm.runInContext(mk(['alDrop', 'alnFlush']), ctx);
  await ctx.alnFlush();
  assert.deepEqual(saves, [80]);
  assert.equal(Object.keys(ctx.ALN).length, 0);
});

test('alGql memberi kode status; judul hasil MyAnimeList saja tidak masuk antrean AniList', () => {
  const g = extractConst(H, 'alGql');
  assert.match(g, /throw Object\.assign\(new Error\('AniList '\+r\.status\),\{st:r\.status\}\)/);
  const ctx = { alOf: s => s.m };
  vm.createContext(ctx); vm.runInContext(extractConst(H, 'alAni').replace(/^const /, 'var '), ctx);
  assert.equal(ctx.alAni({ m: { id: 21, mal: 20 } }), true);
  assert.equal(ctx.alAni({ m: { id: 'mal20', mal: 20 } }), false, 'meta dari Jikan');
  assert.equal(ctx.alAni({ m: null }), false);
  assert.match(extractConst(H, 'alMark'), /const mal=alAni\(s\)&&alOf\(s\)\?\.mal/);
  assert.match(extractConst(H, 'noteSet'), /mal=s&&alAni\(s\)&&alOf\(s\)\?\.mal/);
});

test('alPlan: progres tidak melewati jumlah episode AniList', () => {
  assert.deepEqual({ ...alPlan(13, null, 12) }, { progress: 12, status: 'COMPLETED' });
  assert.equal(alPlan(14, { progress: 12, status: 'COMPLETED' }, 12), null, 'sudah tamat, tidak dikirim ulang');
  assert.deepEqual({ ...alPlan(30, { progress: 2, status: 'CURRENT' }, 0) }, { progress: 30, status: 'CURRENT' }, 'jumlah episode belum diketahui');
});

test('"Perbaiki" di layar gagal buka tidak menghapus mode aman, tema, pengingat, antrean AniList', () => {
  const s = inlineScripts(H).find(x => x.includes('var bersih='));
  assert.ok(s, 'skrip pengaman ada');
  const store = {};
  const keys = ['lk2_safe', 'lk2_theme', 'lk2_rem', 'lk2_alq', 'lk2_aln', 'lk2_prog', 'lk2_list', 'lk2_tgs', 'lk2_cache', 'lk2_al', 'lk2_nv', 'lk2_subst'];
  keys.forEach(k => { store[k] = '1'; });
  const btns = [];
  const el = () => ({ style: {}, setAttribute() {}, appendChild(b) { btns.push(b); }, remove() {} });
  const ctx = {
    window: {}, navigator: { onLine: false }, location: { reload() {} },
    sessionStorage: { getItem: () => '1', setItem() {}, removeItem() {} },
    localStorage: { removeItem: k => { delete store[k]; } },
    Object: { keys: o => (o === ctx.localStorage ? Object.keys(store) : Object.keys(o)) },
    document: { getElementById: () => null, createElement: el, body: { appendChild() {} } },
  };
  vm.createContext(ctx); vm.runInContext(s, ctx);
  btns.find(b => b.textContent === 'Perbaiki').onclick();
  for (const k of ['lk2_safe', 'lk2_theme', 'lk2_rem', 'lk2_alq', 'lk2_aln', 'lk2_prog', 'lk2_list', 'lk2_tgs']) assert.ok(k in store, k + ' tetap');
  for (const k of ['lk2_cache', 'lk2_al', 'lk2_nv', 'lk2_subst']) assert.ok(!(k in store), k + ' dibersihkan');
});

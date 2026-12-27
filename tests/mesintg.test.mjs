// 3.0: isi file Awanku Drive diambil mesin Telegram asli (TDLib) di aplikasi, dengan GramJS sebagai cadangan.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {html, read} from './_util.mjs';
const h = html();
const glue = h.slice(h.indexOf('// ---- 3.0: mesin Telegram asli'), h.indexOf('// ---- 3.0: ExoPlayer sebagai pemutar utama'));
const flush = () => new Promise(r => setTimeout(r, 5));

function env(over = {}) {
  const posts = [], calls = [], store = {lk2_tgc: '123:456'};
  let listener = null;
  const e = {
    natOn: () => true, NATV: {code: 17}, isAwk: () => true, AWM: {awk_a: {g: [5, 6], m: 'video/x-matroska'}, awk_b: {g: [7]}},
    window: {AniNative: {addEventListener: (k, f) => { listener = f; }}},
    natPost: o => posts.push(o), ld: (k, d) => (k in store ? store[k] : d), sv: (k, v) => { store[k] = v; },
    tgCfg: async () => ({apiId: '11', apiHash: 'hh'}),
    tgStart: async () => 'ok', tgCall: async (fn, ...a) => { calls.push([fn, ...a]); return {ok: true}; },
    $: () => null, console: {warn() {}},
    setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref?.(); return t; }, clearTimeout,
    ...over,
  };
  const api = new Function(...Object.keys(e), glue + ';return {natTgUse,natTgBadSet,natTgBoot,natTgMapSoon,natTgRead,natTgQr,setReady:v=>{natTg=v}}')(...Object.values(e));
  return {api, posts, calls, store, msg: d => listener({data: d})};
}

test('belum siap -> jalur lama; siap -> mesin aplikasi; gagal -> jalur lama 2 menit', () => {
  const t = env();
  assert.equal(t.api.natTgUse('awk_a'), false);
  t.api.setReady(true);
  assert.equal(t.api.natTgUse('awk_a'), true);
  t.api.natTgBadSet('awk_a');
  assert.equal(t.api.natTgUse('awk_a'), false);
  assert.equal(t.api.natTgUse('awk_b'), true);
});

test('aplikasi lama (2.9) tidak memakai mesin baru', () => {
  const t = env({NATV: {code: 16}});
  t.api.setReady(true);
  assert.equal(t.api.natTgUse('awk_a'), false);
});

test('pengaturan & daftar file dikirim ke aplikasi', async () => {
  const t = env();
  t.api.natTgBoot();
  await flush();
  assert.deepEqual(t.posts[0], {t: 'tg', k: 'cfg', apiId: 11, apiHash: 'hh', ch: '123:456', on: true});
});

test('jawaban biner: isi dan galat', async () => {
  const t = env();
  const p1 = t.api.natTgRead({g: [5], start: 0, end: 3});
  const q = t.posts.at(-1);
  assert.equal(q.t, 'tgr');
  const b = new ArrayBuffer(20), v = new DataView(b);
  v.setInt32(0, q.id, true); v.setInt32(4, 1, true); v.setFloat64(8, 999, true); new Uint8Array(b, 16).set([1, 2, 3, 4]);
  t.msg(b);
  const r = await p1;
  assert.equal(r.size, 999);
  assert.deepEqual([...new Uint8Array(r.buf)], [1, 2, 3, 4]);
  const p2 = t.api.natTgRead({g: [5], start: 0, end: 3});
  const q2 = t.posts.at(-1), e = new TextEncoder().encode('hilang'), b2 = new ArrayBuffer(16 + e.length), v2 = new DataView(b2);
  v2.setInt32(0, q2.id, true); v2.setInt32(4, 2, true); v2.setFloat64(8, 404, true); new Uint8Array(b2, 16).set(e);
  t.msg(b2);
  await assert.rejects(p2, x => x.status === 404 && x.message === 'hilang');
});

test('tautan login mesin aplikasi disetujui sesi AniDrive sekali saja', async () => {
  const t = env();
  t.api.natTgQr('tg://login?token=AbC-_123xyz');
  t.api.natTgQr('tg://login?token=AbC-_123xyz');
  await flush();
  assert.deepEqual(t.calls, [['acceptLogin', 'AbC-_123xyz']]);
});

test('persetujuan gagal 3x: berhenti mencoba', async () => {
  let n = 0;
  const t = env({tgCall: async () => { n++; throw new Error('ditolak'); }});
  for (let i = 0; i < 5; i++) { t.api.natTgQr('tg://login?token=tok' + i + 'aaaa'); await flush(); }
  assert.equal(n, 3);
});

test('service worker: mesin aplikasi dulu, GramJS cadangan', () => {
  const i = h.indexOf("if(d?.type!=='awk-read')return;");
  const part = h.slice(i, i + 2200);
  assert.match(part, /natTgUse\(d\.id\)/);
  // 3.6 (27 Des): gambar/thumbnail yang lambat tidak menjeda mesin 10 menit, hanya bacaan video
  assert.match(part, /natTgBadSet\(d\.id\);if\(!\(d\.th\|\|\/\^image\\\/\/\.test\(x\.m\|\|''\)\)\)natTgFail\(\);awkRead\(d,p,x\)/);
  assert.match(h, /function awkRead\(d,p,x\)\{/);
});

test('worker: setujui login lewat token, sesi sendiri tidak berubah', () => {
  const w = read('tgsrc/worker.js');
  assert.match(w, /async function acceptLogin\(token\)/);
  assert.match(w, /Api\.auth\.AcceptLoginToken/);
  assert.match(w, /logout, acceptLogin,/);
  assert.match(read('tg-worker.js'), /AcceptLoginToken/);
});

test('aplikasi: mesin TDLib, pompa asli, jawaban biner, buffer besar', () => {
  const g = read('android/app/build.gradle');
  assert.match(g, /dev\.g000sha256:tdl-coroutines/);
  assert.match(g, /versionCode (1[7-9]|[2-9]\d)/);
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /requestQrCodeAuthentication/);
  assert.match(tg, /Pump\.viaPage/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Pump.java'), /Tg\.gOf\(src\)/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Web.java'), /r\.postMessage\(b\.array\(\)\)/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/PlayerActivity.java'), /setBufferDurationsMs\(45_000, 300_000/);
});

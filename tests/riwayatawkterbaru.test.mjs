// Sumber Awanku Drive: riwayat dari HP/PC lain harus terbaca saat app masih terbuka. Dulu syncLoad membaca file riwayat
// yang dicatat perangkat ini dengan dokumen Telegram yang tersimpan di worker sejak daftar terakhir dibaca, jadi
// simpanan perangkat lain (pesan yang sama diedit, dokumen baru) tidak pernah terlihat sampai app ditutup, dan file
// riwayat kembar (dua perangkat membuatnya bersamaan) tidak pernah ketemu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestState, STATE_NAME } from '../tgsrc/awkindex.mjs';
import { html, read, extractConst } from './_util.mjs';

const cap = (meta) => `${meta.n}\n\n#awkdrive ${JSON.stringify(meta)}`;
const st = (msgId, meta, size = 100) => ({ msgId, text: cap({ k: 'f', n: STATE_NAME, p: 'dataF', i: 0, c: 1, ...meta }), size, mime: 'application/json' });

test('latestState: file riwayat yang terakhir diubah di folder data', () => {
  const raw = [
    st(10, { id: 'a', cr: 1, e: 50 }),
    st(20, { id: 'b', cr: 2, e: 90 }, 222), // dibuat perangkat lain, lebih baru
    st(30, { id: 'c', cr: 3, e: 99, p: 'folder-lain' }), // salinan di folder lain
    st(40, { id: 'd', cr: 3, e: 120, t: true }), // di sampah
    st(50, { id: 'e', cr: 3, e: 130, vh: 1 }), // versi lama
    { msgId: 60, text: cap({ id: 'f', k: 'f', n: STATE_NAME, p: 'dataF', e: 140 }) }, // pesan tanpa dokumen
    st(70, { id: 'g', cr: 3, e: 150, n: 'anidrive-state.json.bak' }),
    { msgId: 80, text: 'anidrive-state.json disebut di catatan biasa' },
  ];
  assert.deepEqual(latestState(raw, 'dataF'), { id: 'b', g: [20], s: 222, cr: 2, e: 90 });
});

test('latestState: waktu ubah sama -> pesan yang lebih baru; tanpa folder data atau tanpa hasil -> null', () => {
  assert.deepEqual(latestState([st(5, { id: 'a', e: 7 }), st(9, { id: 'a', e: 7 })], 'dataF').g, [9]);
  assert.equal(latestState([st(5, { id: 'a', e: 7 })], ''), null);
  assert.equal(latestState([], 'dataF'), null);
  assert.equal(latestState(null, 'dataF'), null);
});

const src = html();
function syncEnv(over = {}) {
  const store = { lk2_awdata: { f: 'dataF', st: { id: 'a', g: [10], s: 100, e: 50 } }, ...(over.store || {}) };
  const calls = [];
  const env = {
    syncAt: 0, syncOk: false,
    isAwk: () => true, tgOn: () => true, tgStart: async () => 'ok', thumbsLoad: () => {},
    ld: (k, d) => (k in store ? JSON.parse(JSON.stringify(store[k])) : d), sv: (k, v) => { store[k] = v; },
    tgCall: async (fn, a) => { calls.push([fn, a]); return over.ret !== undefined ? over.ret : { st: { id: 'b', g: [20], s: 222, e: 90 }, text: JSON.stringify({ prog: { x: { t: 1 } } }) }; },
    syncPush: async () => { calls.push(['push']); },
    syncApply: (d) => { calls.push(['apply', d]); },
    gdStateGet: async () => null, updSync: () => {}, $: () => ({ hidden: false }),
  };
  const body = 'async ' + extractConst(src, 'syncLoad').replace(/^const syncLoad=/, '');
  const run = new Function(...Object.keys(env), body + '\nreturn syncLoad;')(...Object.values(env));
  return { run, store, calls };
}

test('syncLoad: membaca riwayat terbaru (bukan file catatan lama) dan mencatat file itu', async () => {
  const { run, store, calls } = syncEnv();
  await run();
  assert.deepEqual(calls[0], ['stateLatest', { st: { id: 'a', g: [10], s: 100, e: 50 }, f: 'dataF' }]);
  assert.deepEqual(calls[1], ['apply', { prog: { x: { t: 1 } } }]);
  assert.deepEqual(store.lk2_awdata, { f: 'dataF', st: { id: 'b', g: [20], s: 222, e: 90 } });
});

test('syncLoad: belum ada riwayat di Awanku Drive -> riwayat perangkat ini disimpan', async () => {
  const a = syncEnv({ ret: null });
  await a.run();
  assert.deepEqual(a.calls.map((c) => c[0]), ['stateLatest', 'push']);
  const b = syncEnv({ store: { lk2_awdata: {} } }); // folder data belum ada
  await b.run();
  assert.deepEqual(b.calls.map((c) => c[0]), ['push']);
});

test('worker: stateLatest terdaftar, potongan file berkunci id dokumen, versi worker dinaikkan', () => {
  const w = read('tgsrc/worker.js');
  assert.match(w, /const FN = \{[^}]*\bstateLatest\b/);
  assert.match(w, /getMessages\(peer, \{ search: STATE_NAME/);
  assert.match(w, /const key = `\$\{msgId\}:\$\{docs\.get\(msgId\)\?\.doc\?\.id\}:\$\{offset\}`/);
  assert.match(read('tg-worker.js'), /stateLatest/);
  assert.match(src, /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

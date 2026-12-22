// "Menyiapkan pemutaran" lama: tiap putar pertama menunggu data file, sambungan ke server file Telegram, dan potongan
// awal/akhir video. Kini disiapkan lebih awal (buka detail judul, app siap, menjelang episode berikutnya) dan potongan
// tepi video disimpan di HP supaya memutar lagi tidak menunggu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEdge, edgeLast } from '../tgsrc/span.mjs';
import { html, read, extractConst } from './_util.mjs';

const MB = 1024 * 1024;
test('isEdge: dua potongan awal dan potongan terakhir', () => {
  const size = 10 * MB + 5;
  assert.equal(isEdge(0, size, MB), true);
  assert.equal(isEdge(MB, size, MB), true);
  assert.equal(isEdge(2 * MB, size, MB), false);
  assert.equal(isEdge(edgeLast(size, MB), size, MB), true);
  assert.equal(edgeLast(size, MB), 10 * MB);
  assert.equal(edgeLast(10 * MB, MB), 9 * MB);
  assert.equal(edgeLast(5, MB), 0);
});

test('worker: warm terdaftar, potongan tepi lewat cache HP', () => {
  const w = read('tgsrc/worker.js');
  assert.match(w, /async function warm\(\{ g \}\)/);
  assert.match(w, /await client\.getSender\(d\.dcId\)/);
  assert.match(w, /edgeLoad\(msgId, offset, j\.prio === 0\)/);
  assert.match(w, /dataPut, warm \};/);
  assert.match(read('tg-worker.js'), /ad-awkedge/);
});

const src = html();
test('halaman menyiapkan episode: detail judul, app siap, episode berikutnya', () => {
  assert.match(src, /setTimeout\(\(\)=>\{if\(curSid===id\)awkWarm\(nextEp\(s\)\)\},400\)/);
  assert.match(src, /setTimeout\(\(\)=>awkWarm\(awkWarmPick\(prog,epById,nextEp\)\),3000\)/);
  assert.match(src, /awkNxT=setTimeout\(\(\)=>\{if\(curE&&nxTarget\(\)\?\.e===T\.e\)awkWarm\(T\.e\)\},60000\)/);
  assert.match(src, /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

test('awkWarmPick: lanjutan judul terakhir ditonton, lewati yang disembunyikan & audio', () => {
  const pick = new Function(extractConst(src, 'awkWarmPick') + '\nreturn awkWarmPick;')();
  const A = { id: 'A', eps: [{ id: 'a1' }, { id: 'a2' }] }, B = { id: 'B', aud: 1, eps: [{ id: 'b1' }] }, C = { id: 'C', eps: [{ id: 'c1' }] };
  const S = [A, B, C], byId = (id) => { for (const s of S) { const e = s.eps.find((x) => x.id === id); if (e) return [s, e]; } return []; };
  const next = (s) => s.eps[s.eps.length - 1];
  const prog = { a1: { at: 5 }, b1: { at: 9 }, c1: { at: 20, h: 1 }, zz: { at: 30 } };
  assert.equal(pick(prog, byId, next).id, 'a2');
  assert.equal(pick({}, byId, next), null);
});

test('awkWarm: tidak jalan di luar Awanku, untuk YouTube/audio, atau mode hemat data', () => {
  const calls = [];
  const env = {
    isAwk: () => true, tgOn: () => true, isAwkId: (id) => /^awk_/.test(id), AWM: { awk_1: { g: [11] }, awk_2: { g: [12] } },
    navigator: { connection: { saveData: false } }, tgStart: () => Promise.resolve('ok'), tgCall: (f, a) => { calls.push([f, a]); return Promise.resolve(); },
  };
  const code = 'const awkWarmed=new Set();\n' + extractConst(src, 'awkWarm') + '\nreturn awkWarm;';
  const warm = new Function(...Object.keys(env), code)(...Object.values(env));
  warm({ id: 'awk_1' }); warm({ id: 'awk_1' }); warm({ id: 'awk_2', aud: 1 }); warm({ id: 'g_3' }); warm(null);
  return Promise.resolve().then(() => new Promise((r) => setTimeout(r, 0))).then(() => {
    assert.deepEqual(calls, [['warm', { g: [11] }]]);
  });
});

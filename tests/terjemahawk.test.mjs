// Hasil terjemahan subtitel disimpan di Awanku Drive (AniDrive Data), bukan cuma di HP, jadi perangkat lain tidak
// menerjemahkan ulang. Satu nama file = satu file (diedit), dan folder video tidak disentuh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, dataOf } from '../tgsrc/awkindex.mjs';
import { html, read, extractConst } from './_util.mjs';

const cap = (meta) => `${meta.k === 'd' ? '📁 ' : ''}${meta.n}\n\n#awkdrive ${JSON.stringify(meta)}`;
let mid = 700;
const msg = (meta, doc) => ({ msgId: mid--, text: cap(meta), ...(doc || {}) });

test('dataOf: file terjemahan di folder data ikut terbaca (yang terbaru per nama)', () => {
  const items = buildIndex([
    msg({ id: 'b', k: 'f', n: 'trmk-awk_v1.json', p: 'dat', e: 9 }, { size: 5 }),
    msg({ id: 'a', k: 'f', n: 'trmk-awk_v1.json', p: 'dat', e: 3 }, { size: 4 }),
    msg({ id: 'c', k: 'f', n: 'trsub-awk_s1.vtt', p: 'dat', e: 2 }, { size: 4 }),
    msg({ id: 'x', k: 'f', n: 'trmk-awk_v2.json', p: 'lain', e: 2 }, { size: 4 }),
    msg({ id: 'dat', k: 'd', n: 'AniDrive Data', p: 'ani' }),
    msg({ id: 'ani', k: 'd', n: 'AniDrive', p: 'root' }),
  ]);
  const d = dataOf(items, 'ani');
  assert.deepEqual(Object.keys(d.tr).sort(), ['trmk-awk_v1.json', 'trsub-awk_s1.vtt']);
  assert.equal(d.tr['trmk-awk_v1.json'].id, 'b');
});

const src = html();
function page(over = {}) {
  const store = { lk2_awdata: { f: 'dat', tr: {} } };
  const calls = [];
  const ctx = {
    isAwk: () => true, tgOn: () => true, tgStart: async () => 'ok', awRoot: 'ani',
    ld: (k, d) => (k in store ? JSON.parse(JSON.stringify(store[k])) : d), sv: (k, v) => { store[k] = v; },
    tgCall: async (fn, a) => { calls.push([fn, a]); return over[fn] ? over[fn](a) : null; },
  };
  const code = extractConst(src, 'awkTrGet').replace(/^function/, 'async function') + '\nlet awkTrP=Promise.resolve();\n' + extractConst(src, 'awkTrPut') + '\nreturn {awkTrGet,awkTrPut,getP:()=>awkTrP};';
  return { f: new Function(...Object.keys(ctx), code)(...Object.values(ctx)), store, calls };
}

test('awkTrGet: membaca dari Awanku Drive dan mencatat file-nya', async () => {
  const { f, store, calls } = page({ dataGet: () => ({ text: '{"a":"b"}', ref: { id: 'r1', g: [5], e: 4 } }) });
  assert.equal(await f.awkTrGet('trmk-awk_v.json'), '{"a":"b"}');
  assert.deepEqual(calls[0], ['dataGet', { name: 'trmk-awk_v.json', ref: null, f: 'dat' }]);
  assert.deepEqual(store.lk2_awdata.tr['trmk-awk_v.json'], { id: 'r1', g: [5], e: 4 });
});

test('awkTrPut: menyimpan dengan catatan file lama supaya diedit, bukan dibuat kembar', async () => {
  const { f, store, calls } = page({ dataPut: (a) => ({ f: 'dat', ref: { id: a.ref?.id || 'n1', g: [9], e: 10 } }) });
  store.lk2_awdata.tr = { 'trsub-awk_s.vtt': { id: 'old', g: [3] } };
  await f.awkTrPut('trsub-awk_s.vtt', 'WEBVTT', 'text/vtt');
  assert.deepEqual(calls[0], ['dataPut', { name: 'trsub-awk_s.vtt', text: 'WEBVTT', mime: 'text/vtt', ref: { id: 'old', g: [3] }, f: 'dat', root: 'ani' }]);
  assert.equal(store.lk2_awdata.tr['trsub-awk_s.vtt'].id, 'old');
  // isi bisa berupa fungsi (gabung dengan simpanan perangkat lain dulu)
  await f.awkTrPut('trmk-awk_v.json', async () => '{"x":"y"}', 'application/json');
  assert.equal(calls[1][1].text, '{"x":"y"}');
});

test('terjemahan file subtitel & subtitel bawaan MKV dicari dan disimpan di Awanku Drive', () => {
  assert.match(src, /const far=isAwkId\(key\)\?await awkTrGet\('trsub-'\+key\+'\.vtt'\):null/);
  assert.match(src, /if\(isAwkId\(key\)\)awkTrPut\('trsub-'\+key\+'\.vtt',res,'text\/vtt'\)/);
  assert.match(src, /if\(isAwkId\(id\)\)awkTrGet\('trmk-'\+id\+'\.json'\)/);
  assert.match(src, /awkTrPut\('trmk-'\+id\+'\.json',async\(\)=>\{const t=await awkTrGet\('trmk-'\+id\+'\.json'\)/);
  assert.match(src, /function closeP\(\)\{[^}]*if\(MKT\.dirty\)\{clearTimeout\(MKT\.st\);mkTrSave\(\)\}/);
  const w = read('tgsrc/worker.js');
  assert.match(w, /const FN = \{[^}]*\bdataGet, dataPut\b/);
  assert.match(w, /upload\(name, new TextEncoder\(\)\.encode\(text\), mime \|\| 'application\/json', folder, old\)/);
  assert.match(read('tg-worker.js'), /trmk|dataPut/);
  assert.match(src, /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

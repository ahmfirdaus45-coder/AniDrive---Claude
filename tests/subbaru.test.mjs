// Subtitel yang baru masuk ke Awanku Drive langsung terpakai (25 Des, Iyos: subtitel baru seperti baru muncul setelah
// semua episode satu judul selesai). Buka judul / mulai episode memicu cek perubahan (maks tiap 20 dtk); sesudah katalog
// dibaca ulang, subtitel baru dipasang ke episode yang sedang diputar dan halaman judul yang terbuka digambar ulang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();

test('buka judul dan mulai episode memicu cek perubahan Awanku', () => {
  assert.match(src, /function openSeries\(id,np\)\{[^\n]*if\(!np\)\{setTimeout\(syncPeek,600\);setTimeout\(libPeek,900\)\}/);
  assert.match(src, /mkAuto\(\);setTimeout\(libPeek,20000\);/);
  assert.match(src, /try\{if\(await refreshLib\(\)\)\{subsAfter\(old\);/);
});

test('libPeek: hanya Awanku tersambung, maks tiap 20 detik, lewati jeda 1 menit bgLib', () => {
  const run = (aw, on, last, now) => {
    let called = 0;
    const g = new Function('isAwk', 'tgOn', 'Date', 'bgLib', 'box', 'let libChk=box.c;' + extractConst(src, 'libPeek') + 'libPeek();return libChk');
    const box = { c: last };
    const res = g(() => aw, () => on, { now: () => now }, () => called++, box);
    return { called, libChk: res };
  };
  assert.deepEqual(run(true, true, 0, 1e12), { called: 1, libChk: 0 });
  assert.deepEqual(run(true, true, 1e12 - 5000, 1e12), { called: 0, libChk: 1e12 - 5000 });
  assert.deepEqual(run(false, true, 0, 1e12).called, 0);
  assert.deepEqual(run(true, false, 0, 1e12).called, 0);
});

test('subsAfter: subtitel baru dipasang ke episode yang diputar dan yang Indonesia langsung dimuat', () => {
  const loaded = [], opened = [];
  const oldS = { id: 'a', eps: [{ id: 'e1', subs: [] }, { id: 'e2', subs: [] }] };
  const newS = { id: 'a', eps: [{ id: 'e1', subs: [{ id: 's1', label: 'ID', fmt: 'ass' }] }, { id: 'e2', subs: [] }] };
  const f = new Function('ctx', `let {curS,curE,subOn,subCur,subAutoX,curSid,sheetKind,SA}=ctx;const $=id=>({classList:{contains:()=>true}});
    const loadSub=x=>ctx.loaded.push(x.id),openSeries=(id)=>ctx.opened.push(id);
    ${extractConst(src, 'isIdLab')}${extractConst(src, 'subSig')}${extractConst(src, 'subsAfter')}subsAfter(ctx.old);return curS`);
  const ctx = { curS: oldS, curE: oldS.eps[0], subOn: 1, subCur: null, subAutoX: 0, curSid: 'a', sheetKind: 'series', SA: [newS], old: new Map([['a', oldS]]), loaded, opened };
  f(ctx);
  assert.deepEqual(oldS.eps[0].subs.map(x => x.id), ['s1']);
  assert.deepEqual(loaded, ['s1']);
  assert.deepEqual(opened, ['a']);
  // subtitel pilihan sendiri tidak diganti, halaman judul tanpa perubahan subtitel tidak digambar ulang
  const l2 = [], o2 = [];
  const s3 = { id: 'a', eps: [{ id: 'e1', subs: [{ id: 's0', label: 'ENG' }] }] };
  const s4 = { id: 'a', eps: [{ id: 'e1', subs: [{ id: 's0', label: 'ENG' }] }] };
  f({ curS: s3, curE: s3.eps[0], subOn: 1, subCur: 's0', subAutoX: 0, curSid: 'a', sheetKind: 'series', SA: [s4], old: new Map([['a', s3]]), loaded: l2, opened: o2 });
  assert.deepEqual(l2, []); assert.deepEqual(o2, []);
});

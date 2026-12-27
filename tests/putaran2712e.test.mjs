// Putaran cek 27 Des 23.21 WIB: pemutar lagu Music (#321-#323) — video lagu, Ulangi semua satu lagu, lirik LRC per kata.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts, extractConst } from './_util.mjs';

const src = inlineScripts(html()).join('\n');
const pick = n => extractConst(src, n);
const J = x => JSON.parse(JSON.stringify(x)); // larik dari vm beda realm

test('lirik LRC dengan tanda waktu per kata tidak tampil mentah', () => {
  const ctx = { String, Math, parseFloat };
  vm.runInNewContext(pick('lrcParse') + '\nthis.lrcParse=lrcParse;', ctx);
  const p = ctx.lrcParse('[00:01.00]<00:01.00>Hello <00:01.50>world\n[00:02.00] <00:02.00>Second <00:02.40> line\n[00:03.00]Third');
  assert.equal(p.sync, true);
  assert.deepEqual(J(p.l.map(z => z.x)), ['Hello world', 'Second line', 'Third']);
  assert.deepEqual(J(p.l.map(z => z.t)), [1, 2, 3]);
  const q = ctx.lrcParse('[ti:Judul]\n[00:01.00][00:05.00]Ref\n[00:02.00]A\n[00:03.00]B');
  assert.deepEqual(J(q.l.map(z => [z.t, z.x])), [[1, 'Ref'], [2, 'A'], [3, 'B'], [5, 'Ref']]);
});

// DOM tiruan secukupnya untuk mvOn/mvOff/mvSync
function fakeEl(tag) {
  const h = {};
  const el = {
    tag, h, children: [], isConnected: false, paused: true, readyState: 0, currentTime: 0, playbackRate: 1, videoWidth: 0, videoHeight: 0,
    classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    style: { setProperty() {} }, dataset: {},
    addEventListener(t, f) { (h[t] ||= []).push(f); },
    emit(t) { (h[t] || []).forEach(f => f({ type: t })); },
    setAttribute() {}, removeAttribute(n) { if (n === 'src') this.src = ''; }, load() {},
    appendChild(c) { this.children.push(c); c.isConnected = true; c.parent = this; },
    remove() { this.isConnected = false; if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); },
    pause() { this.paused = true; }, play() { this.paused = false; return Promise.resolve(); },
    querySelector() { return null; }
  };
  return el;
}
function mvCtx() {
  const mpart = fakeEl('div'), mp = fakeEl('div');
  mp.classList.add('on');
  const timers = [];
  const ctx = {
    Set, Map, Math, Promise,
    $: id => ({ mpart, mp })[id],
    document: { hidden: false, createElement: fakeEl },
    A: { src: '', currentSrc: '', paused: false, currentTime: 0, playbackRate: 1 },
    AE: null, AS: { cat: 'Music' }, saver: false,
    isMus: s => !!s && s.cat === 'Music',
    mpAr() {},
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    clearTimeout() {},
    timers, mpart
  };
  vm.runInNewContext(
    "let MV=null,MVK='',mvRt=0;const MVNO=new Set(),MVER=new Map();\n" +
    ['mvOk', 'mvVis'].map(pick).join('\n') + '\n' + ['mvOff', 'mvSync', 'mvOn'].map(pick).join('\n') +
    '\nthis.mvOn=mvOn;this.mvOff=mvOff;this.st=()=>({MV,MVK,no:[...MVNO]});', ctx);
  return ctx;
}

test('lagu video berikutnya memakai videonya sendiri, bukan video lagu sebelumnya', () => {
  const c = mvCtx();
  c.AE = { id: 'a', vid: 1 };
  c.A.src = c.A.currentSrc = 'http://x/drive/a';
  c.mvOn();
  assert.equal(c.st().MV.src, 'http://x/drive/a');
  // seperti playA: src diganti dan renderA -> mvOn di tugas yang sama, currentSrc belum berganti
  c.AE = { id: 'b', vid: 1 };
  c.A.src = 'http://x/drive/b';
  c.mvOn();
  assert.equal(c.st().MVK, 'b');
  assert.equal(c.st().MV.src, 'http://x/drive/b');
});

test('galat sesaat tidak melepas video lagu untuk selamanya; file tanpa gambar langsung dilepas', () => {
  const c = mvCtx();
  c.AE = { id: 'a', vid: 1 };
  c.A.src = 'http://x/drive/a';
  c.mvOn();
  c.st().MV.emit('error');
  assert.equal(c.st().MV, null);
  assert.deepEqual(J(c.st().no), [], 'satu galat belum melepas');
  assert.equal(c.timers.length, 1, 'dicoba lagi otomatis');
  c.timers[0].f();
  assert.ok(c.st().MV, 'percobaan ulang membuat video lagi');
  c.st().MV.emit('error');
  c.mvOn();
  c.st().MV.emit('error');
  assert.deepEqual(J(c.st().no), ['a'], 'sesudah 3 galat baru dilepas');

  const d = mvCtx();
  d.AE = { id: 'm', vid: 1 };
  d.A.src = 'http://x/drive/m';
  d.mvOn();
  d.st().MV.emit('loadedmetadata'); // videoWidth 0: file audio saja
  assert.deepEqual(J(d.st().no), ['m']);
  assert.equal(d.timers.length, 0);
});

test('Ulangi semua dengan satu-satunya lagu di folder: lagunya diulang, tidak berhenti', () => {
  const calls = [];
  const s = { cat: 'Music', eps: [{ id: 'x' }] };
  const ctx = {
    AS: s, AE: s.eps[0], aQ: [], aRep: 1,
    A: { currentTime: 200, paused: false, play() { calls.push('play'); return Promise.resolve(); }, pause() { calls.push('pause'); } },
    isMus: z => z.cat === 'Music', nextIdx: () => -1, musStep: () => null,
    playA() { calls.push('playA'); }, sv() {}, epById() { return []; }, aQRender() {}, aUi() {}
  };
  vm.runInNewContext(pick('aNext') + '\nthis.aNext=aNext;', ctx);
  ctx.aNext(true);
  assert.equal(ctx.A.currentTime, 0);
  assert.deepEqual(calls, ['play']);
  calls.length = 0; ctx.aRep = 0; ctx.A.currentTime = 200;
  ctx.aNext(true);
  assert.deepEqual(calls, ['pause'], 'tanpa Ulangi tetap berhenti di akhir');
});

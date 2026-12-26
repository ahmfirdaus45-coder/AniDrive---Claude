// Putaran cek 27 Des 03.21 WIB.
// (1) Timer tidur pemutar audio (ASMR): layar digelapkan 1,5 detik sesudah timer dipasang. Dulu jeda itu tidak dibatalkan,
//     jadi timer yang langsung dimatikan/diganti tetap menggelapkan layar dengan tulisan "Timer tidur jalan" padahal timer mati.
//     Saat timer menit selesai layar gelap tetap bertuliskan "jalan"; timer akhir trek malah membuat layar tiba-tiba terang.
//     Kini: jeda dibatalkan, timer selesai -> layar tetap gelap dengan tulisan "selesai", diputar lagi -> gelapnya hilang.
// (2) Pilihan yang sedang aktif (tab halaman judul, genre di Cari, tab Daftarku, kecepatan, audio, subtitel) diberi aria-pressed,
//     dulu hanya ditandai warna sehingga pembaca layar tidak tahu mana yang terpilih.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
function sandbox() {
  const span = { textContent: 'Timer tidur jalan · ketuk untuk kembali' };
  const el = id => {
    const cl = new Set();
    return { id, firstElementChild: span, classList: { toggle: (c, on) => (on ? cl.add(c) : cl.delete(c)), contains: c => cl.has(c), add: c => cl.add(c), remove: c => cl.delete(c) }, setAttribute() {}, textContent: '' };
  };
  const E = { mpdim: el('mpdim'), mpsleep: el('mpsleep'), mpsl: el('mpsl'), mpsh: el('mpsh') };
  const timers = [];
  const env = {
    $: id => E[id], ld: (k, d) => d, sv() {}, toast() {}, saveA() {},
    A: { volume: 1, pause() {} },
    setTimeout: (f, ms) => { timers.push({ f, ms, on: true }); return timers.length; },
    clearTimeout: id => { if (id && timers[id - 1]) timers[id - 1].on = false; },
    setInterval: () => 99, clearInterval() {}
  };
  const names = ['dimOn', 'slDone', 'clearSleep', 'slLabel', 'setSleep'];
  const code = 'let slT=0,slEnd=0,slEOT=false,slFade=0,slDimT=0;let slDim=true;\n' + names.map(n => extractConst(src, n)).join('\n') +
    '\nreturn {dimOn,slDone,clearSleep,setSleep,st:()=>({slEnd,slEOT,slDimT})};';
  const f = new Function(...Object.keys(env), code)(...Object.values(env));
  const flush = () => { for (const t of timers.splice(0)) if (t.on) t.f(); };
  return { f, E, span, flush };
}

test('timer tidur dimatikan sebelum 1,5 detik: layar tidak jadi gelap', () => {
  const { f, E, flush } = sandbox();
  f.setSleep(15);
  f.setSleep(0);
  flush();
  assert.equal(E.mpdim.classList.contains('on'), false);
});

test('timer tidur selesai saat layar gelap: tetap gelap, tulisannya bilang selesai', () => {
  const { f, E, span, flush } = sandbox();
  f.setSleep('eot');
  flush();
  assert.equal(E.mpdim.classList.contains('on'), true);
  assert.match(span.textContent, /jalan/);
  f.slDone();
  assert.equal(E.mpdim.classList.contains('on'), true);
  assert.match(span.textContent, /selesai/);
  assert.equal(f.st().slEOT, false);
  f.dimOn(false);
  assert.match(span.textContent, /jalan/);
});

test('timer selesai tanpa layar gelap: tidak menggelapkan layar', () => {
  const { f, E } = sandbox();
  f.setSleep('eot');
  f.slDone();
  assert.equal(E.mpdim.classList.contains('on'), false);
});

test('timer habis dan akhir trek memakai slDone, diputar lagi menghapus layar gelap', () => {
  assert.match(extractConst(src, 'fadeStop'), /slDone\(\)/);
  assert.match(src, /A\.addEventListener\('ended',\(\)=>\{saveA\(1\);if\(slEOT\)\{slDone\(\)/);
  assert.match(src, /A\.addEventListener\('play',\(\)=>\{if\(!slEnd&&!slEOT&&!slDimT&&\$\('mpdim'\)\.classList\.contains\('on'\)\)dimOn\(false\)\}\)/);
});

test('pilihan aktif diberi aria-pressed, bukan hanya warna', () => {
  for (const k of ['data-dtab="eps"', 'data-dtab="more"', 'data-g=""', 'data-g="${esc(g)}"', 'data-ltab="${esc(c)}"']) {
    const i = src.indexOf('<button ' + k);
    assert.ok(i > 0, k);
    assert.match(src.slice(i, src.indexOf('>', i)), /aria-pressed="\$\{/, k);
  }
  for (const k of ['data-rate="${r}"', 'data-vs="eot"', 'data-msub="${t.n}"', 'data-msubtr="${t.n}"', 'data-aud="${i}"', 'data-sub=""', 'data-sub="${i}"', 'data-subtr="${i}"']) {
    const i = src.indexOf(k);
    assert.ok(i > 0, k);
    const tag = src.slice(src.lastIndexOf('<button', i), i);
    assert.match(tag, /class="opt\$\{[^}]*\}" aria-pressed="\$\{[^}]*\}"/, k);
  }
});

// Mode aman dilonggarkan (Iyos 27 Des: "yg cuman ecchi gapapa tampilin aja, kecuali hentai atau sex").
// Ecchi tidak lagi disaring di Top 10, filter genre, Jelajahi Kategori, dan koleksi pilihan; Hentai tetap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
const isHen = new Function('return ' + h.match(/const isHen=(g=>[^\n]+?);\n/)[1])();

test('isHen: hanya Hentai, Ecchi tidak', () => {
  assert.equal(isHen('Hentai'), true);
  assert.equal(isHen(' hentai '), true);
  assert.equal(isHen('Ecchi'), false);
  assert.equal(isHen('Romance'), false);
  assert.equal(isHen(null), false);
});

test('kategori yang disembunyikan mode aman tetap ASMR, Hentai, Sex', () => {
  assert.match(h, /SAFE_HIDE=\['asmr','hentai','sex'\]/);
  const safe = true, SAFE_HIDE = ['asmr', 'hentai', 'sex'];
  const safeHid = new Function('safe', 'SAFE_HIDE', 'return ' + h.match(/safeHid=(c=>[^;]+);/)[1])(safe, SAFE_HIDE);
  for (const c of ['Hentai', 'Sex', 'ASMR']) assert.equal(safeHid(c), true, c);
  for (const c of ['Anime', 'Ecchi', 'Movie']) assert.equal(safeHid(c), false, c);
});

test('tidak ada lagi saringan genre Ecchi di kode halaman', () => {
  assert.doesNotMatch(h, /hentai\|ecchi/i);
  assert.match(h, /function topRow\(\)[^\n]*!\(safe&&sGen\(s\)\.some\(isHen\)\)/);
  assert.match(h, /function renderGflt\(\)[^\n]*if\(!\(safe&&isHen\(g\)\)\)/);
});

test('filter genre saat mode aman: Ecchi tampil, Hentai tidak', () => {
  const body = h.slice(h.indexOf('function renderGflt(){const n=new Map();'), h.indexOf("if(gSel&&!n.has(gSel))gSel='';"));
  const count = new Function('S', 'sGen', 'safe', 'isHen', body.replace('function renderGflt(){', '') + 'return n')(
    [{ g: ['Ecchi', 'Comedy'] }, { g: ['Hentai'] }], s => s.g, true, isHen);
  assert.ok(count.has('Ecchi'));
  assert.ok(count.has('Comedy'));
  assert.ok(!count.has('Hentai'));
});

test('Jelajahi Kategori: kotak Ecchi boleh muncul, Hentai tidak', () => {
  const src = h.slice(h.indexOf('function katGrid(){'), h.indexOf("$('rows').addEventListener('click',e=>{const b=e.target.closest('[data-kg]"));
  const mk = (n, g) => Array.from({ length: n }, (_, i) => ({ id: g[0][0] + i, cat: 'Anime', g }));
  const o = new Function('S', 'CT', 'sGen', 'gLab', 'posterSrc', 'rates', 'alOf', 'esc', 'imgTag', 'isHen', src + 'return katGrid()')(
    [...mk(4, ['Ecchi']), ...mk(4, ['Hentai']), ...mk(4, ['Action'])], ['Anime'], s => s.g, g => g, s => s.id, {}, () => null, String, u => `[${u}]`, isHen);
  assert.match(o, /data-kg="Ecchi"/);
  assert.doesNotMatch(o, /data-kg="Hentai"/);
});

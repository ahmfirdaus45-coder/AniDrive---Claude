// Menu pilih season & urutan kategori: atribut wajib role menuitemradio (aria-checked) ada, tombol pembuka
// memberi tahu terbuka/tertutup (aria-expanded), Esc menutup menu dulu dan panah atas/bawah pindah pilihan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

test('pilihan menu punya aria-checked, tombol pembuka aria-expanded, filter aria-pressed', () => {
  const h = html();
  assert.match(h, /role="menuitemradio" aria-checked="\$\{catSort===k\}"/);
  assert.match(h, /role="menuitemradio" aria-checked="\$\{n===c\}"/);
  assert.match(h, /id="csb" aria-haspopup="true" aria-expanded="false"/);
  assert.match(h, /data-ssopen="\$\{esc\(s\.id\)\}" aria-haspopup="true" aria-expanded="false"/);
  const def = /const ch=\(k,v,l,cur\)=>(`[^`]*`);/.exec(h);
  assert.ok(def, 'ch() ketemu');
  const ch = new Function('k', 'v', 'l', 'cur', 'return ' + def[1]);
  assert.match(ch('cf', 'all', 'Semua', 'all'), /aria-pressed="true"/);
  assert.match(ch('cf', 'new', 'Belum', 'all'), /aria-pressed="false"/);
  // setiap role menuitemradio di halaman membawa aria-checked
  for (const m of h.matchAll(/role="menuitemradio"[^>]*/g)) assert.match(m[0], /aria-checked=/);
});

function dom(checked) {
  const doc = { activeElement: null };
  const item = (v, on) => ({ v, attr: { 'aria-checked': String(on) }, getAttribute(k) { return this.attr[k]; }, focus() { doc.activeElement = this; } });
  const items = ['new', 'az', 'last'].map(v => item(v, v === checked));
  const btn = { attr: {}, setAttribute(k, v) { this.attr[k] = String(v); }, focus() { doc.activeElement = this; } };
  const w = { cl: new Set(), classList: { toggle: (c, on) => (on ? w.cl.add(c) : w.cl.delete(c)) },
    getClientRects: () => [1], contains: el => el === btn || items.includes(el),
    querySelector: s => (s === '[aria-haspopup]' ? btn : null), querySelectorAll: () => items };
  doc.querySelectorAll = () => (w.cl.has('open') ? [w] : []);
  const src = html();
  const f = new Function('document', extractConst(src, 'menuSet') + '\n' + extractConst(src, 'menuKey') + '\nreturn {menuSet,menuKey};');
  return { doc, w, btn, items, ...f(doc) };
}

test('dibuka lewat keyboard: fokus ke pilihan aktif, panah pindah, Esc menutup & kembali ke tombol', () => {
  const d = dom('az');
  d.btn.focus();
  d.menuSet(d.w, true, true);
  assert.equal(d.btn.attr['aria-expanded'], 'true');
  assert.equal(d.doc.activeElement.v, 'az');
  assert.equal(d.menuKey({ key: 'ArrowDown' }), true);
  assert.equal(d.doc.activeElement.v, 'last');
  d.menuKey({ key: 'ArrowDown' });
  assert.equal(d.doc.activeElement.v, 'new', 'berputar ke awal');
  d.menuKey({ key: 'ArrowUp' });
  assert.equal(d.doc.activeElement.v, 'last');
  assert.equal(d.menuKey({ key: 'Escape' }), true);
  assert.equal(d.w.cl.has('open'), false);
  assert.equal(d.btn.attr['aria-expanded'], 'false');
  assert.equal(d.doc.activeElement, d.btn);
  assert.equal(d.menuKey({ key: 'Escape' }), false, 'menu tertutup: Esc kembali ke perilaku biasa');
});

test('dibuka dengan sentuhan/mouse: fokus tidak dipindah', () => {
  const d = dom('new');
  d.menuSet(d.w, true, false);
  assert.equal(d.doc.activeElement, null);
  assert.equal(d.menuKey({ key: 'ArrowDown' }), false, 'panah di luar menu tidak dipakai');
});

test('Esc dan panah dicek sebelum pintasan pemutar/menutup halaman', () => {
  assert.match(html(), /document\.addEventListener\('keydown',e=>\{if\(menuKey\(e\)\)\{e\.preventDefault\(\);return\}/);
});

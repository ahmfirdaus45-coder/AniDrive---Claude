// Putaran cek 28 Des 11.21 WIB: pemutar lagu (#mp, juga ASMR) di HP sempit.
// Dulu baris alat kecil (±15, kecepatan, Timer, Unduh, Daftar trek) lebarnya tetap: di HP 360 px tombol Daftar trek
// terpotong 9 px dan seluruh pemutar bisa digeser ke samping; "Akhir trek" atau progres unduhan "3/12 · 45%" mendorongnya
// keluar juga di 390 px. Kartu "Dengarkan berikutnya" yang tulisannya pendek menaruh isinya di tengah tombol, jadi
// sampulnya turun ~9 px dibanding kartu bertulisan 2 baris.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts } from './_util.mjs';

const h = html();
const src = inlineScripts(h).join('\n');

test('tombol baris alat pemutar lagu boleh menyempit, tulisannya terpotong rapi', () => {
  assert.match(h, /\.mp \.mpbot button,\.mp \.mpbot #mpdl\{flex:0 1 auto;min-width:44px\}\.mp \.mpbot button>svg\{flex:none\}/);
  assert.match(h, /\.mp \.mpbot #mpsl,\.mp \.mpbot \.lb,\.mp \.mpbot #dlp\{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/);
  // aturan ini harus sesudah aturan lama yang memberi flex:none, supaya menang
  assert.ok(h.indexOf('.mp .mpbot button,.mp .mpbot #mpdl{flex:0 1 auto') > h.indexOf('.mp .mpbot button,.mp .mpbot #mpdl{flex:none'));
});

test('di HP sempit tulisan Timer/Unduh disembunyikan, progres unduhan tetap tampil', () => {
  const m = h.match(/@media \(max-width:380px\)\{([^@]*?)\}\}/);
  assert.ok(m, 'aturan HP sempit ada');
  assert.match(m[1], /\.mp \.mpbot #mpsl,\.mp \.mpbot \.lb\{display:none\}/);
  assert.ok(!/#dlp\{display:none/.test(m[1]));
});

test('dlBtn: tulisan Unduh/Offline dalam span .lb, nama tombol ikut keadaan', () => {
  const m = src.match(/function dlBtn\(\)\{[^\n]*?\}(?=\n|function )/);
  assert.ok(m);
  const b = { innerHTML: '', cls: {}, attr: {}, classList: { toggle(k, v) { b.cls[k] = v } }, setAttribute(k, v) { b.attr[k] = v } };
  const ctx = { $: () => b, DLOK: '<svg ok/>', DLI: '<svg i/>', offl: {}, dlBusy: false, AS: { eps: [{ id: 'a' }, { id: 'b' }] } };
  vm.runInNewContext(m[0] + ';this.dlBtn=dlBtn', ctx);
  ctx.dlBtn();
  assert.equal(b.innerHTML, '<svg i/><span class="lb">Unduh</span>');
  assert.equal(b.attr['aria-label'], 'Unduh untuk offline');
  ctx.offl.a = 1; ctx.offl.b = 2; ctx.dlBtn();
  assert.equal(b.innerHTML, '<svg ok/><span class="lb">Offline</span>');
  assert.equal(b.attr['aria-label'], 'Unduhan offline');
  assert.equal(b.cls.on, true);
  ctx.dlBusy = true; ctx.offl = {}; ctx.dlBtn();
  assert.equal(b.innerHTML, '<svg i/><span id="dlp">…</span>');
});

test('kartu "Dengarkan berikutnya" rata atas', () => {
  assert.match(h, /\.mpmr\{display:flex;align-items:flex-start;/);
});

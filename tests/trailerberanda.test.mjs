import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// 23 Des Iyos: trailer tidak diputar di banner Beranda, hanya di banner halaman judul & Klip.
// 27 Des muncul lagi: pratinjau tekan lama ditutup -> pkHide -> trlKick memasang trailer di sorotan.
test('trlKick tidak pernah memasang trailer di banner Beranda', () => {
  const m = h.match(/function trlKick\(\)\{[^\n]*/);
  assert.ok(m);
  assert.equal(m[0], 'function trlKick(){trlStop()}');
  assert.doesNotMatch(h, /\$\('slides'\)[^\n]*trlFrame|fs\.insertBefore\(trlFrame/);
});

test('menutup pratinjau tekan lama tidak memulai trailer Beranda', () => {
  const m = h.match(/function pkHide\(\)\{[^\n]*/);
  assert.ok(m);
  assert.doesNotMatch(m[0], /trlKick/);
});

test('trlKick dijalankan: tidak ada iframe/timer yang dipasang', () => {
  const stop = h.match(/function trlStop\(\)\{[^\n]*/)[0];
  const kick = h.match(/function trlKick\(\)\{[^\n]*/)[0];
  let timers = 0, inserted = 0, removed = 0;
  const hero = { classList: { remove() {}, add() {} }, querySelector: () => ({}) };
  const env = {
    setTimeout: () => { timers++; return 1; }, clearTimeout() {},
    document: { querySelectorAll: () => [{ remove: () => removed++ }] },
    $: id => id === 'hero' ? hero : { insertBefore: () => inserted++, children: [{ insertBefore: () => inserted++, querySelector: () => null }], style: {}, classList: { contains: () => false } },
  };
  const fn = new Function(...Object.keys(env), `let trlT=0,trlEnd=0,trlPlaying=true;${stop}${kick};trlKick();return trlPlaying`);
  const playing = fn(...Object.values(env));
  assert.equal(timers, 0);
  assert.equal(inserted, 0);
  assert.equal(removed, 1); // trailer lama di #hero dibersihkan
  assert.equal(playing, false);
});

test('halaman judul & Klip tetap memutar trailer', () => {
  assert.match(h, /dtrT=setTimeout\(\(\)=>dtrStart\(0\),5000\)/);
  assert.match(h, /function clTrailer\(i,x,el\)/);
});

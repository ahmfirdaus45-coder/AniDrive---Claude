// Gambar gagal dimuat: ikon gambar rusak tidak tampil, dan saat offline gambar dimuat ulang sendiri begitu internet kembali.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

function setup(online) {
  const fn = extractConst(html(), 'imgErr');
  const listeners = {}, timers = [];
  const win = { addEventListener: (t, f) => { (listeners[t] ||= []).push(f); } };
  const nav = { onLine: online };
  const imgErr = new Function('IMGOK', 'FB', 'navigator', 'addEventListener', 'setTimeout', fn + ';return imgErr')(
    new Set(), new Map(), nav, win.addEventListener, (f, ms) => timers.push({ f, ms }));
  const mkImg = src => {
    const ev = {}, cls = new Set();
    const im = { dataset: {}, isConnected: true, removed: false, src,
      getAttribute: k => (k === 'src' ? im.src : null), removeAttribute: k => { if (k === 'src') im.src = ''; },
      classList: { remove: c => cls.delete(c), add: c => cls.add(c), contains: c => cls.has(c) },
      addEventListener: (t, f) => { (ev[t] ||= []).push(f); }, fire: t => { const l = ev[t] || []; ev[t] = []; l.forEach(f => f()); },
      remove: () => { im.removed = true; } };
    return im;
  };
  return { imgErr, listeners, timers, nav, mkImg };
}

test('gambar gagal ditandai data-bad (disembunyikan) dan tanda hilang saat berhasil dimuat', () => {
  const { imgErr, mkImg } = setup(true);
  const im = mkImg('/drive/abc');
  imgErr(im);
  assert.equal(im.dataset.bad, 1);
  im.fire('load');
  assert.equal(im.dataset.bad, undefined);
  assert.match(html(), /img\[data-bad\]\{visibility:hidden\}/);
});

test('offline: tidak menghabiskan percobaan atau membuang gambar, muat ulang saat online', () => {
  const { imgErr, listeners, timers, nav, mkImg } = setup(false);
  const im = mkImg('/drive/abc?r=1');
  imgErr(im);
  assert.equal(timers.length, 0, 'tidak ada percobaan berjadwal saat offline');
  assert.equal(im.removed, false);
  assert.equal(listeners.online.length, 1);
  nav.onLine = true;
  listeners.online[0]();
  assert.match(im.src, /^\/drive\/abc\?r=\d+$/);
  assert.notEqual(im.src, '/drive/abc?r=1');
  const ext = mkImg('https://cdn.example/x.jpg');
  nav.onLine = false; imgErr(ext); listeners.online[1]();
  assert.equal(ext.src, 'https://cdn.example/x.jpg');
});

test('online: perilaku lama tetap (coba ulang Drive lalu dibuang)', () => {
  const { imgErr, timers, mkImg } = setup(true);
  const im = mkImg('/drive/abc');
  for (let i = 0; i < 4; i++) { imgErr(im); assert.equal(timers.length, i + 1); }
  imgErr(im);
  assert.equal(im.removed, true);
});

test('banner sorotan gagal: ikon rusak & teks "Banner 1" tidak tampil, slide tidak dibuang', () => {
  const h = html();
  const bn = h.match(/<img src="\$\{esc\(dimg\(id\)\)\}"[^`]*>/)?.[0] || '';
  assert.match(bn, /onerror="imgErr\(this\)"/, 'banner memakai imgErr');
  assert.match(bn, /data-keep="1"/, 'banner tidak dibuang dari deretan slide');
  const { imgErr, mkImg } = setup(true);
  const im = mkImg('https://lh3.example/banner');
  im.dataset.keep = '1';
  imgErr(im);
  assert.equal(im.removed, false, 'slide tetap ada supaya urutan titik & geser tidak bergeser');
  assert.equal(im.dataset.bad, 1, 'tetap tersembunyi');
  const lain = mkImg('https://lh3.example/poster');
  imgErr(lain);
  assert.equal(lain.removed, true, 'gambar lain tetap dibuang seperti sebelumnya');
});

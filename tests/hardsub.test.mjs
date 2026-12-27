// Iyos 26 Des: subtitel hasil membaca tulisan di gambar (.hardsub.srt) tampil dobel dengan tulisan aslinya, saat zoom pun.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const H = html();
const f = new Function(extractConst(H, 'isHsLab') + extractConst(H, 'base') + extractConst(H, 'subsFor') + extractConst(H, 'HS_CUT') + extractConst(H, 'hsBox') + 'return{isHsLab,subsFor,hsBox}')();

test('.hardsub.srt tidak ikut lagi, subtitel biasa tetap', () => {
  const L = f.subsFor({ name: 'Ep 01.mkv' }, [{ id: 'a', name: 'Ep 01.hardsub.srt' }, { id: 'b', name: 'Ep 01.id.srt' }]);
  assert.deepEqual(L.map(x => x.id), ['b']);
  assert.equal(f.isHsLab('Hardsub'), true); // daftar lama yang masih tersimpan di perangkat
});

test('zoom: tulisan asli (mulai ~80,5% tinggi gambar) keluar dari layar, atas gambar utuh, tanpa pita kosong', () => {
  for (const [W, H1] of [[859, 396], [915, 412], [800, 480], [800, 450], [1000, 400]]) {
    const b = f.hsBox(W, H1, 16 / 9);
    assert.ok(H1 / b.h <= .7951, `${W}x${H1}`);
    assert.ok(b.x <= 0 && b.x + b.w >= W - 1e-6 && b.h >= H1);
  }
});

test('tanpa zoom disembunyikan; hanya saat zoom gambar dipotong', () => {
  assert.match(H, /\.player\.hs:not\(\.zoom\) \.vcue/);
  assert.match(H, /\.player\.hs\.land\.zoom :is\(video,\.vsr\)\{object-view-box/);
});

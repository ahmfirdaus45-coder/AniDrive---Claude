// Resolusi super di pemutar web: ukuran keluaran, pengaman gambar hitam, dan tidak menyentuh video YouTube/4K.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';
const { srSize, srFit, srNear } = load(['srSize', 'srFit', 'srNear']);
test('hanya memperbesar kalau layar lebih rapat dari videonya, dengan batas ukuran', () => {
  assert.deepEqual(srSize(1280, 720, 2400, 1080, false), [1920, 1080]);
  assert.equal(srSize(3840, 2160, 2560, 1440, false), null);
  assert.equal(srSize(1920, 1080, 1080, 675, false), null);
  const [w, h] = srSize(1920, 1080, 3200, 1440, true); assert.ok(w <= 2560 && h <= 1600);
  assert.equal(srSize(0, 0, 100, 100, false), null);
});
test('gambar hitam dari GPU ketahuan', () => {
  const v = new Uint8ClampedArray(64).fill(150), k = new Uint8ClampedArray(64);
  assert.equal(srNear(v, k), false); assert.equal(srNear(v, v.map(x => x + 6)), true);
});
test('mati bawaan, ada pengaturannya, dan video asli tidak pernah disembunyikan', () => {
  const h = html(); assert.match(h, /srWant=ld\('lk2_sr',false\)/); assert.match(h, /pgTg\('pgsr'/);
  assert.doesNotMatch(h, /\.sr (?:video|#vid)\{[^}]*(?:display|opacity|visibility)/);
});
test('efek HDR: mati bawaan, punya tombol sendiri, dan jalan tanpa resolusi super', () => {
  const h = html(); assert.match(h, /hdrWant=ld\('lk2_hdr',false\)/); assert.match(h, /pgTg\('pghdr'/);
  assert.match(h, /srCan=\(\)=>\(srWant\|\|hdrWant\)&&/);
});

test('4K: tidak diperbesar tapi tetap dipertajam pada ukuran layar', () => {
  assert.deepEqual(srFit(3840, 2160, 2712, 1220, false), [2169, 1220]);
  assert.deepEqual(srFit(1920, 1080, 1080, 675, false), [1080, 608]);
  assert.equal(srFit(0, 0, 10, 10, false), null);
});

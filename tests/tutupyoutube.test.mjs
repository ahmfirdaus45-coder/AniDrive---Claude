import {test} from 'node:test';
import assert from 'node:assert/strict';
import {html} from './_util.mjs';
const h = html();

test('tombol jeda dan judul YouTube tidak terlihat di awal trailer', () => {
  assert.ok(+h.match(/const YT_COVER=(\d+)/)[1] >= 4200);
  // halaman judul, Klip, dan pratinjau memakai jeda yang sama; Klip juga saat mengulang
  assert.match(h, /dtrShow\(\);dtrLoud\(\)\}\},YT_COVER\)/);
  assert.match(h, /on\?\.\(\)\}\},YT_COVER\)/);
  assert.equal(h.match(/clCover\(d\);clCmd\('seekTo'/g).length, 2);
});

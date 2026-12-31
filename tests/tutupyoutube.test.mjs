import {test} from 'node:test';
import assert from 'node:assert/strict';
import {html} from './_util.mjs';
const h = html();

test('tombol jeda dan judul YouTube tidak terlihat di awal trailer', () => {
  assert.ok(+h.match(/const YT_COVER=(\d+)/)[1] >= 4200);
  // halaman judul dan pratinjau memakai jeda yang sama
  assert.match(h, /dtrShow\(\);dtrLoud\(\)\}\},YT_COVER\)/);
  assert.match(h, /on\?\.\(\)\}\},YT_COVER\)/);
});
test('Klip: gambar video tampil bersamaan dengan suaranya, tidak ditahan', () => {
  assert.match(h, /if\(st===1&&!d\.go\)\{d\.go=1;d\.el\.classList\.add\('ytok'\);/);
  assert.doesNotMatch(h, /clCover/);
});

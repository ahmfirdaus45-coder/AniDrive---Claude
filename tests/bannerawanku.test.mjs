// Spanduk Klip & sorotan beranda memakai gambar di folder BANNER Awanku Drive (boleh di luar folder AniDrive).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, bannerOf } from '../tgsrc/awkindex.mjs';
import { html, read } from './_util.mjs';

const cap = (meta) => `${meta.k === 'd' ? '📁 ' : ''}${meta.n}\n\n#awkdrive ${JSON.stringify(meta)}`;
let mid = 500;
const msg = (meta, doc) => ({ msgId: mid--, text: cap(meta), ...(doc || {}) });

function items(extra = []) {
  return buildIndex([
    ...extra,
    msg({ id: 'b2', k: 'f', n: 'b2.png', p: 'BN', m: 'image/png' }, { size: 20, mime: 'image/png' }),
    msg({ id: 'b10', k: 'f', n: 'b10.jpg', p: 'BN' }, { size: 30, mime: 'application/octet-stream' }),
    msg({ id: 'b1', k: 'f', n: 'b1.jpg', p: 'BN', m: 'image/jpeg' }, { size: 10, mime: 'image/jpeg' }),
    msg({ id: 'vid', k: 'f', n: 'trailer.mp4', p: 'BN', m: 'video/mp4' }, { size: 10, mime: 'video/mp4' }),
    msg({ id: 'gone', k: 'f', n: 'lama.jpg', p: 'BN', m: 'image/jpeg', t: true }, { size: 10, mime: 'image/jpeg' }),
    msg({ id: 'BN', k: 'd', n: 'BANNER', p: 'root' }),
    msg({ id: 'ad', k: 'd', n: 'AniDrive', p: 'root' }),
  ]);
}

test('folder BANNER di Drive Saya terbaca: hanya gambar, urut nama, tanpa sampah', () => {
  const b = bannerOf(items(), 'ad');
  assert.equal(b.f, 'BN');
  assert.deepEqual(b.items.map((x) => x.id), ['b1', 'b2', 'b10']);
  assert.deepEqual(b.items[0].g, [b.items[0].g[0]]);
  assert.equal(b.items[0].m, 'image/jpeg');
});

test('folder Banner di dalam AniDrive didahulukan; folder di sampah diabaikan; tanpa folder -> null', () => {
  const b = bannerOf(items([
    msg({ id: 'x1', k: 'f', n: 'x.jpg', p: 'BN2', m: 'image/jpeg' }, { size: 5, mime: 'image/jpeg' }),
    msg({ id: 'BN2', k: 'd', n: 'Banner', p: 'ad' }),
    msg({ id: 'BN3', k: 'd', n: 'banners', p: 'root', t: true }),
  ]), 'ad');
  assert.equal(b.f, 'BN2');
  assert.equal(bannerOf(buildIndex([msg({ id: 'ad2', k: 'd', n: 'AniDrive', p: 'root' })]), 'ad2'), null);
});

test('halaman memakai banner Awanku sebelum banner Google, worker baru ?v=21', () => {
  const h = html();
  assert.match(h, /if\(aw&&!bnF&&AWK\?\.bn\?\.length\)BN=AWK\.bn\.slice\(\);else if\(bnF\|\|!aw\|\|token\)BN=/);
  assert.match(h, /if\(x\.banner\)\{awBn=x\.banner\.f;/);
  assert.match(h, /if\(isAwk\(\)&&awBn\)known\.add\('awk_'\+awBn\)/);
  assert.match(h, /new Worker\('\/tg-worker\.js\?v=21'\)/);
  assert.match(read('tgsrc/worker.js'), /return \{ root: \{ id: root\.id, n: root\.meta\.n \}, items: list, pts: p, n, data, banner \}/);
  assert.match(read('tg-worker.js'), /banner/);
});

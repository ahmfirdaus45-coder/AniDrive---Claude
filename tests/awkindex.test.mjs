// Daftar folder AniDrive dari pesan channel Awanku Drive (tgsrc/awkindex.mjs, dipakai tg-worker.js),
// dan pemetaannya ke bentuk file Drive yang dipakai scan().
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildIndex, findRoot, subtree, parseMeta, dataOf, relChange } from '../tgsrc/awkindex.mjs';
import { html, extractConst } from './_util.mjs';

const cap = (meta) => `${meta.k === 'd' ? '📁 ' : ''}${meta.n}\n\n#awkdrive ${JSON.stringify(meta)}`;
let mid = 1000;
const msg = (meta, doc) => ({ msgId: mid--, text: cap(meta), ...(doc || {}) });
// urutan seperti iterMessages: terbaru dulu
function channel() {
  return [
    msg({ id: 'ep2b', k: 'f', i: 1, c: 2, n: 'Ep 02.mkv' }, { size: 500, mime: 'video/x-matroska' }),
    msg({ id: 'ep2b', k: 'f', i: 0, c: 2, n: 'Ep 02.mkv', p: 'frieren', m: 'video/x-matroska', cr: 5 }, { size: 1000, mime: 'video/x-matroska', th: true, dur: 1440 }),
    msg({ id: 'ep1', k: 'f', n: 'Ep 01.mp4', p: 'frieren', m: 'video/mp4', cr: 4 }, { size: 900, mime: 'video/mp4', th: true }),
    msg({ id: 'ep1', k: 'f', n: 'Ep 01.mp4', p: 'frieren', m: 'video/mp4', cr: 4 }, { size: 900, mime: 'video/mp4' }), // bagian kembar (lebih lama)
    msg({ id: 'cov', k: 'f', n: 'cover.jpg', p: 'frieren' }, { size: 50, mime: 'image/jpeg' }),
    msg({ id: 'half', k: 'f', i: 0, c: 3, n: 'Belum selesai.mkv', p: 'frieren' }, { size: 10 }),
    msg({ id: 'old', k: 'f', n: 'Ep 01 lama.mp4', p: 'frieren', vh: 1 }, { size: 9 }),
    msg({ id: 'trash', k: 'f', n: 'Dibuang.mp4', p: 'frieren', t: true }, { size: 9 }),
    msg({ id: 'binf', k: 'd', n: 'Bekas', p: 'anime', t: true }),
    msg({ id: 'inbin', k: 'f', n: 'Di folder sampah.mp4', p: 'binf' }, { size: 9 }),
    msg({ id: 'frieren', k: 'd', n: 'Frieren', p: 'anime', cr: 3 }),
    msg({ id: 'anime', k: 'd', n: 'Anime', p: 'root2', cr: 2 }),
    msg({ id: 'root2', k: 'd', n: 'AniDrive', p: 'root', cr: 1 }),
    msg({ id: 'deep', k: 'd', n: 'anidrive', p: 'anime', cr: 1 }), // folder bernama sama tapi bukan di Drive Saya
    msg({ id: 'other', k: 'f', n: 'Foto.jpg', p: 'galeri' }, { size: 9 }),
    msg({ id: 'galeri', k: 'd', n: 'Galeri', p: 'root' }),
    { msgId: 1, text: 'catatan biasa tanpa tanda' },
  ];
}

test('parseMeta: tanda #awkdrive sesudah baris kosong', () => {
  assert.deepEqual(parseMeta(cap({ id: 'a', k: 'd', n: 'X' })), { id: 'a', k: 'd', n: 'X' });
  assert.equal(parseMeta('halo'), null);
  assert.equal(parseMeta('x\n\n#awkdrive {rusak'), null);
});

test('root: folder AniDrive di Drive Saya didahulukan', () => {
  assert.equal(findRoot(buildIndex(channel())).id, 'root2');
  assert.equal(findRoot(buildIndex(channel().filter(m => !m.text.includes('"root2"')))).id, 'deep');
  assert.equal(findRoot(buildIndex([])), null);
});

test('isi AniDrive: bagian file digabung, yang di sampah/versi lama/belum lengkap/di luar folder tidak ikut', () => {
  const items = buildIndex(channel());
  const list = subtree(items, 'root2');
  const ids = list.map(x => x.id).sort();
  assert.deepEqual(ids, ['anime', 'cov', 'deep', 'ep1', 'ep2b', 'frieren']);
  const ep2 = list.find(x => x.id === 'ep2b');
  assert.equal(ep2.s, 1500);
  assert.equal(ep2.g.length, 2);
  assert.equal(ep2.p, 'frieren');
  assert.equal(ep2.th, 1);
  assert.equal(ep2.d, 1440);
  const ep1 = list.find(x => x.id === 'ep1');
  assert.equal(ep1.g[0], items.get('ep1').parts[0].msgId);
  assert.equal(ep1.s, 900);
  assert.equal(list.find(x => x.id === 'anime').p, 'root2');
});

function page() {
  const src = html();
  const ctx = {};
  vm.createContext(ctx);
  for (const n of ['AWK_MIME', 'awkMime', 'awkIso']) vm.runInContext(extractConst(src, n).replace(/^const /, 'var '), ctx);
  for (const n of ['awkF', 'idMap']) vm.runInContext(extractConst(src, n), ctx);
  return ctx;
}

test('item Awanku -> bentuk file Drive: awalan awk_, folder, gambar kecil dan durasi', () => {
  const { awkF } = page();
  const f = awkF({ id: 'ep1', k: 'f', n: 'Ep 01.mp4', p: 'x', m: 'video/mp4', s: 900, c: 0, e: 0, th: 1, d: 60, g: [5] });
  assert.equal(f.id, 'awk_ep1');
  assert.equal(f.size, '900');
  assert.equal(f.thumbnailLink, '/drive/awk_ep1?th=1');
  assert.equal(f.videoMediaMetadata.durationMillis, '60000');
  assert.equal(awkF({ id: 'd', k: 'd', n: 'Anime' }).mimeType, 'application/vnd.google-apps.folder');
  // jenis kosong ditebak dari nama supaya subtitel/info/sampul tetap dikenali
  assert.equal(awkF({ id: 'c', k: 'f', n: 'cover.jpg', m: '' }).mimeType, 'image/jpeg');
  assert.equal(awkF({ id: 'c', k: 'f', n: 'cover.jpg', m: 'image/jpeg', th: 1 }).thumbnailLink, undefined);
});

test('pindah sumber: id lama dipetakan lewat kategori + judul + nama file', () => {
  const { idMap } = page();
  const old = [{ id: 'G1', cat: 'Anime', fn: 'Frieren', eps: [{ id: 'g1', name: 'Ep 01', sz: 9 }, { id: 'g2', name: 'Ep 02', sz: 9 }] },
    { id: 'G2', cat: 'Anime', fn: 'Hilang', eps: [{ id: 'g3', name: 'Ep 01' }] }, { id: 'Y', yt: 1, eps: [] }];
  const neu = [{ id: 'awk_s', cat: 'Anime', fn: 'frieren', eps: [{ id: 'awk_a', name: 'Ep 01', sz: 9 }, { id: 'awk_b', name: 'ep 02', sz: 9 }] }];
  assert.deepEqual({ ...idMap(old, neu) }, { G1: 'awk_s', g1: 'awk_a', g2: 'awk_b' });
});

test('folder AniDrive Data: riwayat terbaru dan thumbnail per episode, tidak tercampur dengan folder AniDrive', () => {
  const ch = [
    msg({ id: 's2', k: 'f', n: 'anidrive-state.json', p: 'dat', e: 9 }, { size: 20 }),
    msg({ id: 's1', k: 'f', n: 'anidrive-state.json', p: 'dat', e: 5 }, { size: 10 }),
    msg({ id: 't1', k: 'f', n: 'thumb-awk_ep1.jpg', p: 'dat' }, { size: 3 }),
    msg({ id: 'x', k: 'f', n: 'lain.txt', p: 'dat' }, { size: 3 }),
    msg({ id: 'dat', k: 'd', n: 'AniDrive Data', p: 'root' }),
    ...channel(),
  ];
  const items = buildIndex(ch);
  assert.equal(findRoot(items).id, 'root2');
  const d = dataOf(items);
  assert.equal(d.f, 'dat');
  assert.equal(d.st.id, 's2');
  assert.deepEqual(Object.keys(d.th), ['awk_ep1']);
  assert.equal(dataOf(buildIndex(channel())), null);
});

// Cek perubahan murah: unggahan lain di Awanku Drive (pindahan dari Google, foto HP) tidak memicu baca ulang seluruh channel
test('relChange: hanya item/folder AniDrive yang dikenal yang dihitung', () => {
  const ids = new Set(['root', 'catA', 'ser1', 'ep1']);
  const o = { dataF: 'data', ids };
  assert.equal(relChange({ id: 'x9', k: 'f', p: 'aplikasi', n: 'setup.exe' }, o), false, 'file di folder lain');
  assert.equal(relChange({ id: 'x8', k: 'd', p: 'root', n: 'Foto' }, o), true, 'folder baru di root AniDrive');
  assert.equal(relChange({ id: 'ep9', k: 'f', p: 'ser1', n: 'Ep 09.mkv' }, o), true, 'episode baru di folder judul');
  assert.equal(relChange({ id: 'ep1', k: 'f', p: 'sampah', n: 'Ep 01.mkv', t: true }, o), true, 'episode dipindah/dibuang');
  assert.equal(relChange({ id: 'th1', k: 'f', p: 'data', n: 'thumb-ep1.jpg' }, o), false, 'thumbnail AniDrive sendiri');
  assert.equal(relChange({ id: 'nw', k: 'd', p: 'root', n: 'AniDrive' }, { dataF: 'data', ids: new Set(['zz']) }), true, 'folder AniDrive baru');
  assert.equal(relChange(null, o), false);
  assert.equal(relChange({ id: 'x9', k: 'f', p: 'lain' }, { dataF: 'data', ids: null }), true, 'tanpa daftar: perilaku lama');
  assert.equal(relChange({ id: 'x9', k: 'f', p: 'data' }, { dataF: 'data', ids: null }), false);
});

test('drvChanged mengirim id yang dikenal (tanpa awk_) dan id pesannya ke worker', async () => {
  const src = html();
  const i = src.indexOf('async function drvChanged(');
  const code = src.slice(i, src.indexOf('\n// dipakai saat buka app', i));
  const calls = [];
  const env = {
    cFD: ['awk_root', 'awk_catA'], SA: [{ id: 'awk_ser1', cover: 'awk_cov', eps: [{ id: 'awk_ep1', subs: [{ id: 'awk_sub1' }] }] }], BN: [],
    isAwk: () => true, isAwkId: (id) => /^awk_/.test(id), tgStart: async () => 'ok', ld: () => ({ f: 'data' }), sv: () => {},
    AWM: { awk_ep1: { g: [11, 12] }, awk_cov: { g: [13] } }, awPts: 5, awBn: '',
    tgCall: async (...a) => { calls.push(a); return { changed: false, pts: 7 }; },
  };
  const f = new Function(...Object.keys(env), code + '\nreturn drvChanged;')(...Object.values(env));
  assert.equal(await f(), false);
  const [name, pts, dataF, ids, mids] = calls[0];
  assert.equal(name, 'changed');
  assert.equal(pts, 5);
  assert.equal(dataF, 'data');
  assert.deepEqual(new Set(ids), new Set(['root', 'catA', 'ser1', 'cov', 'ep1', 'sub1']));
  assert.deepEqual(new Set(mids), new Set([11, 12, 13]));
});

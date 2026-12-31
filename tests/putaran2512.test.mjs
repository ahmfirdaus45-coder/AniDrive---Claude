// Putaran cek 25 Des 07.21 WIB: unduhan judul tersembunyi mode aman, bilah pemutar di layar lebar, pendengar yang tertinggal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const H = html();

// dlsHtml dijalankan dengan pengganti kecil untuk fungsi tampilan; S = sesudah mode aman, SA = semua judul
function dls(offl, S, SA) {
  const code = ['epById', 'epByIdA', 'epVer', 'asAll', 'dlsHtml'].map(n => extractConst(H, n)).join('\n') + '\nreturn dlsHtml();';
  const f = new Function('offl', 'S', 'SA', 'ld', 'dcur', 'DQ', 'fmtB', 'ring', 'esc', 'DLOK', 'epLb', 'PI', 'posterSrc', 'isAsmr', 'isMus', 'acImg', 'imgTag', 'dlOpen', code);
  return f(offl, S, SA, (k, d) => d, null, [], b => b + 'B', () => '', x => String(x), '', e => e.name, {}, () => '', () => false, () => false, () => '', () => '', '');
}
const A = { id: 'a', title: 'Anime A', cat: 'Anime', eps: [{ id: 'a1', name: 'Ep 1', subs: [] }] };
const R = { id: 'r', title: 'ASMR R', cat: 'ASMR', eps: [{ id: 'r1', name: 'Trek 1', subs: [] }] };

test('unduhan judul yang disembunyikan mode aman tidak dianggap "sudah tidak ada di Drive"', () => {
  const out = dls({ a1: 2000, r1: 1000, gone: 500 }, [A], [A, R]);
  assert.match(out, /Anime A/);
  assert.doesNotMatch(out, /ASMR R/, 'judul tersembunyi tetap tidak tampil saat mode aman');
  const lost = out.match(/Sudah tidak ada di Drive<\/b><small>(\d+) episode/);
  assert.ok(lost, 'file yang benar-benar hilang tetap bisa dihapus');
  assert.equal(lost[1], '1', 'hanya file yang hilang, unduhan ASMR tersembunyi tidak ikut dihitung');
});

test('hapus "yang sudah tidak ada di Drive", isi subtitel offline, dan hapus subtitel unduhan memakai semua judul (SA)', () => {
  assert.match(H, /const ids=lost\?Object\.keys\(offl\)\.filter\(id=>!epByIdA\(id\)\[0\]&&!epVer\(id\)\[0\]\)/);
  assert.match(H, /for\(const id of Object\.keys\(offl\)\)await offSubs\(epByIdA\(id\)\[1\],c\)/);
  assert.match(H, /for\(const x of epByIdA\(id\)\[1\]\?\.subs\|\|\[\]\)await c\.delete/);
});

test('layar lebar: kotak video tidak lebih tinggi dari layar dikurangi pita atas, jadi baris tombol kelihatan', () => {
  assert.match(H, /\.player:not\(\.land\) \.vbox\{max-height:calc\(100vh - 48px - var\(--st\)\);max-height:calc\(100dvh - 48px - var\(--st\)\)\}/);
  // HP miring (tanpa pita atas) tetap setinggi layar
  assert.match(H, /@media \(orientation:landscape\) and \(max-height:600px\)\{\.player:not\(\.land\) \.vbox\{max-height:100vh;max-height:100dvh\}\}/);
});

test('trailer: pendengar pesan YouTube dibuang sesudah iframe dilepas walau YouTube tak pernah menjawab', () => {
  const fn = H.slice(H.indexOf('function trlFrame('), H.indexOf('const YT_COVER='));
  assert.match(fn, /if\(!f\.isConnected\)\{if\(api\|\|con\|\|Date\.now\(\)-born>15e3\)removeEventListener\('message',msg\);return\}/);
  assert.match(fn, /f\.addEventListener\('load',\(\)=>\{con=1;/);
});

test('efek tekan: pendengar pointerup/pointercancel dilepas bersama lewat AbortController', () => {
  assert.match(H, /const ac=new AbortController\(\),up=\(\)=>\{ac\.abort\(\);/);
  assert.match(H, /addEventListener\('pointercancel',\(\)=>ac\.abort\(\),\{capture:true,signal:ac\.signal\}\)/);
  assert.doesNotMatch(H, /addEventListener\('pointercancel',\(\)=>removeEventListener\('pointerup',up,true\),\{once:true/);
});

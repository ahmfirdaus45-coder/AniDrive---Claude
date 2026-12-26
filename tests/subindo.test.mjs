// Subtitel Indonesia didahulukan (25 Des, Iyos: "Yg sub bahasa Indonesia nya masih belum dikeluarkan").
// - File subtitel Indonesia dikenali dari kata di namanya seperti di Awanku Drive (src/subs.js langOf):
//   .id / .ind / .indo / .indonesia / .indonesian / .bahasa, juga di tengah ("Ep 01.id.forced.srt").
//   Dulu hanya label persis "ID"/"IND"/"INDO"/"INDONESIA", jadi "Ep 01.Indonesian.srt" dilewati dan subtitel
//   Inggris yang diputar (atau diterjemahkan ulang di HP).
// - Trek Indonesia bawaan MKV mengalahkan subtitel terpisah bahasa asing yang dipilih otomatis. Dulu subtitel
//   Inggris terpisah dipilih duluan dan trek Indonesia di dalam video tidak pernah dinyalakan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst, load } from './_util.mjs';

const L = load(['mkIsId', 'isIdLab', 'mkIdHas', 'base', 'subsFor']);

test('label subtitel Indonesia dikenali seperti di Awanku Drive', () => {
  for (const l of ['ID', 'Id', 'IND', 'Indo', 'Indonesia', 'Indonesian', 'Id.forced', 'Bahasa Indonesia', 'id-ID', 'IN', 'Sub Indo'])
    assert.equal(L.isIdLab(l), true, l);
  for (const l of ['ENG', 'English', 'Subtitel', 'Bahasa Melayu', 'Signs in English', 'Jpn', '', null])
    assert.equal(L.isIdLab(l), false, String(l));
});

test('nama file hasil Awanku Drive (".id.srt"/".id.ass") dan variasi lain terpasang di video yang benar', () => {
  const names = ['[Sub] Judul - 01 (1080p).id.ass', '[Sub] Judul - 01 (1080p).eng.srt', '[Sub] Judul - 01 (1080p).Indonesian.srt', '[Sub] Judul - 010 (1080p).id.srt'];
  const r = L.subsFor({ name: '[Sub] Judul - 01 (1080p).mkv' }, names.map((name, i) => ({ id: 's' + i, name })));
  assert.deepEqual(r.map(x => x.id), ['s0', 's1', 's2']);
  assert.deepEqual(r.map(x => L.isIdLab(x.label)), [true, false, true]);
});

test('trek bawaan MKV: Indonesia dari bahasa atau namanya, bukan Melayu atau subtitel gambar', () => {
  assert.equal(L.mkIsId({ l: 'ind', nm: '' }), true);
  assert.equal(L.mkIsId({ l: 'und', nm: 'Bahasa' }), true);
  assert.equal(L.mkIsId({ l: 'may', nm: 'Bahasa Melayu' }), false);
  assert.equal(L.mkIdHas({ tr: [{ n: 2, t: 'ass', l: 'eng' }, { n: 3, t: 'img', l: 'ind' }] }), false);
  assert.equal(L.mkIdHas({ tr: [{ n: 2, t: 'ass', l: 'eng' }, { n: 3, t: 'srt', l: 'ind' }] }), true);
  assert.equal(L.mkIdHas(null), false);
});

// mkAuto dijalankan dengan keadaan pemutar tiruan
function auto(st) {
  const src = html();
  const code = ['mkIsId', 'mkIdHas', 'mkPick', 'mkAuto'].map(n => extractConst(src, n)).join('\n');
  const used = [];
  const f = new Function('S', 'used', `let {MK,subOn,subCur,subAutoX,subTrPref}=S;const mkUse=(n,tr)=>used.push([n,tr]);\n${code}\nmkAuto();`);
  f(st, used);
  return used;
}
const MKV_ID = { tr: [{ n: 2, t: 'ass', l: 'eng', df: 1 }, { n: 3, t: 'ass', l: 'ind' }] };
const MKV_EN = { tr: [{ n: 2, t: 'ass', l: 'eng', df: 1 }] };

test('subtitel Inggris terpisah yang dipilih otomatis diganti trek Indonesia bawaan MKV', () => {
  assert.deepEqual(auto({ MK: { meta: MKV_ID, tr: 0 }, subOn: 1, subCur: 'x', subAutoX: 1, subTrPref: 1 }), [[3, 1]]);
  // file .ass terpisah di MKV memakai lapisan MKV (tr -1): tetap diganti
  assert.deepEqual(auto({ MK: { meta: MKV_ID, tr: -1 }, subOn: 1, subCur: 'x', subAutoX: 1, subTrPref: 0 }), [[3, 0]]);
});

test('pilihan sendiri, subtitel Indonesia terpisah, atau MKV tanpa trek Indonesia tidak diganti', () => {
  assert.deepEqual(auto({ MK: { meta: MKV_ID, tr: 0 }, subOn: 1, subCur: 'x', subAutoX: 0, subTrPref: 1 }), []);
  assert.deepEqual(auto({ MK: { meta: MKV_EN, tr: 0 }, subOn: 1, subCur: 'x', subAutoX: 1, subTrPref: 1 }), []);
  assert.deepEqual(auto({ MK: { meta: MKV_ID, tr: 2 }, subOn: 1, subCur: 'x', subAutoX: 1, subTrPref: 1 }), []);
  assert.deepEqual(auto({ MK: { meta: MKV_ID, tr: 0 }, subOn: 0, subCur: null, subAutoX: 0, subTrPref: 1 }), []);
  // tanpa subtitel terpisah: tetap seperti dulu, trek Indonesia bawaan dipilih
  assert.deepEqual(auto({ MK: { meta: MKV_ID, tr: 0 }, subOn: 1, subCur: null, subAutoX: 0, subTrPref: 1 }), [[3, 1]]);
});

test('saat mulai putar: file Indonesia didahulukan, file asing dilewati kalau MKV sudah diketahui punya trek Indonesia', () => {
  const src = html();
  assert.match(src, /const iu=e\.subs\.findIndex\(x=>isIdLab\(x\.label\)\);if\(iu>=0\)loadSub\(e\.subs\[iu\]\);else if\(!mkIdHas\(mkMeta\[e\.id\]\)\)\{const h=e\.subs\.find\(x=>isHsLab\(x\.label\)\);loadSub\(h\|\|e\.subs\[0\],h\?0:subTrPref\);subAutoX=1\}/);
  // pilihan manual & ganti episode lewat clearSubs: penanda "dipilih otomatis" hilang
  assert.match(src, /function clearSubs\(\)\{subAutoX=0;/);
  // tombol "→ Indonesia" tidak muncul untuk subtitel yang sudah Indonesia
  assert.match(src, /\(isIdLab\(x\.label\)\|\|isHsLab\(x\.label\)\?'':`<button class="opt\$\{subCur===x\.id&&subTr/);
  assert.doesNotMatch(src, /indo\|indonesia\)\$\/i\.test\(x\.label\)/);
});

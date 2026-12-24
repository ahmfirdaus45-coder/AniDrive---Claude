// Putaran cek 24 Des 15.21 WIB: subtitel lepas di season "Part", pengingat tayang, sinopsis, resolusi super, fokus tombol suara trailer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const X = load(['VIDEXT', 'AUDEXT', 'SUBEXT', 'SEN', 'SEO', 'SEW', 'SER', 'SEP', 'SEF', 'SEV', 'EXS', 'seOf', 'epNum', 'seMark', 'ssNames', 'loneEp']);
// sama seperti mkSeriesF: ekstensi dibuang, nomor & season dibaca, lalu ssNames merapikan season/Part
const eps = names => {
  const E = names.map((nm, i) => { const name = nm.replace(X.VIDEXT, '').trim(); return { id: 'v' + i, name, n: X.epNum(nm), ...X.seOf(nm) }; });
  X.ssNames(E, new Set()); return E;
};
const H = html();

test('subtitel lepas "Season 3 Part 2 - 01" masuk ke episode Part 2, bukan Part 1', () => {
  const E = eps(['J Season 3 - 01.mkv', 'J Season 3 - 02.mkv', 'J Season 3 Part 2 - 01.mkv', 'J Season 3 Part 2 - 02.mkv']);
  assert.equal(E[2].n, 3, 'nomor Part 2 diteruskan (dasar tes)');
  assert.equal(X.loneEp(E, 'J Season 3 Part 2 - 01 indo.srt')?.id, 'v2');
  assert.equal(X.loneEp(E, 'J Season 3 - 02 indo.srt')?.id, 'v1');
});

test('subtitel lepas di judul yang season-nya dari "Part" saja', () => {
  const E = eps(['Judul Part 1 - 01.mkv', 'Judul Part 1 - 02.mkv', 'Judul Part 2 - 01.mkv', 'Judul Part 2 - 02.mkv']);
  assert.equal(X.loneEp(E, 'Judul Part 2 - 01 (eng).ass')?.id, 'v2');
  assert.equal(X.loneEp(E, 'Judul Part 1 - 02 (eng).ass')?.id, 'v1');
});

test('subtitel lepas biasa tetap cocok lewat nomor', () => {
  const E = eps(['[Grup] Judul - 01 [1080p].mkv', '[Grup] Judul - 02 [1080p].mkv']);
  assert.equal(X.loneEp(E, 'Judul_02.eng.srt')?.id, 'v1');
  assert.equal(X.loneEp(E, 'eng.ass'), null);
});

const remCheck = H.slice(H.indexOf('async function remCheck'), H.indexOf('setInterval(remCheck'));
test('pengingat ditandai terkirim hanya kalau kabarnya muncul', () => {
  assert.match(remCheck, /let ok=0/);
  assert.match(remCheck, /if\(ok&&REM\[x\.id\]\)\{REM\[x\.id\]\.last=x\.t/);
  assert.doesNotMatch(remCheck, /\{REM\[x\.id\]\.last=x\.t;sv\('lk2_rem',REM\);const t=/, 'dulu ditandai sebelum dikabari');
  assert.match(H, /Notifikasi browser belum diizinkan, jadi kabarnya muncul saat AniDrive dibuka/);
});

test('tugas latar Android tidak menunggu jadwal AniList lebih dari 20 detik', () => {
  assert.match(H, /await Promise\.race\(\[remCheck\(\),new Promise\(r=>setTimeout\(r,20000\)\)\]\)\}catch\(x\)\{\}natPost\(\{t:'bgdone'\}\)/);
});

test('sinopsis yang hasilnya sama tetap disimpan (tidak diterjemahkan ulang tiap judul dibuka)', () => {
  const f = H.slice(H.indexOf('async function synTr'), H.indexOf('async function synTr') + 600);
  assert.match(f, /if\(!t\)return;SYN\[k\]=/);
  assert.doesNotMatch(f, /t===alOf\(s\)\.d\.trim\(\)\)return/);
});

test('resolusi super: video yang sudah tajam dicek ulang berkala, bukan tiap gambar', () => {
  const f = H.slice(H.indexOf('function srFrame'), H.indexOf('function srArm'));
  assert.match(f, /if\(!sz\)\{[^}]*SR\.w8=setTimeout\(srArm,1500\);return\}/);
  assert.doesNotMatch(f, /if\(!sz\)\{srHide\(\);srArm\(\);return\}/);
});

test('tombol suara trailer kelihatan saat difokus lewat keyboard', () => {
  assert.match(H, /\.art\.trl \.dtrs\.sh,\.art\.trl \.dtrs:focus-visible\{opacity:1;pointer-events:auto\}/);
});

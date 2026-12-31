// Folder season di dalam folder judul (Iyos 23 Des): "Season 2", "S3", "OVA" ikut dibaca dan jadi daftar season.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const pick = (re) => { const m = re.exec(html); assert.ok(m, 'tidak ketemu ' + re); return m[0]; };
const src = [/const SSDIR=[^\n]*/, /function ssPlan\(names\)\{[^\n]*\n[^\n]*/, /async function withSeasons\(k,ch\)\{[\s\S]*?(?=\nconst mkSeriesF)/].map(pick).join('\n');
const env = new Function('seMark', 'VIDEXT', 'EXS', 'seOf', 'isMedF', 'SUBEXT', src + '\nreturn {ssPlan,withSeasons};')(
  () => ({}), /\.mkv$/i, 99,
  (n) => { const m = n.match(/\bS(\d{1,2})\s*[._ -]?\s*E(\d{1,3})\b/i); return m ? { ss: +m[1], n: +m[2] } : {}; },
  (x) => x.mimeType.startsWith('video/'),
  /\.(srt|vtt|ass|ssa)\s*$/i,
);
const D = 'application/vnd.google-apps.folder';
const v = (id, name) => ({ id, name, mimeType: 'video/x-matroska' });

test('ssPlan: nomor dari nama folder, label sisa nama, OVA -> Ekstra, tanpa nomor -> berikutnya', () => {
  const p = env.ssPlan(['Season 2 - Shibuya Arc', 'Season 1', 'OVA', 'Movie Arc', '3rd Season', 'S04']);
  const by = Object.fromEntries(p.map((x) => [x.n, x]));
  assert.equal(by['Season 1'].v, 1);
  assert.equal(by['Season 2 - Shibuya Arc'].v, 2);
  assert.equal(by['Season 2 - Shibuya Arc'].lab, 'Shibuya Arc');
  assert.equal(by['3rd Season'].v, 3);
  assert.equal(by['S04'].v, 4);
  assert.equal(by['OVA'].v, 99);
  assert.equal(by['Movie Arc'].v, 5);
  assert.equal(by['Movie Arc'].lab, 'Movie Arc');
});

test('withSeasons: episode di subfolder ikut, file langsung di folder judul jadi season 1', async () => {
  const kids = { s2: [v('e21', 'Ep 01.mkv'), v('e22', 'Ep 02.mkv'), { id: 'x', name: 'Ep 01.srt', mimeType: 'text/plain' }], ex: [v('o1', 'OVA 1.mkv')], img: [{ id: 'i', name: 'a.jpg', mimeType: 'image/jpeg' }] };
  const k = [v('e1', 'Ep 01.mkv'), { id: 's2', name: 'Season 2', mimeType: D }, { id: 'ex', name: 'OVA', mimeType: D }, { id: 'img', name: 'Gambar', mimeType: D }, { id: 'bn', name: 'Banner', mimeType: D }];
  const r = await env.withSeasons(k, async (id) => kids[id] || []);
  const ss = Object.fromEntries(r.k.filter((x) => x._ss != null).map((x) => [x.id, x._ss]));
  assert.deepEqual(ss, { e1: 1, e21: 2, e22: 2, o1: 99 });
  assert.ok(r.k.some((x) => x.id === 'x'), 'subtitel di folder season ikut');
  assert.ok(!r.k.some((x) => x.mimeType === D), 'folder tidak ikut jadi episode');
});

test('withSeasons: judul tanpa subfolder tidak berubah', async () => {
  const k = [v('a', 'S01E01.mkv'), v('b', 'S01E02.mkv')];
  const r = await env.withSeasons(k, async () => []);
  assert.equal(r.k, k);
});

test('scan memakai mkSeriesF untuk judul (bukan ASMR), dan ada tombol Segarkan katalog', () => {
  assert.equal((html.match(/mkSeriesF\(t,await ch\(t\.id\),cat,ch\)/g) || []).length, 2);
  assert.match(html, /return\[await mkSeriesF\(f,k,'',ch\)\]/);
  assert.match(html, /mkAsmr\(t,await ch\(t\.id\),cat,ch\)/); // ASMR: subfolder dibaca, tapi bukan sebagai season
  assert.match(html, /tile\('tocat',/);
  assert.match(html, /\$\('tocat'\)\.onclick=catRefresh/);
});

test('ganti nama folder/file sesudah info.txt: nama baru menang atas "Judul:"/"Ep N:"', async () => {
  const src = pick(/async function loadInfo\(s\)\{[\s\S]*?\n[^\n]*\n[^\n]*\n[^\n]*s\.infoText=t\.slice\(0,1200\)\}catch\(e\)\{\}\}/);
  const run = async (RNM, RNM0, s) => {
    const f = new Function('RNM', 'RNM0', 'rnmSave', 'api', 'txtDec', src + '\nreturn loadInfo;')(RNM, RNM0, () => {}, null, null);
    await f(s);
    return s;
  };
  const mk = (fn, epn) => ({ id: 'a', fn, title: fn, info: 'i', infoMod: 'm1', infoText: '', infoRaw: 'Judul: Info Title\nEp 1: Info Ep', eps: [{ id: 'e1', n: 1, name: epn }] });
  const R = {};
  // pertama kali: nama sekarang dicatat, info.txt dipakai
  let s = await run(R, {}, mk('Folder Lama', 'File Lama'));
  assert.equal(s.title, 'Info Title');
  assert.equal(s.eps[0].name, 'Info Ep');
  // folder & file diganti namanya: nama baru dipakai
  s = await run(R, {}, mk('Folder Baru', 'File Baru'));
  assert.equal(s.title, 'Folder Baru');
  assert.equal(s.eps[0].name, 'File Baru');
  // info.txt diubah lagi: info.txt dipakai lagi
  const s2 = mk('Folder Baru', 'File Baru');
  s2.infoMod = 'm2';
  s = await run(R, {}, s2);
  assert.equal(s.title, 'Info Title');
  // sudah diganti sebelum fitur ini: dibandingkan dengan nama di katalog tersimpan
  s = await run({}, { a: 'Nama Di Cache' }, mk('Nama Sekarang', 'x'));
  assert.equal(s.title, 'Nama Sekarang');
});

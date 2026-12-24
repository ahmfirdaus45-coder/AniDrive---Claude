// Season dibaca dari nama file walau semua episode masih satu folder, dan nama/nomor episode yang tampil dirapikan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';
const X = load(['VIDEXT', 'AUDEXT', 'SEN', 'SEO', 'SEW', 'SER', 'SEP', 'SEF', 'SEV', 'EXS', 'EPJ', 'seOf', 'epNum', 'seMark', 'ssNames', 'epTail', 'epNames']);
const run = (names, fixed = {}) => {
  const eps = names.map((name, i) => ({ id: 'v' + i, name, n: X.epNum(name), ...X.seOf(name), ...(name in fixed ? { ss: fixed[name] } : {}) }));
  const o = X.ssNames(eps, new Set(eps.filter(e => e.name in fixed).map(e => e.id)));
  const nm = X.epNames({ eps });
  return { ...o, eps, ss: eps.map(e => e.ss), n: eps.map(e => e.n), nm: eps.map(e => nm.get(e).nm), no: eps.map(e => String(nm.get(e).no)) };
};
const two = f => [f(1, '01'), f(1, '02'), f(2, '01'), f(2, '02')];
const FORMS = {
  'S1': (s, n) => `[Grup] Judul S${s} - ${n} [1080p]`, 'S01': (s, n) => `Judul S0${s} ${n}`, 's-1': (s, n) => `Judul s-${s} - ${n}`, 'S 1': (s, n) => `Judul S ${s} - ${n}`,
  'Season 1': (s, n) => `Judul Season ${s} - ${n}`, 'season-1': (s, n) => `judul season-${s} ep ${n}`, 'Season_1': (s, n) => `Judul_Season_${s}_-_${n}`, '(Season 1)': (s, n) => `Judul (Season ${s}) - ${n}`,
  'Musim 1': (s, n) => `Judul Musim ${s} Episode ${n}`, '1st Season': (s, n) => `Judul ${s}${s < 2 ? 'st' : 'nd'} Season - ${n}`, '[S1]': (s, n) => `Judul [S${s}][${n}]`,
  'S1 Ep01': (s, n) => `Judul S${s} Ep${n}`, 'S1EP01': (s, n) => `Judul S${s}EP${n}`, 'S01E01': (s, n) => `Judul S0${s}E${n}`,
};
for (const [k, f] of Object.entries(FORMS)) test('penanda ' + k, () => {
  const r = run(two(f)); assert.deepEqual(r.ss, [1, 1, 2, 2]); assert.deepEqual(r.n, [1, 2, 1, 2]);
  assert.deepEqual(r.nm, ['Episode 1', 'Episode 2', 'Episode 1', 'Episode 2']); assert.equal(r.ssp, 0);
});
test('Part / Cour jadi pilihan "Part" kalau tidak ada penanda season', () => {
  for (const w of ['Part', 'Cour', 'Bagian']) { const r = run(two((s, n) => `Judul ${w} ${s} - ${n}`)); assert.deepEqual(r.ss, [1, 1, 2, 2]); assert.deepEqual(r.n, [1, 2, 1, 2]); assert.equal(r.ssp, 1); }
});
test('Season 3 Part 2 tetap season 3, nomornya diteruskan', () => {
  const r = run(['J Season 2 - 01', 'J Season 3 - 01', 'J Season 3 - 02', 'J Season 3 Part 2 - 01', 'J Season 3 Part 2 - 02']);
  assert.deepEqual(r.ss, [2, 3, 3, 3, 3]); assert.deepEqual(r.n, [1, 1, 2, 3, 4]); assert.equal(r.nm[4], 'Episode 4');
});
test('season pertama tanpa penanda', () => {
  assert.deepEqual(run(['Judul - 01', 'Judul - 02', 'Judul S2 - 01', 'Judul S2 - 02']).ss, [1, 1, 2, 2]);
  assert.deepEqual(run(['Judul - 01', 'Judul - 02', 'Judul II - 01', 'Judul II - 02']).ss, [1, 1, 2, 2]);
  assert.deepEqual(run(['Judul - 01', 'Judul - 02', 'Judul Part 2 - 01', 'Judul Part 2 - 02']).ss, [1, 1, 2, 2]);
  assert.deepEqual(run(['Judul S2 - 01', 'Judul 02', 'Judul S2 - 03']).ss, [2, 2, 2]);
});
test('nomor bersambung antar season mulai lagi dari 1 di tampilan', () => {
  const r = run(['J S1 - 24', 'J S1 - 25', 'J S2 - 26', 'J S2 - 27']); assert.deepEqual(r.no, ['24', '25', '1', '2']);
});
test('Final Season dan OVA', () => {
  const r = run(['J - 01', 'J S2 - 01', 'J The Final Season - 01', 'J OVA 1']); assert.deepEqual(r.ss, [1, 2, 3, 99]); assert.equal(r.ssl[3], 'Final Season');
  assert.deepEqual(run(['J - 01', 'J - 02', 'J - OVA']).ss, [1, 1, 99]);
});
test('yang bukan season tidak ikut terpecah', () => {
  const no = l => assert.ok(new Set(run(l).ss).size === 1, JSON.stringify([l, run(l).ss]));
  no(['Film Part 1', 'Film Part 2']); no(['Maid Dragon S - 01', 'Maid Dragon S - 02', 'Maid Dragon S - 03']); no(['Maid Dragon S 01', 'Maid Dragon S 02']);
  no(['Judul 01 1080p', 'Judul 02 1080p']); no(["Girls' 2 - 01", "Girl's 2 - 02"]); no(['01 - Part 1 of the End', '02 - Lanjut', '03 - Akhir']);
  no(['Ep 1 - Special Training', 'Ep 2 - Rumah']); no(['J 01 [x265 10bits 5.1]', 'J 02 [x265 10bits 5.1]']);
});
test('judul episode asli dipertahankan, embel-embel dibuang', () => {
  assert.deepEqual(run(['[Kusonime] Ao no Orchestra S2 - 01', '[Kusonime] Ao no Orchestra S2 - 02']).nm, ['Episode 1', 'Episode 2']);
  assert.deepEqual(run(['01 - Awal Cerita', '02 - Hujan Malam [1080p]']).nm, ['Awal Cerita', 'Hujan Malam']);
  assert.deepEqual(run(['J - 01 4K-GRUP', 'J - 02 4K-GRUP']).nm, ['Episode 1', 'Episode 2']);
});
test('folder season tetap menang atas nama file', () => assert.deepEqual(run(['J S2 - 01', 'J S2 - 02'], { 'J S2 - 01': 1, 'J S2 - 02': 1 }).ss, [1, 1]));
test('pilihan memakai ssNames, dan label Part', () => { assert.match(html(), /ssNames\(eps,new Set/); assert.match(html(), /s\.ssp\?'Part ':'Season '/); });

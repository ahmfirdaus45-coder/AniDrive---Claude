// Paket 23 Des sore: gaya subtitel, unduh satu season, lagu OP/ED, trailer sorotan, pratinjau tekan lama, mode ambient.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const line = (re) => { const m = re.exec(html); assert.ok(m, 'tidak ketemu: ' + re); return m[0]; };

test('lagu OP/ED: nomor urut dibuang, maks 4, kosong kalau data tak ada', () => {
  const src = line(/const thmClean=[^\n]*/) + '\n' + line(/function thmParse\(j\)\{[^\n]*/);
  const { thmClean, thmParse } = new Function(src + '\nreturn {thmClean,thmParse};')();
  assert.equal(thmClean('1: "Tank!" by The Seatbelts (eps 1-25)'), '"Tank!" by The Seatbelts (eps 1-25)');
  const r = thmParse({ data: { openings: ['1: a', '2: b', '3: c', '4: d', '5: e'], endings: null } });
  assert.deepEqual(r.op, ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.ed, []);
  assert.deepEqual(thmParse(null), { op: [], ed: [] });
});

test('OP/ED tidak memakai id/kelas yang sudah dipakai tombol tema (thm)', () => {
  assert.match(html, /`<div id="dthm">\$\{thmHtml/);
  assert.match(html, /return `<div class="opd">/);
  assert.doesNotMatch(html, /\.thm\{display:grid/);
});

test('trailer: tanpa suara, tanpa kontrol YouTube, dan dimatikan saat hemat kuota / gerak dikurangi', () => {
  const u = line(/const trlUrl=[^\n]*/);
  const trlUrl = new Function('location', u + '\nreturn trlUrl;')({ origin: 'https://x.test' });
  const x = trlUrl('abcdefghijk');
  assert.match(x, /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?/);
  assert.match(x, /[?&]mute=1/);
  assert.match(x, /[?&]controls=0/);
  assert.match(x, /[?&]autoplay=1/);
  const ok = line(/const trlOk=[^\n]*/);
  const mk = (o) => new Function('trlOn', 'saver', 'navigator', 'matchMedia', ok + '\nreturn trlOk();')(o.on ?? true, o.saver ?? false, { connection: { saveData: o.sd ?? false }, onLine: true }, () => ({ matches: o.rm ?? false }));
  assert.equal(mk({}), true);
  assert.equal(mk({ saver: true }), false);
  assert.equal(mk({ sd: true }), false);
  assert.equal(mk({ rm: true }), false);
  assert.equal(mk({ on: false }), false);
  // CSP sudah mengizinkan youtube-nocookie di frame-src
  const v = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.match(JSON.stringify(v), /frame-src[^;]*https:\/\/www\.youtube-nocookie\.com/);
});

test('AniList: trailer YouTube disimpan (tr) dan data lama diperbarui sekali (x:2)', () => {
  assert.match(html, /AL_F='[^']*trailer\{id site\}/);
  assert.match(html, /tr:m\.trailer\?\.site==='youtube'&&\/\^\[\\w-\]\{11\}\$\/\.test\(m\.trailer\.id\|\|''\)\?m\.trailer\.id:'',x:2\}\);/);
  assert.match(html, /filter\(x=>x\.m&&\(x\.m\.x\|\|0\)<2\)/);
});

test('pratinjau tekan lama: lapisan fokus (LY) & tombol kembali (undo) ikut menangani', () => {
  assert.match(html, /\[\$\('peek'\),'Pratinjau',\[\$\('app'\),lyHdr,\$\('mini'\),lyTabs\]\]/);
  assert.match(html, /function undo\(e\)\{if\(e\.t==='peek'\)\{pkHide\(\);return\}/);
  assert.match(html, /<div class="peek" id="peek" role="dialog" aria-modal="true"/);
});

test('mode ambient: bisa dimatikan, tidak untuk YouTube, kanvas kecil 32x18', () => {
  assert.match(html, /let ambOn=ld\('lk2_amb',true\)/);
  assert.match(html, /<canvas id="amb" class="amb" width="32" height="18" aria-hidden="true"><\/canvas>/);
  assert.match(html, /!P\.classList\.contains\('ytm'\)/);
  assert.match(html, /\$\('pgamb'\)\.onclick=/);
});

test('unduh satu season: label menyebut jumlah & ukuran, "Offline" kalau semua tersimpan, progres saat mengunduh', () => {
  const src = [/const sdlEps=[^\n]*/, /const sdlName=[^\n]*/, /const dqHas=[^\n]*/, /const dqAct=[^\n]*/, /const dlNow=[^\n]*/, /function dqPct\(id\)\{[^\n]*/, /function sdlLab\(s\)\{[^\n]*/].map(line).join('\n');
  const f = (offl, dcur, DQ, ss) => new Function('epsIn', 'offl', 'dcur', 'DQ', 'ssList', 'fmtB', 'let natSdNow=null;' + src + '\nreturn sdlLab;')((s) => s.eps, offl, dcur, DQ, () => ss, (b) => b + 'B');
  const s = { id: 'a', eps: [{ id: '1', size: 10 }, { id: '2', size: 20 }] };
  assert.equal(f({}, null, [], null)(s), 'Unduh semua · 30B');
  assert.equal(f({ 1: 10 }, null, [], ['1'])(s), 'Unduh season (1/2) · 20B');
  assert.equal(f({ 1: 10, 2: 20 }, null, [], null)(s), 'Offline');
  assert.equal(f({}, { sid: 'a', e: s.eps[0], got: 5, tot: 10 }, [{ sid: 'a', e: s.eps[1] }], null)(s), 'Mengunduh 1/2 · 50%');
});

test('panel Audio & Subtitel ringkas, gaya subtitel di sub-halaman dengan pilihan warna', () => {
  assert.match(html, /<button class="opt sgo" data-sgo>/);
  assert.match(html, /function subStylePanel\(\)\{panel\(phb\('Gaya subtitel'\)/);
  assert.match(html, /<\$\{h\}>Warna teks<\/\$\{h\}>/);
  assert.doesNotMatch(html, /Video ini cuma punya satu trek audio yang bisa dipilih di browser/);
  const sc = line(/const subCl=[^\n]*/);
  const f = (cl) => new Function('subSt', 'SCL', sc + '\nreturn subCl;')({ cl }, { w: '#fff', y: '#ffe14d' });
  assert.equal(f('y')('rgba(255,255,255,1)'), '#ffe14d');
  assert.equal(f('y')('rgba(255,0,0,1)'), 'rgba(255,0,0,1)');
  assert.equal(f('w')('rgba(255,255,255,1)'), 'rgba(255,255,255,1)');
});

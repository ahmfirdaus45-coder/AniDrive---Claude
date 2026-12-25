import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const line = re => { const m = h.match(re); assert.ok(m, String(re)); return m[0]; };

test('unduh per episode: tombol di tiap baris episode, status antre/mengunduh/selesai', () => {
  assert.ok(h.includes('${dok?epdlBtn(e):\'\'}</li>'));
  const src = [/const dqHas=[^\n]*/, /const dqState=[^\n]*/].map(line).join('\n');
  const f = (offl, dcur, DQ) => new Function('offl', 'dcur', 'DQ', src + '\nreturn dqState;')(offl, dcur, DQ);
  assert.equal(f({ a: 1 }, null, [])('a'), 'ok');
  assert.equal(f({}, { e: { id: 'a' } }, [])('a'), 'dl');
  assert.equal(f({}, null, [{ e: { id: 'a' } }])('a'), 'q');
  assert.equal(f({}, null, [])('a'), '');
});

test('progres beranimasi: cincin stroke-dashoffset, centang muncul, hormati gerak dikurangi', () => {
  assert.match(h, /\.rg \.rf\{stroke:var\(--acc\);stroke-linecap:round;stroke-dasharray:62\.83;transition:stroke-dashoffset/);
  assert.match(h, /@keyframes dlPop/);
  assert.match(h, /@media \(prefers-reduced-motion:reduce\)\{\.rg\.spin,\.epdl \.eq/);
  const r = line(/const RC=[^\n]*/) + '\n' + line(/const ring=[^\n]*/);
  const ring = new Function(r + '\nreturn ring;')();
  assert.match(ring(0.5), /stroke-dashoffset:31\.4/);
  assert.match(ring(1), /stroke-dashoffset:0\.0/);
});

test('jalur putar tidak diubah: unduhan tetap fetch /drive/<id> ke cache ad-offline', () => {
  // signal hanya untuk menghentikan unduhan (putaran 25 Des 11.21); alamat & cache tetap sama
  assert.match(h, /c=await caches\.open\('ad-offline'\);const r=await fetch\('\/drive\/'\+id,\{signal:dcur\.ac\.signal\}\)/);
});

test('halaman judul rapi: 4 aksi, nilai & catatan digabung, menu Lainnya, bilah atas saat digulir', () => {
  assert.match(h, /<button data-amenu aria-expanded=/);
  assert.match(h, /<div class="amenu" id="amenu"/);
  assert.match(h, /t\.classList\.toggle\('sc',!!a&&sh\.scrollTop>a\.offsetHeight-80\)/);
  assert.doesNotMatch(h, /\$\{noteHtml\(s\)\}<div class="acts">/);
});

test('Pengaturan berkelompok: menu utama + sub-halaman, tombol kembali menutup sub-halaman dulu', () => {
  assert.match(h, /const PG_GRP=\[\['play'/);
  assert.match(h, /if\(e\.t==='pgsec'\)\{pgSec\(''\);return\}/);
  assert.match(h, /\$\('pgback'\)\.onclick=\(\)=>\{if\(pgSecOpen\)/);
  assert.match(h, /<div id="pgdls" aria-live="polite">\$\{dlsHtml\(\)\}<\/div>/);
});

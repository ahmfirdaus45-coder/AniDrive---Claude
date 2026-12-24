// Sinopsis rata kiri-kanan dengan pemenggalan suku kata Indonesia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html(), shyId = new Function(/const shyId=.*;/.exec(h)[0] + 'return shyId')();
const p = w => shyId('ini yang ' + w).slice(9).replaceAll('\u00AD', '-');
test('suku kata', () => {
  assert.equal(p('mengendalikan'), 'mengen-da-li-kan');
  assert.equal(p('berperan'), 'ber-pe-ran');
  assert.equal(p('memperjuangkan'), 'mem-per-juang-kan');
  assert.equal(p('dunia'), 'dunia');
});
test('nama dan teks Inggris tidak dipenggal, huruf tidak ada yang hilang', () => {
  assert.equal(p('Shadow Naritakute'), 'Shadow Naritakute');
  assert.equal(shyId('The strongest adventurer returns'), 'The strongest adventurer returns');
  const t = 'Mereka beroperasi dalam bayang-bayang dan mengendalikan masyarakat melalui kecerdasan strategis';
  assert.equal(shyId(t).replaceAll('\u00AD', ''), t);
});
test('notif thumbnail hanya 3 detik', () => assert.match(h, /thPT=setTimeout\(\(\)=>p\.classList\.remove\('on'\),3000\)/));

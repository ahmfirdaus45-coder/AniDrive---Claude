// Gambar video lebih hidup (vivid): selalu aktif, digabung dengan kecerahan, mati sendiri kalau frame banyak terbuang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const src = html();
function setup({ yt = false } = {}) {
  const el = id => (el[id] ||= { id, value: '', style: {} });
  const V = { style: {} };
  const code = 'let bright=1,curE=null,vivOff=null,vivX=false,vivN=false;' + extractConst(src, 'VIVID') + extractConst(src, 'VIVID2') + extractConst(src, 'vivF') + extractConst(src, 'brSet') +
    ';return{brSet,VIVID,VIVID2,set vivX(v){vivX=v},set vivN(v){vivN=v},set curE(v){curE=v},set vivOff(v){vivOff=v}}';
  const f = new Function('$', 'V', 'ytOn', code)(el, V, () => yt);
  return { el, V, f };
}
test('video diputar: filter vivid selalu terpasang walau kecerahan 100%', () => {
  const t = setup(); const e = { id: 'a' };
  t.f.curE = e; t.f.brSet(1);
  assert.equal(t.V.style.filter, t.f.VIVID);
  assert.match(t.f.VIVID, /saturate\(1\.4\)/);
  assert.match(t.f.VIVID, /contrast\(1\.12\)/);
});
test('warna ekstra kuat lewat pengaturan', () => {
  const t = setup(); t.f.curE = { id: 'a' }; t.f.vivX = true; t.f.brSet(1);
  assert.equal(t.V.style.filter, t.f.VIVID2);
  assert.match(src, /vivX=ld\('lk2_vivx',false\)/);
});
test('warna asli: tanpa filter', () => {
  const t = setup(); t.f.curE = { id: 'a' }; t.f.vivN = true; t.f.brSet(1);
  assert.equal(t.V.style.filter, '');
});
test('vivid digabung dengan kecerahan dari slider/geser', () => {
  const t = setup(); t.f.curE = { id: 'a' }; t.f.brSet(0.6);
  assert.equal(t.V.style.filter, t.f.VIVID + ' brightness(0.6)');
});
test('vivid dimatikan untuk episode yang frame-nya banyak terbuang, episode lain tetap vivid', () => {
  const t = setup(); const a = { id: 'a' }, b = { id: 'b' };
  t.f.curE = a; t.f.vivOff = a; t.f.brSet(1);
  assert.equal(t.V.style.filter, '');
  t.f.curE = b; t.f.brSet(1);
  assert.equal(t.V.style.filter, t.f.VIVID);
});
test('YouTube: video web tanpa filter (iframe punya filter sendiri lewat CSS)', () => {
  const t = setup({ yt: true }); t.f.curE = { id: 'y', yt: 'x' }; t.f.brSet(1);
  assert.equal(t.V.style.filter, '');
  assert.match(src, /#ytbox iframe\{filter:saturate\(1\.\d+\) contrast\(1\.\d+\)\}/);
});
test('batas frame terbuang 8%', () => {
  const vivBad = new Function(extractConst(src, 'vivBad') + 'return vivBad')();
  assert.equal(vivBad(0.05), false);
  assert.equal(vivBad(0.12), true);
});
test('filter dipasang tiap episode mulai diputar', () => {
  assert.match(src, /curS=s;curE=e;brSet\(bright\);/);
});

test('elemen video hanya disembunyikan saat memutar YouTube', () => {
  // 24 Des: potongan ".player.ytm" di depan #vid hilang, jadi semua video tak kelihatan (cuma cahaya ambient dan suara)
  const css = [...src.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  let n = 0;
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/display:none|visibility:hidden/.test(body)) continue;
    for (const one of sel.split(',')) if (/#vid\s*$|\.vbox (>\s*)?video\s*$/.test(one)) { n++; assert.match(one, /\.player\.ytm /, one); }
  }
  assert.ok(n > 0);
});

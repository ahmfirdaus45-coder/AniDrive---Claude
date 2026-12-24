// Geser kecerahan/volume: satu indikator di sisi, tidak ada kotak di tengah, slider kiri ikut nilai geseran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const src = html();
const cls = () => { const s = new Set(); return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle: (c, on) => (on ? s.add(c) : s.delete(c)) }; };
function setup({ land = true, ovHidden = false, yt = false, touch = false } = {}) {
  const el = id => (el[id] ||= { id, value: '', style: {}, innerHTML: '', classList: cls() });
  if (land) el('player').classList.add('land');
  if (ovHidden) el('ov').classList.add('hide');
  const V = { style: {} };
  let woke = 0;
  globalThis.matchMedia = q => ({ matches: q.includes('hover: none') ? touch : false });
  const code = 'let bright=1,curE=null,vivOff=null;' + extractConst(src, 'VIVID') + extractConst(src, 'vivF') + extractConst(src, 'brSet') + extractConst(src, 'brSlider') + extractConst(src, 'gInd') +
    ';return{brSet,gInd,get bright(){return bright}}';
  const f = new Function('$', 'V', 'ytOn', 'wake', 'SUNI', 'VOLI', 'setTimeout', 'clearTimeout', code)(
    el, V, () => yt, () => woke++, 'S', 'V', () => 0, () => {});
  return { el, V, f, woke: () => woke };
}
test('desktop, geser kecerahan saat kontrol tampil: slider kiri jadi indikatornya, kotak kecil tidak muncul', () => {
  const t = setup();
  t.f.brSet(0.6);
  t.f.gInd('b', 0.25);
  assert.equal(t.el('pbr').value, 60);
  assert.equal(t.V.style.filter, 'brightness(0.6)');
  assert.equal(t.el('pgi').classList.contains('on'), false);
  assert.ok(t.woke() > 0, 'kontrol tetap tampil selama digeser');
});
test('geser kecerahan saat kontrol tersembunyi: indikator kecil di kiri', () => {
  const t = setup({ ovHidden: true });
  t.f.gInd('b', 0.5);
  const g = t.el('pgi');
  assert.equal(g.classList.contains('on'), true);
  assert.equal(g.classList.contains('r'), false);
  assert.equal(t.el('pgicon').innerHTML, 'S');
});
test('volume: indikator di kanan', () => {
  const t = setup();
  t.f.gInd('v', 0.8);
  const g = t.el('pgi');
  assert.equal(g.classList.contains('on'), true);
  assert.equal(g.classList.contains('r'), true);
  assert.equal(t.el('pgbar').style.height, '80%');
});
test('kecerahan dibatasi 30-150%, 100% tanpa filter, YouTube diredupkan lewat lapisan gelap', () => {
  const t = setup();
  t.f.brSet(2); assert.equal(t.el('pbr').value, 150);
  t.f.brSet(0.1); assert.equal(t.el('pbr').value, 30);
  t.f.brSet(1); assert.equal(t.V.style.filter, '');
  const y = setup({ yt: true });
  y.f.brSet(0.5);
  assert.equal(y.V.style.filter, '');
  assert.equal(y.el('pdim').style.opacity, '0.50');
});
test('CSS: indikator geser tidak lagi di tengah layar', () => {
  const m = src.match(/\.pgi\{[^}]*\}/)[0];
  assert.doesNotMatch(m, /left:50%/);
  assert.match(src, /\.pgi\.r\{left:auto;right:14px\}/);
});
test('HP (layar sentuh): ketukan tidak memunculkan slider kecerahan, indikator kiri hanya saat digeser', () => {
  assert.match(src, /@media \(hover:none\)\{\.player\.land \.ov \.bright\{display:none\}\}/);
  const t = setup({ touch: true });
  assert.equal(t.el('pgi').classList.contains('on'), false);
  t.f.gInd('b', 0.4);
  const g = t.el('pgi');
  assert.equal(g.classList.contains('on'), true);
  assert.equal(g.classList.contains('r'), false);
  assert.equal(t.woke(), 0, 'geser kecerahan tidak memunculkan tombol pemutar');
});

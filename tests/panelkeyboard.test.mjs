// Panel pemutar (kecepatan, subtitel, episode) bisa dipakai lewat keyboard:
// - panel tertutup inert, jadi tombolnya tidak terjangkau Tab walau hanya digeser ke luar layar;
// - Spasi/panah di dalam panel dan kartu episode berikutnya dipakai tombol yang difokus, bukan putar/jeda;
// - isi panel digambar ulang (memilih kecepatan dsb.) tanpa membuang fokus, dan fokus kembali ke pembuka saat ditutup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

// DOM tiruan secukupnya: tombol dengan dataset & kelas, panel yang isinya dibangun dari innerHTML
function fakeDom() {
  const doc = { activeElement: null };
  doc.body = { matches: () => false };
  const mkBtn = (attrs, parent) => {
    const b = { dataset: {}, cls: '', parent, isConnected: true, kbVis: false,
      focus() { doc.activeElement = b; }, matches: sel => sel === ':focus-visible' && b.kbVis };
    for (const [k, v] of attrs) {
      if (k === 'class') b.cls = v;
      else if (k.startsWith('data-')) b.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
    }
    return b;
  };
  const P = { kids: [], inert: false, cl: new Set(),
    classList: { contains: c => P.cl.has(c), add: c => P.cl.add(c), remove: c => P.cl.delete(c) },
    contains: el => !!el && el.parent === P,
    set innerHTML(h) {
      P.kids.forEach(k => { k.isConnected = false; });
      P.kids = [...h.matchAll(/<button([^>]*)>/g)].map(m => mkBtn([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(x => [x[1], x[2]]), P));
    },
    querySelector(sel) {
      let m;
      if ((m = /^\[data-([\w-]+)="(.*)"\]$/.exec(sel))) { const k = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase()); return P.kids.find(b => b.dataset[k] === m[2]) || null; }
      if (sel === 'button.on') return P.kids.find(b => b.cls.split(' ').includes('on')) || null;
      if (sel === 'button:not([data-pclose])') return P.kids.find(b => !('pclose' in b.dataset)) || null;
      if (sel === 'button') return P.kids[0] || null;
      throw new Error('selector ' + sel);
    } };
  return { doc, P, mkBtn };
}

function harness() {
  const { doc, P, mkBtn } = fakeDom();
  const src = html();
  const code = ['pOpener', 'pKey', 'panel', 'pShut', 'closePanel'].map(n => n === 'pOpener' ? 'let pOpener=null;' : extractConst(src, n)).join('\n');
  const nav = [];
  const f = new Function('document', 'P', 'CSS', 'nav', `const $=id=>id==='ppanel'?P:{classList:{remove(){}}},hideT=0,
    navPush=e=>nav.push(e),topNav=()=>nav[nav.length-1],history={back(){nav.pop();pShut()}};
    ${code}
    return {panel,pShut,closePanel};`);
  const o = f(doc, P, { escape: s => s }, nav);
  return { ...o, doc, P, mkBtn, nav };
}

const SPEED = sel => `<h4>Kecepatan<button data-pclose aria-label="Tutup">x</button></h4>` +
  ['0.5', '1', '1.5'].map(v => `<button data-rate="${v}" class="${v === sel ? 'on' : ''}">${v}x</button>`).join('');

test('panel dibuka lewat keyboard: fokus pindah ke pilihan yang aktif, tutup: kembali ke pembukanya', () => {
  const h = harness();
  const opener = h.mkBtn([], null); opener.kbVis = true; h.doc.activeElement = opener;
  h.panel(SPEED('1'));
  assert.equal(h.P.inert, false);
  assert.equal(h.doc.activeElement.dataset.rate, '1');
  h.closePanel();
  assert.equal(h.P.inert, true, 'panel tertutup tidak terjangkau Tab');
  assert.equal(h.doc.activeElement, opener);
});

test('isi panel digambar ulang: tombol yang sama tetap difokus', () => {
  const h = harness();
  h.doc.activeElement = h.doc.body;
  h.panel(SPEED('1'));
  assert.equal(h.doc.activeElement, h.doc.body, 'dibuka lewat sentuhan/mouse: fokus tidak dipindah');
  h.P.kids.find(b => b.dataset.rate === '1.5').focus();
  h.panel(SPEED('1.5'));
  assert.equal(h.doc.activeElement.dataset.rate, '1.5');
  assert.ok(h.doc.activeElement.isConnected);
});

test('panel yang sudah terbuka digambar ulang dari luar: fokus pengguna tidak dicuri', () => {
  const h = harness();
  h.doc.activeElement = h.doc.body;
  h.panel(SPEED('1'));
  const ctl = h.mkBtn([], null); ctl.kbVis = true; h.doc.activeElement = ctl;
  h.panel(SPEED('1'));
  assert.equal(h.doc.activeElement, ctl);
});

test('pintasan Spasi/panah tidak dipakai di dalam panel & kartu episode berikutnya', () => {
  assert.match(html(), /if\(tg\?\.closest\?\.\('#ppanel,#nxc'\)\)return;/);
  assert.match(html(), /\$\('ppanel'\)\.inert=true;/);
});

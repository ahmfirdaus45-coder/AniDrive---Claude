// Putaran cek 27 Des 07.21 WIB.
// Android TV (aplikasi 3.2+): tombol arah remote memindah fokus (tvNav, didengar lebih dulu), lalu pintasan pemutar juga jalan.
// Dulu di pemutar video tiap tekan kiri/kanan untuk pindah tombol sekalian melompat 10 detik (audio 15 detik), atas/bawah ikut
// mengubah volume, dan dari fokus di video tak ada jalan ke tombol (atas/bawah = volume). Di menu season, fokus melompati satu pilihan.
// Kini: fokus di tombol = pindah tombol saja (pintasan pemutar tidak ikut), fokus di video atau kontrol tersembunyi = kiri/kanan
// lompat waktu, atas/bawah memunculkan kontrol dan memfokus tombol putar, OK = putar/jeda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();

function world() {
  let active = null;
  const all = [];
  const mk = (id, tag, parent, r, extra = {}) => {
    const cls = new Set(extra.cls || []);
    const e = {
      id, tagName: tag.toUpperCase(), parent, r, disabled: false, kids: [], clicks: 0,
      classList: { contains: c => cls.has(c), add: c => cls.add(c), remove: c => cls.delete(c) },
      contains(x) { for (let y = x; y; y = y.parent) if (y === e) return true; return false; },
      closest(sel) { if (sel.includes('.sshd.open')) { for (let y = e; y; y = y.parent) if (y.menu) return y; } return null; },
      matches(sel) { if (sel === 'input[type=range]' || sel === 'input') return e.tagName === 'INPUT'; return false; },
      getBoundingClientRect() { const [x, y, w, h] = r; return { left: x, top: y, width: w, height: h, right: x + w, bottom: y + h }; },
      focus() { active = e; }, scrollIntoView() {}, click() { e.clicks++; },
      querySelectorAll() { const out = []; const walk = n => n.kids.forEach(k => { if (/^(BUTTON|INPUT)$/.test(k.tagName)) out.push(k); walk(k); }); walk(e); return out; },
      ...extra
    };
    if (parent) parent.kids.push(e);
    all.push(e);
    return e;
  };
  const body = mk('body', 'body', null, [0, 0, 960, 540]);
  const app = mk('app', 'div', body, [0, 0, 960, 540]);
  const card1 = mk('c1', 'button', app, [20, 300, 150, 200]);
  const card2 = mk('c2', 'button', app, [190, 300, 150, 200]);
  const menu = mk('menu', 'div', app, [20, 100, 200, 150], { menu: true });
  const mi1 = mk('mi1', 'button', menu, [20, 100, 200, 40]);
  mk('mi2', 'button', menu, [20, 145, 200, 40]);
  const pl = mk('player', 'div', body, [0, 0, 960, 540], { cls: ['on'] });
  const vbox = mk('vbox', 'div', pl, [0, 0, 960, 540]);
  const ov = mk('ov', 'div', vbox, [0, 0, 960, 540]);
  mk('pback', 'button', ov, [330, 240, 40, 40]);
  const ppp = mk('ppp', 'button', ov, [460, 240, 40, 40]);
  const pfwd = mk('pfwd', 'button', ov, [590, 240, 40, 40]);
  const pseek = mk('pseek', 'input', ov, [10, 470, 880, 16]);
  mk('psub', 'button', ov, [380, 495, 30, 30]);
  const punl = mk('punl', 'button', pl, [850, 12, 90, 36]);
  const ppanel = mk('ppanel', 'div', pl, [600, 0, 360, 540]);
  const mp = mk('mp', 'div', body, [0, 0, 960, 540]);
  mk('mpprev', 'button', mp, [300, 400, 40, 40]);
  const mppp = mk('mppp', 'button', mp, [460, 400, 40, 40]);
  const mpnext = mk('mpnext', 'button', mp, [620, 400, 40, 40]);
  const mpsh = mk('mpsh', 'div', mp, [0, 300, 960, 240]);
  const modal = mk('modal', 'div', body, [0, 0, 960, 540]);
  const byId = Object.fromEntries(all.map(e => [e.id, e]));
  const document = {
    body,
    get activeElement() { return active || body; },
    querySelectorAll: sel => body.querySelectorAll(sel)
  };
  const env = {
    $: id => byId[id], document, innerHeight: 540, lyTop: null,
    getComputedStyle: () => ({ visibility: 'visible', display: 'block' }),
    wake: () => { ov.classList.remove('hide'); env.woke++; }, woke: 0,
    aToggle: () => { env.toggled++; }, toggled: 0, flashUnl() {}
  };
  const code = extractConst(src, 'tvNav') + '\nreturn tvNav;';
  const tvNav = new Function(...Object.keys(env).filter(k => k !== 'woke' && k !== 'toggled'), code)(...Object.keys(env).filter(k => k !== 'woke' && k !== 'toggled').map(k => env[k]));
  const press = key => {
    const e = { key, altKey: false, ctrlKey: false, repeat: false, prevented: false, stopped: false, preventDefault() { e.prevented = true; }, stopPropagation() { e.stopped = true; } };
    tvNav(e);
    return e;
  };
  return { press, env, byId, focus: e => { active = e; }, active: () => document.activeElement, pl, mp, ppp, pfwd, punl, pseek, card1, card2, mi1, mppp, mpnext, mpsh, ppanel, ov, modal };
}

test('fokus di tombol pemutar: kanan pindah ke tombol berikutnya tanpa ikut lompat 10 detik', () => {
  const w = world();
  w.focus(w.ppp);
  const e = w.press('ArrowRight');
  assert.equal(w.active().id, 'pfwd');
  assert.ok(e.prevented);
  assert.ok(e.stopped, 'pintasan pemutar (lompat waktu) tidak boleh ikut jalan');
});

test('fokus di tombol pemutar: atas/bawah pindah tombol tanpa ikut mengubah volume', () => {
  const w = world();
  w.focus(w.ppp);
  const e = w.press('ArrowDown');
  assert.equal(w.active().id, 'pseek');
  assert.ok(e.stopped);
});

test('fokus di video: kiri/kanan dibiarkan untuk lompat waktu, atas/bawah memfokus tombol putar', () => {
  const w = world();
  w.focus(w.pl);
  let e = w.press('ArrowRight');
  assert.equal(e.stopped, false);
  assert.equal(w.active().id, 'player');
  e = w.press('ArrowUp');
  assert.ok(e.stopped);
  assert.equal(w.active().id, 'ppp');
});

test('fokus di video: OK = putar/jeda', () => {
  const w = world();
  w.focus(w.pl);
  const e = w.press('Enter');
  assert.equal(w.ppp.clicks, 1);
  assert.ok(e.stopped);
});

test('kontrol tersembunyi: kiri/kanan tetap lompat waktu walau tombol masih difokus, OK tidak menekan tombol tak terlihat', () => {
  const w = world();
  w.focus(w.pfwd);
  w.ov.classList.add('hide');
  let e = w.press('ArrowLeft');
  assert.equal(e.stopped, false);
  assert.equal(w.active().id, 'pfwd');
  w.ov.classList.add('hide');
  e = w.press('Enter');
  assert.equal(w.ppp.clicks, 1);
  assert.equal(w.pfwd.clicks, 0);
});

test('bilah posisi: kiri/kanan untuk lompat waktu (tidak dipindah fokus)', () => {
  const w = world();
  w.focus(w.pseek);
  const e = w.press('ArrowLeft');
  assert.equal(w.active().id, 'pseek');
  assert.equal(e.stopped, false);
});

test('fokus tidak keluar dari pemutar ke halaman di belakangnya', () => {
  const w = world();
  w.focus(w.pseek);
  w.press('ArrowDown');
  for (let i = 0; i < 6; i++) w.press('ArrowDown');
  assert.ok(w.pl.contains(w.active()), 'fokus ' + w.active().id);
});

test('pemutar audio: pindah tombol tanpa lompat 15 detik', () => {
  const w = world();
  w.pl.classList.remove('on');
  w.mp.classList.add('on');
  w.focus(w.mppp);
  const e = w.press('ArrowRight');
  assert.equal(w.active().id, 'mpnext');
  assert.ok(e.stopped);
  w.focus(w.mp);
  const o = w.press('Enter');
  assert.equal(w.env.toggled, 1);
  assert.ok(o.stopped);
});

test('menu season terbuka: atas/bawah diserahkan ke menuKey (tidak digeser dua kali)', () => {
  const w = world();
  w.pl.classList.remove('on');
  w.focus(w.mi1);
  const e = w.press('ArrowDown');
  assert.equal(w.active().id, 'mi1');
  assert.equal(e.prevented, false);
});

test('di beranda tombol arah tetap memindah fokus antarkartu', () => {
  const w = world();
  w.pl.classList.remove('on');
  w.focus(w.card1);
  const e = w.press('ArrowRight');
  assert.equal(w.active().id, 'c2');
  assert.equal(e.stopped, false);
});

test('layar dikunci: OK di video tidak memutar/menjeda, fokus pindah ke tombol buka kunci', () => {
  const w = world();
  w.pl.classList.add('locked');
  w.focus(w.pl);
  w.press('Enter');
  assert.equal(w.ppp.clicks, 0);
  assert.equal(w.active().id, 'punl');
});

test('tombol buka kunci tetap bisa ditekan walau kontrol tersembunyi', () => {
  const w = world();
  w.pl.classList.add('locked');
  w.ov.classList.add('hide');
  w.focus(w.punl);
  const e = w.press('Enter');
  assert.equal(e.prevented, false, 'Enter dibiarkan menekan tombol buka kunci');
});

test('setLock memindah fokus ke tombol buka kunci / kunci', () => {
  assert.match(extractConst(src, 'setLock'), /focus\(/);
});

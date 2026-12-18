// Pembaca layar: aplikasi punya judul halaman (h1) dan tab menu yang aktif diumumkan (aria-current).
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('aplikasi utama punya satu h1 (tersembunyi secara visual)', () => {
  const s = html();
  const app = s.slice(s.indexOf('<main id="app"'), s.indexOf('</main>'));
  assert.equal((app.match(/<h1\b/g) || []).length, 1);
  assert.match(app, /<h1 class="vh">AniDrive<\/h1>/);
  assert.match(s, /\.vh\{position:absolute;width:1px;height:1px/);
});

test('kedua menu bernama dan tab Beranda awalnya aria-current', () => {
  const s = html();
  assert.match(s, /<nav class="top-nav" aria-label="Menu utama"><button data-v="home" class="on" aria-current="page"/);
  assert.match(s, /<nav class="tabs" aria-label="Menu utama"><button data-v="home" class="on" aria-current="page">/);
});

test('ganti tampilan memindahkan aria-current hanya di tombol menu', () => {
  const s = html();
  const m = s.match(/document\.querySelectorAll\('\[data-v\]'\)\.forEach\((b=>\{[^}]*\})\)/);
  assert.ok(m, 'pembaruan tab di showRaw tidak ketemu');
  const upd = new Function('v', 'btns', `btns.forEach(${m[1]})`);
  const mk = (dv, inNav) => {
    const a = {};
    return { dataset: { v: dv }, attrs: a, cls: new Set(), get classList() { const c = this.cls; return { toggle: (k, on) => (on ? c.add(k) : c.delete(k)) }; },
      closest: q => (q === 'nav' && inNav ? {} : null), setAttribute: (k, v) => { a[k] = v; }, removeAttribute: k => { delete a[k]; } };
  };
  const home = mk('home', true), list = mk('list', true), chip = mk('list', false);
  home.attrs['aria-current'] = 'page';
  upd('list', [home, list, chip]);
  assert.equal(home.attrs['aria-current'], undefined);
  assert.equal(list.attrs['aria-current'], 'page');
  assert.equal(chip.attrs['aria-current'], undefined, 'tombol di luar menu (chip) tidak diberi aria-current');
  assert.ok(chip.cls.has('on'));
});

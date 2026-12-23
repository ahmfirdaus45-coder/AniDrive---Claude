// Gulir cepat (Iyos 23 Des, rekaman layar): Chrome Android menampilkan "tarik untuk segarkan" lalu memuat ulang AniDrive,
// dan rak tampak kosong karena kartu yang dilewati content-visibility belum digambar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

test('tarik untuk segarkan Chrome dimatikan di halaman utama', () => {
  assert.match(css, /html,body\{overscroll-behavior-y:none\}/);
});

test('enam kartu pertama tiap rak selalu digambar (tak kosong saat digulir cepat)', () => {
  assert.match(css, /\.rail>\.card:not\(\.sq\):not\(\.tp\):nth-child\(-n\+6\)\{content-visibility:visible\}/);
  // aturan hemat untuk kartu sisanya dan grid tetap ada, dan aturan "visible" datang sesudahnya
  const a = css.indexOf('.rail>.card:not(.sq):not(.tp),.grid>.card:not(.sq){content-visibility:auto');
  const b = css.indexOf(':nth-child(-n+6){content-visibility:visible}');
  assert.ok(a > -1 && b > a);
});

test('aplikasi asli: kode jembatan ada di dalam blok utama (ld/sv/$ terbaca)', () => {
  const s = html.indexOf('// <native-glue>'), e = html.indexOf('// </native-glue>');
  assert.ok(s > -1 && e > s);
  const after = html.slice(e).split('\n');
  assert.equal(after[1], '}', 'blok utama ditutup sesudah </native-glue>');
});

test('ketuk tab yang sedang dibuka menggulir ke atas (kecuali Klip)', () => {
  const src = /function show\(v\)\{[^\n]*/.exec(html)[0];
  const calls = [];
  const env = { curView: 'home', scrollY: 900, scrollTo: (o) => calls.push(o), matchMedia: () => ({ matches: false }), topNav: () => null, history: {}, showRaw: () => calls.push('raw'), navPush: () => {} };
  const fn = new Function(...Object.keys(env), src + '\nreturn show;')(...Object.values(env));
  fn('home');
  assert.deepEqual(calls, [{ top: 0, behavior: 'smooth' }]);
  const env2 = { ...env, curView: 'clip', scrollTo: (o) => calls.push(o) };
  calls.length = 0;
  new Function(...Object.keys(env2), src + '\nreturn show;')(...Object.values(env2))('clip');
  assert.deepEqual(calls, []);
});

test('animasi: hanya transform/opacity, di dalam prefers-reduced-motion:no-preference', () => {
  const i = css.indexOf('animasi halus ala aplikasi streaming');
  assert.ok(i > -1);
  const blk = css.slice(css.indexOf('@media (prefers-reduced-motion:no-preference){', i), css.indexOf('</style>', i) > -1 ? undefined : undefined);
  assert.ok(blk.startsWith('@media (prefers-reduced-motion:no-preference){'));
  const kf = [...css.slice(i).matchAll(/@keyframes (tabPop|shUp|artIn|upIn|viewIn)\{([^@]*?)\}\s*(?=\n|@|#|\.|\})/g)];
  assert.equal(new Set(kf.map((m) => m[1])).size, 5);
  for (const m of kf) for (const p of m[2].matchAll(/([a-z-]+):/g)) assert.ok(['opacity', 'transform'].includes(p[1]), m[1] + ' memakai ' + p[1]);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation:none!important;transition:none!important\}\}/);
});

test('animasi isi halaman judul hanya saat judul baru dibuka, rak beranda hanya saat pertama terisi', () => {
  assert.match(html, /if\(sh\.dataset\.sid!==id\|\|!sh\.querySelector\('\.art'\)\|\|!\$\('modal'\)\.classList\.contains\('on'\)\)\{sh\.dataset\.sid=id;sh\.classList\.add\('dfr'\)/);
  assert.match(html, /const first=!el\.querySelector\('\.row'\);/);
  assert.match(html, /if\(first\)\{let i=0;fresh\.forEach/);
});

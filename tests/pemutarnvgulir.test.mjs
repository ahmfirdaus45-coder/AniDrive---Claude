// Laporan Iyos 25 Des (APK 3.0): halaman judul digulir sambil nonton -> judul, tombol suka, sinopsis tampil di depan
// video dan menumpuk dengan tombol pemutar. Sebab: ExoPlayer (Nv.kt) menggambar video DI BAWAH WebView yang tembus
// pandang (html.nvon), jadi isi #pinfo yang lewat di belakang .vbox yang lengket ikut terlihat dan menutup video.
// Perbaikan: saat nvon, #player tak bergulir; #pinfo bergulir sendiri mulai di bawah video.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const H = html();
const css = H.replace(/\/\*[\s\S]*?\*\//g, '');

test('nvon: #player tak bergulir, #pinfo bergulir sendiri di bawah video', () => {
  assert.match(css, /html\.nvon \.player:not\(\.land\)\{overflow:hidden\}/);
  const m = css.match(/html\.nvon \.player:not\(\.land\) \.pinfo\{([^}]*)\}/);
  assert.ok(m, 'aturan #pinfo saat nvon hilang');
  for (const p of ['flex:1 1 auto', 'min-height:0', 'overflow-y:auto', 'overscroll-behavior:contain']) assert.ok(m[1].includes(p), p);
});

test('pemutar web (tanpa nvon) tetap bergulir seperti dulu', () => {
  assert.match(css, /\.player\{position:fixed;inset:0;z-index:60;[^}]*overflow-y:auto/);
  assert.match(css, /\.player:not\(\.land\) \.vbox\{position:sticky;top:0/);
});

test('posisi gulir pindah antara #player dan #pinfo saat ExoPlayer nyala/mati', () => {
  const el = { player: { scrollTop: 0 }, pinfo: { scrollTop: 0 } }, cls = new Set();
  let raf = null;
  const f = new Function('$', 'document', 'requestAnimationFrame', extractConst(H, 'nvScroll') + ';return nvScroll;')(
    id => el[id], { documentElement: { classList: { contains: c => cls.has(c) } } }, cb => { raf = cb; });
  el.player.scrollTop = 300; f(1); cls.add('nvon'); raf();
  assert.deepEqual([el.player.scrollTop, el.pinfo.scrollTop], [0, 300]);
  // sudah nvon (episode berikutnya): tak mengubah apa pun
  raf = null; f(1); assert.equal(raf, null);
  el.pinfo.scrollTop = 520; const y = el.pinfo.scrollTop; cls.delete('nvon'); f(0, y);
  assert.deepEqual([el.player.scrollTop, el.pinfo.scrollTop], [520, 0]);
});

test('nvLoad/nvOff memakai nvScroll; buka episode & layar penuh mengembalikan #pinfo ke atas', () => {
  assert.match(H, /nvScroll\(1\);document\.documentElement\.classList\.add\('nvon'\)/);
  assert.match(H, /const nvY=\$\('pinfo'\)\.scrollTop;document\.documentElement\.classList\.remove\('nvon'\);nvScroll\(0,nvY\)/);
  assert.match(H, /renderPinfo\(\);\$\('player'\)\.scrollTop=0;\$\('pinfo'\)\.scrollTop=0;/);
  assert.match(H, /function goFull\(\)\{setTimeout\(applySubSt,50\);\$\('player'\)\.scrollTop=0;\$\('pinfo'\)\.scrollTop=0;/);
});

test('nvon: ambient #amb2 hanya di luar bingkai video, pudar bertahap (tegak) dan mengisi pita samping (miring)', () => {
  assert.doesNotMatch(css, /html\.nvon \.player canvas\.amb2\{display:none!important\}/);
  assert.match(css, /html\.nvon \.player\.ambp:not\(\.land\) canvas\.amb2\{display:block!important;top:0!important;left:-15%!important;width:130%!important;height:calc\(var\(--vbb,62vw\) \+ 300px\)!important;/);
  // atas video terang, kotak video bening, bawah pudar bertahap sampai habis sebelum ujung kanvas (+280 < +300)
  assert.match(css, /mask-image:linear-gradient\(to bottom,#000 0,#000 calc\(var\(--vbt,0px\) - 1px\),#0000 var\(--vbt,0px\),#0000 var\(--vbb,56vw\),#000d calc\(var\(--vbb,56vw\) \+ 1px\),#0009 [^;]*#0000 calc\(var\(--vbb,56vw\) \+ 280px\)\)/);
  assert.match(css, /html\.nvon \.player\.ambp\.land canvas\.amb2\{[^}]*mask-image:linear-gradient\(to right,#0008 0,#000 calc\(var\(--vl,0px\) - 1px\),#0000 var\(--vl,0px\),#0000 var\(--vr,100%\),#000 var\(--vr,100%\),#0008 100%\)/);
  assert.match(H, /function nvAmbBox\(\)/); assert.match(H, /P\.style\.setProperty\('--vl',v\[2\]\+'px'\)/);
});

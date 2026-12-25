// Cek menyeluruh 25 Des sore (pemutar 3.0 / ExoPlayer di bawah WebView):
// (1) laporan Iyos "Charlotte" layar penuh: video tak pas dengan tombol, sepotong video nongol di bawah bilah tombol.
//     Kotak video ikut skala halaman yang benar-benar digambar (visualViewport), WebView tak boleh memperkecil halaman
//     (minimum-scale=1), dan di aplikasi yang sudah miring kotak video layar penuh memakai tepi layar (inset:0), bukan vh/dvh.
// (2) bayangan panel bawah (Kecepatan/Episode/Subtitel) tak lagi merembes jadi pita abu-abu di bawah layar saat tertutup.
// (3) cahaya ambient tak diminta dari ExoPlayer selama nvon (semua kanvasnya disembunyikan; dulu baca piksel GPU tiap 0,9 dtk).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const H = html();
const css = H.replace(/\/\*[\s\S]*?\*\//g, '');

function rectWith(vv, box = { left: 0, top: 58, width: 390, height: 243.75 }) {
  const posts = [];
  const f = new Function('$', 'getComputedStyle', 'natPost', 'globalThis', 'devicePixelRatio',
    'let nvA=true,nvRectK="",V={},nvShown=true;const nvAmbBox=()=>{};' + extractConst(H, 'nvRect') + ';return nvRect;')(
    id => ({ player: { classList: { contains: c => c === 'on' } }, vbox: { getBoundingClientRect: () => box } })[id],
    () => ({ objectFit: 'contain', getPropertyValue: () => '#050b0d' }), o => posts.push(o), { visualViewport: vv }, 2.75);
  f();
  return posts[0];
}

test('kotak ExoPlayer = ukuran CSS kalau halaman tidak diperbesar/diperkecil', () => {
  const o = rectWith({ scale: 1, offsetLeft: 0, offsetTop: 0 });
  assert.deepEqual([o.x, o.y, o.w, o.h, o.dpr, o.vis], [0, 58, 390, 243.8, 2.75, true]);
  assert.deepEqual([rectWith(undefined).w], [390]);
});

test('kotak ExoPlayer ikut skala dan geser visualViewport', () => {
  const o = rectWith({ scale: 0.97, offsetLeft: 0, offsetTop: 0 }, { left: 0, top: 0, width: 891, height: 411 });
  assert.deepEqual([o.x, o.y, o.w, o.h], [0, 0, 864.3, 398.7]);
  const z = rectWith({ scale: 2, offsetLeft: 10, offsetTop: 20 }, { left: 0, top: 58, width: 390, height: 243.75 });
  assert.deepEqual([z.x, z.y, z.w, z.h], [-20, 76, 780, 487.5]);
});

test('rect dikirim ulang saat visualViewport berubah', () => {
  assert.match(H, /visualViewport\.addEventListener\('resize',kick\);visualViewport\.addEventListener\('scroll',kick\)/);
});

test('WebView tidak boleh memperkecil halaman', () => {
  assert.match(H, /<meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,viewport-fit=cover">/);
});

test('layar penuh di aplikasi saat miring: kotak video pakai tepi layar', () => {
  assert.match(css, /@media \(orientation:landscape\)\{html\.nat \.player\.land \.vbox\{inset:0;width:auto;height:auto\}\}/);
});

test('panel bawah tertutup: bayangannya ikut di luar layar', () => {
  const m = css.match(/\.player:not\(\.land\) \.ppanel\{([^}]*)\}/);
  assert.ok(m);
  assert.ok(m[1].includes('transform:translateY(calc(100% + 64px))'), m[1]);
  const sh = /box-shadow:0 (-?\d+)px (\d+)px/.exec(m[1]);
  assert.ok(sh && 64 >= Math.abs(+sh[1]) + +sh[2], 'bayangan masih bisa terlihat');
});

test('ambient ExoPlayer tegak & miring (Iyos 26 Des: isi sisi pemutar), diminta paling sering tiap 0,9 dtk', () => {
  assert.match(H, /function ambSync\(\)\{const P=\$\('player'\),ok=ambOn&&!ambBad&&P\.classList\.contains\('on'\)/);
  assert.match(H, /ambX\.putImageData\(nvAmbImg,0,0\);amb2X\.drawImage\(AMB,0,0\);nvAmbBox\(\)/);
  assert.match(H, /ambDraw\(\)\},nvA\?900:300\)/);
});

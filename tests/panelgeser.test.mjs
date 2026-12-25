// Laporan Iyos 25 Des (APK 3.0, HP miring): panel Audio & Subtitel terbuka, menggulir atas-bawah di panel malah mengubah
// volume (geser kanan) dan panel tak bergulir. Gestur kecerahan/volume & cubit zoom kini mati saat panel/menu terbuka.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const H = html();

test('geser kecerahan/volume tidak jalan selama panel atau menu terbuka', () => {
  assert.match(H, /const swPanel=e=>\$\('ppanel'\)\.classList\.contains\('on'\)\|\|!!e\.target\?\.closest\?\.\('#ppanel,\[role=menu\]'\);/);
  assert.match(H, /p\.classList\.contains\('locked'\)\|\|swPanel\(e\)\)\{sw=null;return\}/);
});

test('cubit zoom tidak mulai dari dalam panel atau menu', () => {
  assert.match(H, /e\.touches\.length===2&&p\.classList\.contains\('land'\)&&!p\.classList\.contains\('locked'\)&&!e\.target\?\.closest\?\.\('#ppanel,\[role=menu\]'\)/);
});

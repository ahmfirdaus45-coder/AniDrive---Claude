import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('trailer tidak lagi diputar di banner Beranda', () => {
  assert.match(h, /updTint\(\);if\(0\)\{/);
  assert.doesNotMatch(h, /io\.observe\(h\)/);
});

test('trailer di banner halaman judul: ketuk = putar, diam 5 detik = putar sendiri, tanpa suara + tombol suara', () => {
  assert.match(h, /dtrT=setTimeout\(\(\)=>dtrStart\(0\),5000\)/);
  assert.match(h, /if\(!dtr\)dtrStart\(1\)/);
  assert.match(h, /autoplay=1&mute=1&controls=0[^`]*enablejsapi=1/);
  assert.match(h, /data-dtrs/);
  assert.match(h, /if\(!man&&\(!trlOk\(\)\|\|!dtrVis\|\|dtrDone\.has\(s\.id\)\)\)return/);
  // digambar ulang: dipindah tanpa dimuat ulang
  assert.match(h, /dtrPark\(\);\{const sh=\$\('sheet'\)/);
  assert.match(h, /`;dtrBack\(s\)\};/);
  // berhenti saat halaman ditutup, pemutar dibuka, app ditinggal, digulir jauh
  assert.match(h, /observe\(\$\('modal'\),\{attributes:true/);
  assert.match(h, /if\(document\.hidden\)\{dtrStop\('away'\)/);
  assert.match(h, /if\(!v\)\{clearTimeout\(dtrT\);if\(dtr\)dtrStop\('away'\)\}/);
  // gagal / selesai -> kembali ke gambar
  assert.match(h, /m\.event==='onError'\)\{dtrStop\('err'\)/);
  assert.match(h, /else if\(st===0\)dtrStop\('end'\)/);
});

test('Klip memutar trailer saja (judul tanpa trailer dilewati), klip buatan sendiri tetap', () => {
  assert.match(h, /function clipList\(\)\{const a=S\.filter\(s=>!s\.aud&&!isAsmr\(s\)&&s\.eps\.length&&alOf\(s\)\?\.tr\)/);
  assert.match(h, /CL=mine\.concat\(clipList\(\)\.map\(s=>\(\{s,e:nextEp\(s\),tr:alOf\(s\)\.tr\}\)\)\)/);
  assert.match(h, /if\(x\.tr\)\{if\(navigator\.onLine===false\)\{el\.classList\.add\('cerr'\);return\}clTrailer\(i,x,el\);return\}/);
  assert.match(h, /controls=0[^`]*loop=1[^`]*enablejsapi=1/);
  assert.match(h, /clCmd\(ps\?'pauseVideo':'playVideo'\)/);
});

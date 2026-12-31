import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const mp = h.slice(h.indexOf('<div class="mp" id="mp"'), h.indexOf('<div class="mini" id="mini"'));

test('pemutar ASMR: layar pertama = kepala, panggung sampul, blok kendali', () => {
  assert.match(mp, /<div class="mpmain">\n<div class="mphd">/);
  assert.match(mp, /<div class="mpstage"><div class="mpart" id="mpart"><\/div><button class="mpfull" id="mpfull"[\s\S]*?<\/button><\/div>\n<div class="mpdock">/);
  // antrean & "Dengarkan berikutnya" di luar layar pertama, tetap di dalam #mpin (mpqb menggulir ke offsetTop #mpq)
  assert.match(mp, /<\/div><\/div>\n<div class="mply" id="mply" hidden><\/div><div class="mpq" id="mpqq"><\/div><div class="mpq" id="mpq"><\/div><div class="mpmore" id="mpmore"><\/div>/);
});

test('pemutar audio ala aplikasi musik: acak · sebelumnya · putar · berikutnya · ulangi; alat tambahan satu baris', () => {
  const ctl = mp.match(/<div class="mpctl">([\s\S]*?)<\/div>\n/)[1];
  assert.deepEqual([...ctl.matchAll(/id="(mp[a-z0-9]+)"/g)].map(m => m[1]), ['mpshuf', 'mpprev', 'mppp', 'mpnext', 'mprep']);
  const bot = mp.match(/<div class="mpbot">([\s\S]*?)<\/div>\n/)[1];
  assert.deepEqual([...bot.matchAll(/<button[^>]* id="(mp[a-z0-9]+)"/g)].map(m => m[1]), ['mpb15', 'mpf15', 'mprate', 'mpsleep', 'mpdl', 'mpqb']);
  assert.match(bot, /<span id="mpsl">Timer<\/span>/);
  assert.match(mp, /<div class="mpti"><span class="mpth" id="mpth" aria-hidden="true"><\/span><div id="mptx">/, 'sampul kecil 1:1 di samping judul');
  assert.match(h, /\.mp \.mpctl \.big\{width:72px;height:72px;background:#fff;color:#111/, 'tombol putar putih, bukan merah (31 Des)');
});

test('pemutar audio: gambar besar selebar layar mengikuti bentuk gambar', () => {
  assert.match(h, /\.mp \.mpart\{--ar:1;[^}]*aspect-ratio:var\(--ar\)/);
  assert.match(h, /\.mp \.mpstage \.mpart\{display:block;width:100%;[^}]*aspect-ratio:var\(--ar\)/);
  assert.match(h, /Math\.min\(16\/9,Math\.max\(2\/3,im\.naturalWidth\/im\.naturalHeight\)\)/);
  assert.match(h, /\$\('mpart'\)\.innerHTML=mpNow\(aArt\(s,e\)\);[\s\S]{0,200}\$\('mpth'\)\.innerHTML=mpNow\(aArt\(s,e\)\);[^\n]{0,120}mpAr\(\);/);
});

test('pemutar ASMR: kepala tidak menabrak kamera/pil status di aplikasi Android', () => {
  assert.match(h, /html\.appfs \.mp \.mpin\{--mt:max\(42px,calc\(env\(safe-area-inset-top,0px\) \+ 4px\)\)\}/);
});

test('pemutar ASMR: judul panjang bisa dibuka penuh dengan ketukan', () => {
  assert.match(h, /\$\('mptx'\)\.onclick=\(\)=>\$\('mptx'\)\.parentNode\.classList\.toggle\('full'\)/);
  assert.match(h, /\.mp \.mpti\.full b\{-webkit-line-clamp:unset;display:block\}/);
});

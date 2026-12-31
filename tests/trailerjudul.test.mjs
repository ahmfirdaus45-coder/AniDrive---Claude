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
  // tanpa tombol/tulisan Trailer di atas gambar (Iyos 24 Des), video memenuhi banner
  assert.doesNotMatch(h, /tplay|<span>Trailer<\/span><\/button>/);
  assert.match(h, /\.dtrw iframe\.ytr\{[^}]*width:max\(100cqw,177\.78cqh\);height:max\(100cqh,56\.25cqw\)/);
  // digambar ulang: dipindah tanpa dimuat ulang
  assert.match(h, /dtrPark\(\);\{const sh=\$\('sheet'\)/);
  assert.match(h, /`;dtrBack\(s\);epWatch\(\)\};/);
  // berhenti saat halaman ditutup, pemutar dibuka, app ditinggal, digulir jauh
  assert.match(h, /observe\(\$\('modal'\),\{attributes:true/);
  assert.match(h, /if\(document\.hidden\)\{dtrStop\('away'\)/);
  assert.match(h, /if\(!v\)\{clearTimeout\(dtrT\);if\(dtr\)dtrStop\('away'\)\}/);
  // gagal / selesai -> kembali ke gambar
  assert.match(h, /m\.event==='onError'\)\{dtrStop\('err'\)/);
  assert.match(h, /else if\(st===0\)dtrStop\('end'\)/);
});

test('Klip memutar trailer saja (judul tanpa trailer dilewati), klip buatan sendiri tetap', () => {
  assert.match(h, /function clipList\(\)\{const a=S\.filter\(s=>!s\.aud&&!isAsmr\(s\)&&s\.eps\.length&&\(alOf\(s\)\?\.tr\|\|shGet\(s\)\?\.length\)\)/);
  assert.match(h, /CL=mine\.concat\(clipList\(\)\.map\(s=>\{const v=shGet\(s\)/);
  assert.match(h, /if\(x\.tr\)\{if\(navigator\.onLine===false\)\{el\.classList\.add\('cerr'\);return\}[^\n]*clTrailer\(i,x,el\);return\}/);
  assert.match(h, /clCmd\(ps\?'pauseVideo':'playVideo'\)/);
});

test('suara trailer menyala bawaan, tombolnya sembunyi sendiri 3 detik, tanpa ikon memuat', () => {
  assert.match(h, /trlSnd=ld\('lk2_trsnd',true\)/);
  assert.match(h, /classList\.remove\('sh'\),3000\)/);
  assert.match(h, /mute=1&controls=0/); // mulai tanpa suara supaya tetap boleh berputar otomatis
  assert.doesNotMatch(h, /\.trld::before/);
});

test('banner tegak menyusut ke 16:9 selama trailer jalan, kembali sesudahnya; banner lebar dibiarkan', () => {
  const src = h.slice(h.indexOf('function dtrFit('), h.indexOf('function dtrShow('));
  const { fit, un } = new Function(src + ';return{fit:dtrFit,un:dtrUnfit}')();
  const el = (w, t) => { const c = new Set(); return { clientWidth: w, offsetHeight: t, style: {}, classList: { contains: x => c.has(x), add: x => c.add(x), remove: x => c.delete(x) } }; };
  const a = el(400, 520); fit(a); assert.equal(a.style.height, 'calc(225.0px + var(--st))'); un(a); assert.equal(a.style.height, ''); assert.ok(!a.classList.contains('trfit'));
  const b = el(1280, 660); fit(b); assert.equal(b.style.height, undefined);
});

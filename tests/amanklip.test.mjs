// Mode aman dinyalakan/dimatikan: Klip yang sudah dimuat dan hasil Cari ikut disegarkan.
// Dulu daftar Klip (CL) dipakai ulang saat tab Klip dibuka lagi, dan halaman Cari yang sedang terbuka tidak digambar
// ulang, jadi judul dari kategori ASMR/Hentai/Sex tetap tampil di sana walau mode aman sudah aktif.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

function harness(view) {
  const log = [];
  const src = extractConst(html(), 'setSafe');
  const f = new Function('ctx', `let {safe,curView,catC,ltab,CT,AS,curS,CL}=ctx;
    const log=ctx.log,sv=()=>{},safeApply=()=>log.push('safeApply'),sfIcon=()=>{},safeHid=c=>safe&&c==='Sex',
      stopA=()=>log.push('stopA'),closePlayer=()=>log.push('closePlayer'),showRaw=v=>{curView=v;log.push('showRaw:'+v)},
      renderHome=()=>log.push('home'),renderList=()=>log.push('list'),showCat=()=>log.push('cat'),
      renderSearch=()=>log.push('search'),renderClips=()=>log.push('clips:'+CL.length),toast=()=>{},
      $=()=>({classList:{contains:()=>false}});
    ${src}
    return {setSafe,cl:()=>CL};`);
  return { o: f({ safe: false, curView: view, catC: '', ltab: '', CT: [], AS: null, curS: null, CL: [{ s: { cat: 'Sex' } }], log }), log };
}

test('Klip yang sudah dimuat dibuang supaya dibangun ulang tanpa kategori tersembunyi', () => {
  const { o, log } = harness('home');
  o.setSafe(true);
  assert.equal(o.cl().length, 0);
  assert.ok(!log.includes('search'));
});

test('halaman Cari yang sedang terbuka digambar ulang', () => {
  const { o, log } = harness('search');
  o.setSafe(true);
  assert.ok(log.includes('search'));
});

test('di tab Klip, daftar dibangun ulang dari awal', () => {
  const { o, log } = harness('clip');
  o.setSafe(false);
  assert.ok(log.includes('clips:0'));
});

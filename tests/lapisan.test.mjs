// Detail judul, Akun/Pengaturan, pemutar video, dan pemutar audio menutupi layar penuh. Dengan keyboard atau pembaca
// layar, fokus harus pindah ke dalam lapisan itu (bukan tertinggal di kartu di belakangnya) dan kembali saat ditutup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const h = html();

test('detail, pemutar video, dan pemutar audio ditandai sebagai dialog bernama', () => {
  assert.match(h, /\$\('modal'\)\.setAttribute\('role','dialog'\)/);
  assert.match(h, /\$\('player'\)\.setAttribute\('aria-label','Pemutar video'\)/);
  assert.match(h, /\$\('mp'\)\.setAttribute\('aria-label','Pemutar audio'\)/);
  // nama detail diambil dari judul yang sedang tampil
  assert.match(h, /function lyName\(\)\{const h=\$\('sheet'\)\.querySelector\('h2,h3'\)/);
});

test('bagian yang tertutup lapisan dibuat inert, tab bawah tetap bisa dipakai saat detail terbuka', () => {
  const m = /const LY=\[(.+)\];/.exec(h);
  assert.ok(m, 'daftar lapisan ada');
  const modal = /\[\$\('modal'\),'',\[([^\]]+)\]\]/.exec(m[1]);
  assert.ok(modal, 'lapisan detail ada');
  assert.doesNotMatch(modal[1], /lyTabs/, 'tab bawah melayang di atas detail, jadi tidak boleh ikut inert');
  assert.match(modal[1], /\$\('app'\)/);
  assert.match(h, /lyAll\.forEach\(x=>\{const v=hid\.has\(x\);if\(x\.inert!==v\)x\.inert=v\}\)/);
});

test('kelas lapisan dipantau seketika dan fokus kembali ke tombol asal (bukan kolom ketik)', () => {
  assert.match(h, /LY\.forEach\(\(\[el\]\)=>\{const cl=el\.classList;for\(const m of\['add','remove','toggle','replace'\]\)/);
  assert.match(h, /!lyTxt\(r\)/);
  assert.match(h, /r\.focus\(\{preventScroll:true\}\)/, 'kembali tanpa menggeser halaman');
  assert.match(h, /#sheet:focus,#player:focus,#mp:focus\{outline:none\}/);
});

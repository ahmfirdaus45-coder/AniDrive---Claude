// Tes kelancaran AniDrive: aturan yang menjaga HP tidak sibuk menggambar hal yang tidak terlihat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const css = () => [...html().matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
const rule = (c, sel) => { const i = c.indexOf(sel + '{'); return i < 0 ? null : c.slice(i + sel.length + 1, c.indexOf('}', i)); };

test('kartu di rak & grid di luar layar dilewati (kilau memuat tidak jalan terus di luar layar)', () => {
  const c = css();
  const card = rule(c, '.rail>.card:not(.sq):not(.tp),.grid>.card:not(.sq)');
  assert.ok(card, 'aturan content-visibility kartu hilang');
  assert.match(card, /content-visibility:auto/);
  // ukuran kartu yang dilewati harus sama dengan kartu yang digambar, kalau tidak halaman melompat saat digeser
  assert.match(card, /aspect-ratio:2\/3/);
  assert.match(rule(c, '.rail>.card.w:not(.sq):not(.tp),.grid>.card.w:not(.sq)') || '', /aspect-ratio:16\/9/);
  assert.match(rule(c, '.card .im') || '', /aspect-ratio:2\/3/);
  assert.match(rule(c, '.card.w .im') || '', /aspect-ratio:16\/9/);
  // tinggi kartu = tinggi gambar: judul & keterangan menimpa gambar (absolute), bukan di bawahnya
  assert.match(rule(c, '.card .cap,.card .sm') || '', /position:absolute/);
  assert.match(rule(c, '.eps>li') || '', /content-visibility:auto/);
  // efek angkat saat kursor di atas kartu (desktop) tidak boleh terpotong
  assert.match(rule(c, '.rail>.card:not(.sq):not(.tp):is(:hover,:focus-within),.grid>.card:not(.sq):is(:hover,:focus-within)') || '', /content-visibility:visible/);
});

test('beranda hanya mengganti rak yang berubah; tanda gambar sudah dimuat bukan perubahan', async () => {
  const { load } = await import('./_util.mjs');
  const { rowKey } = load(['rowKey']);
  const a = '<img src="x" loading="lazy" decoding="async"  onload="imgOk(this)">';
  const b = '<img src="x" loading="lazy" decoding="async" class="ok"  onload="imgOk(this)">';
  assert.equal(rowKey(a), rowKey(b));
  assert.equal(rowKey('<img class="lsb">'), rowKey('<img class="lsb ok">'));
  assert.notEqual(rowKey('<b>Putar</b>'), rowKey('<b>Lanjut</b>'));
  const h = html();
  // tiap bagian beranda punya kunci sendiri dan rak yang sama tidak dibuat ulang
  assert.match(h, /setRows\(\[\['cont',/);
  assert.match(h, /\['mine',row\('Daftarku'/);
  assert.match(h, /if\(o&&o\.h===kx&&o\.n\.every\(n=>n\.parentNode===el\)\)\{nx\.set\(k,o\);continue\}/);
  // sorotan tidak dibangun ulang kalau isinya sama
  assert.match(h, /if\(!force&&he\.dataset\.h===rowKey\(h\)&&he\.firstChild\)return;/);
});

test('cari: hasil pertama langsung tampil, sisanya menyusul dan dibatalkan kalau sudah diketik lagi', () => {
  const h = html();
  assert.match(h, /let srT=0;const SR1=\d+;function renderSearch\(\)\{const tk=\+\+srT;/);
  assert.match(h, /if\(H\.length>SR1\)requestAnimationFrame\(\(\)=>setTimeout\(\(\)=>\{if\(tk===srT\)R\.insertAdjacentHTML\('beforeend',H\.slice\(SR1\)\.join\(''\)\)\}\)\);/);
  assert.match(h, /R\.innerHTML=H\.slice\(0,SR1\)\.join\(''\)\|\|`/);
});

test('tombol putar/jeda pemutar tidak digambar ulang tiap detik', () => {
  assert.match(html(), /const pi=mPaused\(\)\?PLAY:PAUSE,pb=\$\('ppp'\);if\(pb\._i!==pi\)\{pb\._i=pi;pb\.innerHTML=pi\}/);
});

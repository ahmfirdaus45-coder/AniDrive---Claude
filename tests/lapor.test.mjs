// Laporan bug tidak boleh memuat kunci, token, tautan lengkap, atau nomor telepon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html, extractConst } from './_util.mjs';
const { lgSafe } = load(['lgSafe']);
test('rahasia disensor dari catatan', () => {
  assert.equal(lgSafe('gagal https://x.test/a?token=RAHASIA123 lalu'), 'gagal [x.test] lalu');
  assert.equal(lgSafe('kunci 1BVtsOK8Bu5xRz0a9Qw3Er7Ty1Ui2Op4 x'), 'kunci [disensor] x');
  assert.doesNotMatch(lgSafe('nomor +6281234567890'), /\d{5}/);
  assert.equal(lgSafe("Cannot read properties of null (reading 'x')"), "Cannot read properties of null (reading 'x')");
});
test('laporan tidak membaca penyimpanan login', () => {
  const f = /function bugText\(\)\{[\s\S]*?\n(?=async function bugReport)/.exec(html())[0];
  assert.doesNotMatch(f, /lk2_tg|lk2_tok|altok|ytkey|who\(\)|tgcfg/);
});
test('variabel preset gambar dideklarasikan sebelum dipakai langsung saat app dibuka', () => {
  const h = html(), a = h.indexOf("let vivN=ld("), b = h.indexOf("\n$('player').classList.toggle('vn',vivN);");
  assert.ok(a > 0 && b > a);
});

test('halaman Pengaturan: berkelompok, menampilkan keadaan sekarang, semua kelompok ada', () => {
  const h = html(), box = /const PG_BOX=(\[\[.*?\]\]\]),/.exec(h)[1], keys = new Function('return ' + box)().flatMap(x => x[1]);
  const all = [...h.slice(h.indexOf('const PG_GRP='), h.indexOf('let pgSecOpen')).matchAll(/\['(\w+)','\w+','/g)].map(m => m[1]);
  assert.deepEqual([...keys].sort(), [...all].sort());
});

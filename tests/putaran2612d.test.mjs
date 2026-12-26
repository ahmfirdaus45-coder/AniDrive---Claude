// Putaran cek 26 Des 19.21 WIB.
// (1) Rekap tontonan: label batang "Hari nonton" & "Per bulan" dulu memotong "1 jam 48 mnt" jadi "1j" / "1 jam",
//     jadi hari 1 jam 48 mnt tampak sama dengan hari 1 jam. Kini jam dibulatkan satu desimal ("1,8j").
// (2) Muat ulang yang dijalankan AniDrive sendiri atas tombolmu (Muat ulang paksa, Keluar, Pulihkan cadangan, ganti sumber,
//     sumber YouTube) dulu dikabarkan "Halaman dimuat ulang oleh Chrome" sesudah terbuka lagi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst, load } from './_util.mjs';

const H = html();

test('label pendek rekap membulatkan jam, tidak memotong', () => {
  const hmS = new Function(extractConst(H, 'hmS') + 'return hmS')();
  assert.equal(hmS(6480, 'j', 'm'), '1,8j');
  assert.equal(hmS(3600, 'j', 'm'), '1j');
  assert.equal(hmS(3570, 'j', 'm'), '1j', '59,5 menit dibulatkan ke 1 jam, bukan "60m"');
  assert.equal(hmS(1500, 'j', 'm'), '25m');
  assert.equal(hmS(37440, ' jam', ' mnt'), '10,4 jam');
  assert.equal(hmS(119 * 60 + 50, 'j', 'm'), '2j');
});

test('rekapHtml memakai label bulat untuk hari & bulan', () => {
  const { rekapHtml } = load(['rekapHtml']);
  assert.match(String(rekapHtml), /hmS\(r\.wd\[d\],'j','m'\)/);
  assert.match(String(rekapHtml), /hmS\(v,' jam',' mnt'\)/);
  assert.doesNotMatch(String(rekapHtml), /split\(' '\)\[0\]/);
});

test('muat ulang dari tombol AniDrive tidak dikabarkan sebagai ulah Chrome', () => {
  const rlCause = new Function(extractConst(H, 'rlCause') + 'return rlCause')();
  assert.equal(rlCause('app', false, 'reload'), '');
  assert.equal(rlCause('', false, 'reload'), 'Halaman dimuat ulang oleh Chrome');
  assert.match(rlCause('versi', false, 'reload'), /versi baru/);
  // setiap location.reload() di skrip utama didahului rlWhy(...)
  const main = H.slice(H.indexOf('<script>\n{\n'), H.indexOf('</script>', H.indexOf('<script>\n{\n')));
  const calls = [...main.matchAll(/location\.reload\(\)/g)].map(m => main.slice(Math.max(0, m.index - 40), m.index));
  assert.ok(calls.length >= 6);
  for (const c of calls) assert.match(c, /rlWhy\('(app|versi|layar)'\);$/, c);
});

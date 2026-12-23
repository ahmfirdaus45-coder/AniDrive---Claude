// Ukuran unduhan ditulis dengan format yang sama seperti bagian lain (fmtB, gaya Indonesia).
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, load } from './_util.mjs';

test('mb() memakai fmtB: "1,5 MB" bukan "1.5 MB", nol jadi "0 B"', () => {
  const s = html();
  assert.match(s, /const mb=b=>fmtB\(b\);/);
  const { fmtB } = load(['fmtB']);
  const mb = b => fmtB(b);
  assert.equal(mb(1.5 * 1048576), '1,5 MB');
  assert.equal(mb(0), '0 B');
  assert.equal(mb(235 * 1048576), '235 MB');
});

test('tanpa unduhan, pengaturan menulis "Belum ada unduhan" (juga sesudah Hapus Semua)', () => {
  const s = html();
  assert.match(s, /<small id="offinfo">\$\{nOff\?`\$\{nOff\} file · \$\{mb\(dlB\)\}`:'Belum ada unduhan'\}<\/small>/);
  assert.match(s, /\$\('offinfo'\)\.textContent='Belum ada unduhan'/);
  assert.doesNotMatch(s, /0 trek · 0 MB/);
});

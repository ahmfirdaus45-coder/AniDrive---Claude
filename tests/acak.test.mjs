// Pemutar ASMR dengan Acak aktif: pindah ke judul lain tidak boleh memakai sisa urutan acak judul sebelumnya.
// Dulu nomor trek bisa lebih besar dari jumlah trek judul baru (trek berikutnya tidak diputar, audio berhenti),
// atau sama dengan trek yang sedang diputar (trek terulang).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = extractConst(html(), 'nextIdx');
function make() {
  return new Function(`let AS=null,AE=null,aShuf=true,aRep=0,aShufBag=[];${src}
    return {nextIdx,set:(s,e)=>{AS=s;AE=e},opt:o=>{if('aShuf'in o)aShuf=o.aShuf;if('aRep'in o)aRep=o.aRep}};`)();
}
const series = (id, n) => ({ id, eps: Array.from({ length: n }, (_, k) => ({ id: id + k })) });

test('ganti judul: trek acak berikutnya selalu milik judul baru dan bukan trek yang sedang diputar', () => {
  for (let run = 0; run < 200; run++) {
    const p = make(), A = series('a', 10), B = series('b', 3);
    p.set(A, A.eps[0]);
    p.nextIdx(1); p.nextIdx(1); // sisa urutan judul A masih banyak
    p.set(B, B.eps[1]);
    const j = p.nextIdx(1);
    assert.ok(j >= 0 && j < 3, `nomor ${j} di luar judul B`);
    assert.notEqual(j, 1, 'trek yang sedang diputar tidak diulang');
  }
});

test('satu putaran acak memutar semua trek lain tepat sekali', () => {
  const p = make(), A = series('a', 6);
  let cur = 0;
  const seen = new Set();
  for (let k = 0; k < 5; k++) {
    p.set(A, A.eps[cur]);
    cur = p.nextIdx(1);
    assert.ok(cur >= 0 && cur < 6);
    seen.add(cur);
  }
  assert.equal(seen.size, 5);
  assert.ok(!seen.has(0));
});

test('daftar trek mengecil (Drive dimuat ulang): nomor lama yang hilang dibuang', () => {
  const p = make(), A = series('a', 8);
  p.set(A, A.eps[0]);
  p.nextIdx(1);
  A.eps.length = 2;
  p.set(A, A.eps[0]);
  assert.equal(p.nextIdx(1), 1);
});

test('tanpa acak: urutan biasa tidak berubah', () => {
  const p = make(), A = series('a', 3);
  p.opt({ aShuf: false });
  p.set(A, A.eps[1]);
  assert.equal(p.nextIdx(1), 2);
  p.set(A, A.eps[2]);
  assert.equal(p.nextIdx(1), -1);
  p.opt({ aRep: 1 });
  assert.equal(p.nextIdx(1), 0);
});

test('urutan acak adil: tiap trek sama seringnya jadi trek pertama sesudah trek yang diputar', () => {
  const N = 6, RUNS = 12000, cnt = new Array(N).fill(0);
  for (let r = 0; r < RUNS; r++) {
    const p = make(), A = series('a', N);
    p.set(A, A.eps[0]);
    cnt[p.nextIdx(1)]++;
  }
  assert.equal(cnt[0], 0);
  const exp = RUNS / (N - 1);
  // dengan sort(random) trek tertentu bisa meleset jauh dari rata-rata; Fisher-Yates tetap dekat (batas longgar supaya tes tidak acak gagal)
  for (let k = 1; k < N; k++) assert.ok(Math.abs(cnt[k] - exp) < exp * 0.15, `trek ${k}: ${cnt[k]} kali, harapan sekitar ${exp}`);
});

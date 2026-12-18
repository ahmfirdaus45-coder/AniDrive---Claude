// Pulihkan cadangan: penyimpanan penuh tidak lagi dilaporkan sebagai "File cadangan tidak valid",
// dan data yang sudah ada tidak setengah tertimpa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, load } from './_util.mjs';

// localStorage tiruan yang penuh setelah `room` karakter
function fakeLS(init, room) {
  const m = new Map(Object.entries(init));
  const size = () => [...m].reduce((a, [k, v]) => a + k.length + v.length, 0);
  return {
    m,
    getItem: k => (m.has(k) ? m.get(k) : null),
    removeItem: k => m.delete(k),
    setItem(k, v) {
      const prev = m.get(k);
      m.set(k, String(v));
      if (size() > room) {
        prev == null ? m.delete(k) : m.set(k, prev);
        const e = new Error('quota'); e.name = 'QuotaExceededError'; e.code = 22; throw e;
      }
    },
  };
}

test('cadangan normal ditulis semua; kunci yang dilewati (token, cache) tetap tidak disentuh', () => {
  const { bkApply } = load(['BK_SKIP', 'bkApply']);
  const ls = fakeLS({ lk2_tok: 'rahasia' }, 1e9);
  const r = bkApply(ls, { lk2_list: '["a"]', lk2_listAt: '5', lk2_tok: 'lain', lk2_cache: 'x', bukan: '1', lk2_rate: { a: 1 } }, 777);
  assert.deepEqual(r, { ok: true });
  assert.equal(ls.getItem('lk2_list'), '["a"]');
  assert.equal(ls.getItem('lk2_listAt'), '777');
  assert.equal(ls.getItem('lk2_tok'), 'rahasia');
  assert.equal(ls.getItem('lk2_cache'), null);
  assert.equal(ls.getItem('bukan'), null);
  assert.equal(ls.getItem('lk2_rate'), null, 'nilai bukan teks dilewati, bukan ditulis "[object Object]"');
});

test('penyimpanan penuh di tengah jalan: dilaporkan penuh dan isi lama dikembalikan', () => {
  const { bkApply } = load(['BK_SKIP', 'bkApply']);
  const init = { lk2_list: '["lama"]', lk2_prog: '{}' };
  const ls = fakeLS(init, 120);
  const r = bkApply(ls, { lk2_list: '["baru"]', lk2_new: 'y', lk2_prog: 'x'.repeat(500) }, 1);
  assert.equal(r.ok, false);
  assert.equal(r.full, true);
  assert.deepEqual(Object.fromEntries(ls.m), init);
});

test('pulihkan memakai bkApply dan punya pesan sendiri untuk penyimpanan penuh', () => {
  const s = html();
  assert.match(s, /const r=bkApply\(localStorage,o\.data,Date\.now\(\)\)/);
  assert.match(s, /r\.full\?'Penyimpanan data AniDrive di perangkat ini penuh/);
  // "tidak valid" hanya untuk file yang memang rusak (dibaca/diurai sebelum ada yang ditulis)
  const imp = s.slice(s.indexOf('function backupImport('), s.indexOf('i.click()}', s.indexOf('function backupImport(')));
  assert.equal(imp.split("toast('File cadangan tidak valid')").length, 2);
  assert.ok(imp.indexOf("toast('File cadangan tidak valid')") < imp.indexOf('bkApply('));
});

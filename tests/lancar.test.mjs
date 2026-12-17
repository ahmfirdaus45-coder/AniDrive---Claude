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

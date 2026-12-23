// Pembaca layar: tombol yang bisa nyala/mati (Daftarku, nilai, bisukan klip) mengumumkan keadaannya (aria-pressed),
// dan tombol Nilai mengumumkan apakah pilihan nilainya sedang terbuka (aria-expanded).
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

test('tombol nilai: hanya nilai yang dipilih aria-pressed="true"', () => {
  const src = html();
  const code = ['RL', 'RI', 'rateBtns'].map(n => extractConst(src, n)).join('\n').replace(/TDOWN|THUP|LOVE/g, "''") + '\nreturn rateBtns;';
  const mk = r => new Function('rates', code)(r);
  const h = mk({ a: 1 })('a');
  assert.equal((h.match(/aria-pressed="true"/g) || []).length, 1);
  assert.match(h, /data-srate="1" aria-label="Suka" aria-pressed="true"/);
  assert.equal((mk({})('a').match(/aria-pressed="false"/g) || []).length, 3);
});

test('Daftarku di pemutar, detail, dan klip membawa aria-pressed, dan klip ikut diperbarui saat ditekan', () => {
  const s = html();
  assert.match(s, /<button data-tog="\$\{esc\(s\.id\)\}" aria-label="Daftarku" aria-pressed="\$\{inL\}">/);
  assert.match(s, /<div class="acts"><button data-tog="\$\{esc\(s\.id\)\}" aria-pressed="\$\{inL\}">/);
  assert.match(s, /<button class="cbtn" data-tog="\$\{esc\(x\.s\.id\)\}" aria-label="Daftarku" aria-pressed="\$\{inL\}">/);
  assert.match(s, /x\.innerHTML=i<0\?CHECK:PLUS;x\.setAttribute\('aria-pressed',String\(i<0\)\)/);
});

test('tombol bisukan klip: aria-pressed mengikuti keadaan suara di semua jalur', () => {
  const s = html();
  assert.match(s, /data-cmute aria-label="Bisukan" aria-pressed="\$\{clMuted\}"/);
  assert.match(s, /x\.innerHTML=clMuted\?MUTE:SOUND;x\.setAttribute\('aria-pressed',String\(clMuted\)\)/);
  assert.match(s, /x\.innerHTML=MUTE;x\.setAttribute\('aria-pressed','true'\)/);
  assert.doesNotMatch(s, /data-cmute aria-label="Suara"/);
});

test('tombol Nilai di detail: aria-expanded ikut pilihan nilai yang dibuka/ditutup', () => {
  const s = html();
  assert.ok(s.includes('<button data-rpop aria-expanded="${rpOpen===s.id}" aria-controls="rpop">'));
  assert.ok(s.includes("r.hidden=!r.hidden;rpOpen=r.hidden?'':curSid;b.setAttribute('aria-expanded',String(!r.hidden))"));
  assert.ok(s.includes(`<div class="rpop" id="rpop"\${rpOpen===s.id?'':' hidden'}>`));
});

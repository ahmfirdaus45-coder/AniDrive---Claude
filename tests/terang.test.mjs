// Mode terang: bagian pemutar yang menyatu dengan video tetap gelap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const css = () => [...html().matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

test('pemutar HP tegak mode terang: pita di atas video hitam, bukan putih', () => {
  const c = css();
  // selektor ini juga dipakai aturan color; ambil yang membawa latar
  const r = [...c.matchAll(/html\.light \.player:not\(\.land\)\{([^}]*)\}/g)].map(m => m[1]).find(b => /background:/.test(b));
  assert.ok(r, 'aturan pita hitam mode terang hilang');
  // tinggi pita = jarak atas pemutar (48px + area status bar), jadi harus sama persis
  assert.match(c, /\}\.player:not\(\.land\)\{padding-top:calc\(48px \+ var\(--st\)\)\}/);
  assert.match(r, /background:linear-gradient\(#000 0 calc\(48px \+ var\(--st\)\),var\(--bg\) 0\)/);
  // bayangan yang menutup bagian atas saat video menempel di atas (daftar episode digeser) juga hitam
  assert.match(r, /--pbg:#000/);
});

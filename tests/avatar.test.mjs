// Avatar & nama akun: saat userinfo gagal (offline), tampilkan email tersimpan, bukan "?".
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

test('avatar memakai email tersimpan kalau userinfo gagal', () => {
  const s = html();
  const m = s.match(/const who=\(\)=>([^;]+);/);
  assert.ok(m, 'fungsi who hilang');
  const store = { lk2_hint: JSON.stringify('iyos@contoh.id') };
  const ld = (k, d) => (k in store ? JSON.parse(store[k]) : d);
  let user = null;
  const who = new Function('ld', 'getUser', `return ()=>{const user=getUser();return ${m[1]}}`)(ld, () => user);
  assert.equal((who() || '?')[0].toUpperCase(), 'I');
  user = 'lain@contoh.id';
  assert.equal(who(), 'lain@contoh.id');
  delete store.lk2_hint; user = null;
  assert.equal((who() || '?')[0].toUpperCase(), '?');
  assert.match(s, /\$\('av'\)\.textContent=\(who\(\)\|\|'\?'\)\[0\]\.toUpperCase\(\)/);
});

test('who() hanya untuk tampilan: login tetap memakai user dari userinfo', () => {
  const s = html();
  // tombol Masuk tetap memutuskan consent dari user, bukan dari email tersimpan
  assert.match(s, /requestToken\(user\?'':'consent'\)/);
  assert.doesNotMatch(s, /user=ld\('lk2_hint'/);
  assert.doesNotMatch(s, /\$\{user\?esc\(user\)/);
});

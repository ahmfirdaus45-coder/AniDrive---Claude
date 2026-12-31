// Sumber Awanku Drive: AniDrive tidak boleh membuka popup login Google sendiri. Dulu setiap ketukan (dan tombol Putar)
// memanggil tokFresh, yang meminta token Google baru begitu token lama tinggal < 10 menit; token Google habis tiap jam,
// jadi popup login Google terus muncul walau konten, riwayat, dan thumbnail sudah lewat Telegram.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
function mk(awk, store = { lk2_signed: 1 }) {
  const calls = [];
  const env = {
    isAwk: () => awk, ld: (k, d) => (k in store ? store[k] : d), tokW: null, token: null, tokExp: 0, tokTry: 0, needTap: false,
    requestToken: (p) => { calls.push(p); return Promise.resolve('t'); }, boot: () => {}, $: () => ({ classList: { remove() {} } }),
  };
  const fn = new Function(...Object.keys(env), extractConst(src, 'tokFresh') + '\nreturn tokFresh;')(...Object.values(env));
  return { fn, calls };
}

test('tokFresh: sumber Awanku tidak meminta token Google sama sekali', () => {
  const a = mk(true);
  a.fn(10); a.fn(999);
  assert.deepEqual(a.calls, []);
});

test('tokFresh: sumber Google Drive tetap memperbarui token seperti biasa', () => {
  const g = mk(false);
  g.fn(10);
  assert.deepEqual(g.calls, ['']);
  const out = mk(false, {}); // belum pernah masuk
  out.fn(10);
  assert.deepEqual(out.calls, []);
});

test('rak YouTube (pakai API key) tidak menunggu token Google saat sumbernya Awanku', () => {
  assert.match(src, /async function ytBg\(\)\{await ytCek\(\);if\(!ytHas\(\)\)return;if\(!token&&!isAwk\(\)\)return setTimeout\(ytBg,5000\);/);
});

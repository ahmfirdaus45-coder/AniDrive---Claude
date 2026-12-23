// Awanku Drive (api/anidrive) hanya menjawab domain AniDrive yang diizinkan. Sesudah domain diganti, penolakan CORS
// dulu tampil sebagai "tidak bisa dihubungi. Cek internet." Sekarang pesannya menyebut izin domain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
function setup(fetchImpl, store = {}) {
  const calls = [];
  const env = {
    AWK_CFG: 'https://awanku-drive.vercel.app/api/anidrive',
    location: { host: 'layarku-ani-drive.vercel.app' },
    ld: (k, d) => (k in store ? store[k] : d), sv: (k, v) => { store[k] = v; },
    fetch: async (u, o = {}) => { calls.push(o.mode || 'cors'); return fetchImpl(o); },
  };
  const code = extractConst(src, 'awkDeny') + 'async ' + extractConst(src, 'tgCfg') + 'return {tgCfg};';
  return { ...new Function(...Object.keys(env), code)(...Object.values(env)), calls, store };
}

test('CORS ditolak tapi server terjangkau -> pesan izin domain dengan alamat yang dipakai', async () => {
  const { tgCfg, calls } = setup(o => { if (o.mode === 'no-cors') return { ok: false, status: 0 }; throw new TypeError('Failed to fetch'); });
  await assert.rejects(tgCfg(), e => /belum mengizinkan alamat layarku-ani-drive\.vercel\.app/.test(e.message));
  assert.deepEqual(calls, ['cors', 'no-cors']);
});

test('benar-benar offline -> tetap pesan cek internet', async () => {
  const { tgCfg } = setup(() => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(tgCfg(), /tidak bisa dihubungi\. Cek internet/);
});

test('HTTP 403 dengan header CORS -> pesan izin domain; 503 & lainnya tetap', async () => {
  await assert.rejects(setup(() => ({ ok: false, status: 403 })).tgCfg(), /belum mengizinkan alamat/);
  await assert.rejects(setup(() => ({ ok: false, status: 503 })).tgCfg(), /belum diatur/);
  await assert.rejects(setup(() => ({ ok: false, status: 500 })).tgCfg(), /HTTP 500/);
});

test('berhasil -> disimpan; tersimpan -> tidak fetch lagi', async () => {
  const s = setup(() => ({ ok: true, status: 200, json: async () => ({ apiId: 1, apiHash: 'a'.repeat(32) }) }));
  assert.equal((await s.tgCfg()).apiId, 1);
  assert.equal(s.store.lk2_tgcfg.apiId, 1);
  const t = setup(() => { throw new Error('jangan fetch'); }, { lk2_tgcfg: { apiId: 2, apiHash: 'b' } });
  assert.equal((await t.tgCfg()).apiId, 2);
  assert.equal(t.calls.length, 0);
});

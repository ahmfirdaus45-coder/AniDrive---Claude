// Telegram belum bisa dihubungi saat AniDrive dibuka (hasil 'offline'): dulu hasil itu disimpan selamanya, jadi riwayat,
// cek judul baru dan thumbnail (yang menunggu 'ok') berhenti sampai app ditutup. Sekarang dicek lagi paling cepat tiap 20 detik.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
function setup({ init = 'offline', me = 'ok' } = {}) {
  let now = 1_000_000;
  const calls = [], store = { lk2_tgs: 'sesi', lk2_tgc: '1:2' }, lost = [];
  const env = {
    TG: { w: null, seq: 0, calls: new Map(), st: null, off: 0 },
    Date: { now: () => now },
    tgCfg: async () => ({ apiId: 1, apiHash: 'h' }),
    ld: (k, d) => (k in store ? store[k] : d), sv: (k, v) => { store[k] = v; },
    tgLost: () => { lost.push(1); env.TG.st = null; },
    tgCall: async (fn) => {
      calls.push(fn);
      if (fn === 'init') return init;
      if (fn === 'open') return '1:2';
      if (fn === 'me') { if (me === 'ok') return { name: 'x' }; if (me === 'lost') throw Object.assign(new Error('x'), { lost: true }); throw new Error('timeout'); }
    },
    setTimeout: (f, ms) => { const h = setTimeout(f, ms); h.unref(); return h; },
  };
  const code = extractConst(src, 'tgStart') + extractConst(src, 'tgRecheck') + 'return {tgStart};';
  const { tgStart } = new Function(...Object.keys(env), code)(...Object.values(env));
  return { tgStart, calls, lost, env, tick: ms => { now += ms; } };
}
const flush = () => new Promise(r => setTimeout(r, 5));

test('offline lalu internet kembali: sesudah 20 detik jadi ok', async () => {
  const t = setup();
  assert.equal(await t.tgStart(), 'offline');
  await flush();
  assert.equal(await t.tgStart(), 'offline', 'belum 20 detik: tidak mencoba lagi');
  assert.ok(!t.calls.includes('me'));
  t.tick(21000);
  assert.equal(await t.tgStart(), 'ok');
  assert.deepEqual(t.calls.filter(c => c === 'me' || c === 'init').length, 2, 'satu init, satu getMe; tidak login ulang');
  await flush();
  t.tick(60000);
  assert.equal(await t.tgStart(), 'ok');
  assert.equal(t.calls.filter(c => c === 'me').length, 1, 'sudah ok: tidak dicek lagi');
});

test('masih offline: tetap offline, dicoba lagi nanti', async () => {
  const t = setup({ me: 'fail' });
  await t.tgStart(); await flush();
  t.tick(21000);
  assert.equal(await t.tgStart(), 'offline');
  await flush();
  t.tick(21000);
  assert.equal(await t.tgStart(), 'offline');
  assert.equal(t.calls.filter(c => c === 'me').length, 2);
});

test('login dicabut saat dicek lagi: tgLost dipanggil', async () => {
  const t = setup({ me: 'lost' });
  await t.tgStart(); await flush();
  t.tick(21000);
  assert.equal(await t.tgStart(), 'lost');
  assert.equal(t.lost.length, 1);
});

test('tersambung sejak awal: tidak pernah cek ulang', async () => {
  const t = setup({ init: 'ok' });
  assert.equal(await t.tgStart(), 'ok');
  await flush(); t.tick(99000);
  assert.equal(await t.tgStart(), 'ok');
  assert.ok(!t.calls.includes('me'));
});

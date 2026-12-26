// Putaran cek 26 Des 23.21 WIB: Jadwal tayang.
// (1) Dulu jdFetch berhenti di halaman 6 (300 episode) walau AniList masih punya halaman berikutnya, jadi hari-hari terakhir
//     terpotong diam-diam. Kini sampai 15 halaman, dan kalau tetap belum habis hari terakhir yang baru sebagian dibuang.
// (2) Judul koleksi dulu hanya dicocokkan lewat ID MyAnimeList; judul yang di AniList belum punya idMal tak ditandai "Di koleksimu".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst, load } from './_util.mjs';

const src = html();
const jdFetchSrc = 'async ' + extractConst(src, 'jdFetch');
const mkFetch = (pages, opt = {}) => {
  const asked = [];
  const f = async (u, o) => {
    const p = JSON.parse(o.body).variables.p; asked.push(p);
    if (opt.fail && p === opt.fail) return { ok: false, status: 429, headers: { get: () => '0' } };
    const l = pages[p - 1] || [];
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ data: { Page: { pageInfo: { hasNextPage: p < (opt.more ?? pages.length) }, airingSchedules: l } } }) };
  };
  return { f, asked };
};
const run = (fetch) => new Function('fetch', `const alWait=async()=>{},JD_Q='q';${extractConst(src, 'jdDayK')}\n${extractConst(src, 'jdCut')}\n${jdFetchSrc}\nreturn jdFetch;`)(fetch);
// 50 episode per halaman, satu per 50 menit mulai 26 Des 00.00 WIB
const T0 = Date.UTC(2026, 11, 25, 17) / 1000;
const pageOf = (p, n = 50) => Array.from({ length: n }, (_, i) => ({ airingAt: T0 + ((p - 1) * 50 + i) * 3000, episode: 1, media: { id: (p - 1) * 50 + i + 1, idMal: 0, isAdult: false, title: { romaji: 'x' } } }));

test('jadwal lebih dari 300 episode tetap terbaca utuh (dulu berhenti di halaman 6)', async () => {
  const pages = Array.from({ length: 8 }, (_, i) => pageOf(i + 1, i === 7 ? 20 : 50));
  const { f, asked } = mkFetch(pages);
  const out = await run(f)(T0 * 1000);
  assert.equal(asked.length, 8);
  assert.equal(out.length, 370);
});

test('daftar masih berlanjut sesudah batas halaman: hari terakhir yang baru sebagian dibuang', async () => {
  const pages = Array.from({ length: 15 }, (_, i) => pageOf(i + 1));
  const { f, asked } = mkFetch(pages, { more: 99 });
  const out = await run(f)(T0 * 1000);
  assert.equal(asked.length, 15);
  const day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const last = day(T0 * 1000 + 749 * 3000 * 1000);
  assert.ok(out.length < 750 && out.length > 600);
  assert.ok(!out.some(x => day(x.t) === last), 'hari terpotong tidak ikut');
});

test('halaman gagal dimuat (429 terus): hari terakhir yang terpotong juga dibuang', async () => {
  const pages = Array.from({ length: 4 }, (_, i) => pageOf(i + 1));
  const { f } = mkFetch(pages, { fail: 3 });
  const out = await run(f)(T0 * 1000);
  const day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const last = day((T0 + 99 * 3000) * 1000);
  assert.ok(out.length && !out.some(x => day(x.t) === last));
});

test('daftar lengkap tidak dipotong; semua di satu hari tetap ditampilkan', () => {
  const { jdCut, jdDayK } = new Function(`${extractConst(src, 'jdDayK')}\n${extractConst(src, 'jdCut')}\nreturn {jdCut,jdDayK};`)();
  const l = [{ t: 1 }, { t: 2 }];
  assert.equal(jdCut(l, false), l);
  assert.equal(jdCut(l, true).length, 2);
  assert.equal(typeof jdDayK, 'function');
});

test('judul koleksi dicocokkan lewat ID AniList walau idMal kosong', () => {
  const { jdGroup } = load(['jdGroup']);
  const now = Date.UTC(2026, 11, 26, 10);
  const items = [{ t: now + 36e5, e: 2, id: 777, mal: 0, tt: 'Donghua baru' }, { t: now + 2 * 36e5, e: 3, id: 5, mal: 42, tt: 'Lama' }];
  const mine = new Map([['a777', { id: 'awk_a', title: 'Punyaku' }], [42, { id: 'awk_b', title: 'Lewat MAL' }]]);
  const g = jdGroup(items, mine, now);
  assert.equal(g[0].l[0].s.id, 'awk_a');
  assert.equal(g[0].l[1].s.id, 'awk_b');
  assert.match(src, /mine\.set\(a,s\)/);
  assert.match(src, /!tmCat\(s\)&&alAni\(s\)\?'a'\+m\.id/);
});

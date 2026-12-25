// Garis progres ala Netflix yang ikut tersinkron + sampul cadangan AniList (bukan MyAnimeList yang buram).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const src = html();
test('kiriman riwayat: pertama 8 dtk, lalu paling sering 1 menit sekali (tidak ditunda terus selama menonton)', () => {
  const syncWait = new Function(extractConst(src, 'syncWait') + 'return syncWait')();
  assert.equal(syncWait(1e12, 0), 8000);
  assert.equal(syncWait(1e12, 1e12), 60000);
  assert.equal(syncWait(1e12, 1e12 - 30000), 30000);
  assert.match(src, /function syncSoon\(\)\{if\(!syncOk\|\|syncT\)return;/);
  assert.match(src, /syncT=0;pushAt=Date\.now\(\);/);
});
test('garis progres juga di daftar episode panel pemutar', () => {
  const m = src.match(/function epsPanel\(\)\{[\s\S]*?\n/)[0];
  assert.match(m, /class="bar"/);
});
test('riwayat dari perangkat lain masuk: halaman judul yang terbuka digambar ulang', () => {
  const m = src.match(/function syncApply\(d\)\{[\s\S]*?\n(?:.*\n){0,8}?.*sv\('lk2_prog',prog\).*\n/)[0];
  assert.match(m, /sheetKind==='series'&&curSid\)redraw\(\)/);
});
test('buka halaman judul mengambil riwayat terbaru (maks 1 menit sekali)', () => {
  assert.match(src, /function openSeries\(id,np\)\{[^\n]*if\(!np\)\{setTimeout\(syncPeek,600\)/);
  let loads = 0; const app = { hidden: false };
  const f = new Function('syncCan', '$', 'syncLoad', 'Date', 'let syncAt=0;' + extractConst(src, 'syncPeek') + 'return{p:syncPeek,set at(v){syncAt=v}}');
  const now = 1e12, o = f(() => true, () => app, () => loads++, { now: () => now });
  o.at = now - 30000; o.p(); assert.equal(loads, 0);
  o.at = now - 61000; o.p(); assert.equal(loads, 1);
});
test('cover MyAnimeList lama diganti cover AniList lewat ID MAL', async () => {
  const AL = { a: { m: { id: 'mal5', mal: 5, t: 'Judul', p: 'https://cdn.myanimelist.net/images/anime/1/5l.webp' } }, b: { m: { id: 'mal9', mal: 9, p: 'https://cdn.myanimelist.net/x.jpg' } }, c: { m: { id: 7, mal: 7, p: 'https://s4.anilist.co/x.jpg' } } };
  const asked = [];
  const alByMal = async ids => { asked.push(...ids); return new Map([[5, { id: 55 }]]); };
  const alMeta = m => ({ id: m.id, t: 'Baru', p: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx55.jpg', d: 'sinopsis' });
  const f = new Function('AL', 'alByMal', 'alMeta', 'sv', extractConst(src, 'malPic') + 'async ' + extractConst(src, 'alHiRes') + 'return alHiRes');
  const n = await f(AL, alByMal, alMeta, () => {})();
  assert.equal(n, 1);
  assert.deepEqual(asked, [5, 9]);
  assert.match(AL.a.m.p, /anilist\.co/);
  assert.equal(AL.a.m.t, 'Judul');
  assert.equal(AL.b.m.hr, 1, 'tidak ada di AniList: tidak dicari lagi');
  assert.equal(AL.c.m.hr, undefined);
});
test('hasil Jikan (MyAnimeList) ditukar ke data AniList yang jernih', async () => {
  const jk = { id: 'mal5', idMal: 5, coverImage: { extraLarge: 'https://cdn.myanimelist.net/l.webp' } };
  const al = { id: 55, idMal: 5, coverImage: { extraLarge: 'https://s4.anilist.co/xl.jpg' } };
  const f = new Function('alClean', 'ktFetch', 'jkFetch', 'alPick', 'alWait', 'alByMal', 'async ' + extractConst(src, 'altFind') + 'return altFind');
  const altFind = f(q => ({ q, y: '' }), async () => [], async () => [jk], l => l[0] || null, async () => {}, async () => new Map([[5, al]]));
  assert.equal(await altFind(['Judul']), al);
  const g = f(q => ({ q, y: '' }), async () => [], async () => [jk], l => l[0] || null, async () => {}, async () => new Map());
  assert.equal(await g(['Judul']), jk, 'tidak ada di AniList: tetap pakai yang ada');
});
test('jadwal tayang pakai cover AniList ukuran large', () => {
  assert.match(src, /coverImage\{large medium\}/);
});

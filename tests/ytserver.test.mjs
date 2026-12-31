// Iyos 31 Des: API key YouTube disimpan di server, tidak diisi per perangkat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { html, inlineScripts } from './_util.mjs';
const h = createRequire(import.meta.url)('../api/yt.js');
const call = async (query, { site = 'same-origin', key = 'RAHASIA', reply = { ok: true, status: 200, json: async () => ({ items: [1] }) } } = {}) => {
  const seen = [], old = globalThis.fetch; globalThis.fetch = async u => { seen.push(new URL(u)); return reply; };
  if (key) process.env.YOUTUBE_API_KEY = key; else delete process.env.YOUTUBE_API_KEY;
  const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.b = b; } };
  try { await h({ method: 'GET', headers: { 'sec-fetch-site': site, host: 'x' }, query }, res); } finally { globalThis.fetch = old; delete process.env.YOUTUBE_API_KEY; }
  return { st: res.statusCode, b: res.b, seen, cc: res.h['Cache-Control'] };
};
test('permintaan yang dipakai AniDrive diteruskan dengan kunci server', async () => {
  for (const q of [{ p: 'channels', part: 'id', forHandle: '@AniOneAsia' }, { p: 'playlists', part: 'snippet,contentDetails', channelId: 'UC0wNSTMWIL3qaorLx0jie6A', maxResults: '50', pageToken: 'CAUQAA' },
    { p: 'playlistItems', part: 'snippet', playlistId: 'PLxSscENEp7JhEF8wUl6HUi7MrAdu9fLDJ' }, { p: 'videos', part: 'player', id: 'dQw4w9WgXcQ,dQw4w9WgXcQ', maxWidth: '1000' }, { p: 'search', part: 'id', type: 'video', q: 'Frieren anime #shorts' }]) {
    const r = await call(q); assert.equal(r.st, 200, q.p); assert.equal(r.seen[0].searchParams.get('key'), 'RAHASIA'); assert.doesNotMatch(r.b, /RAHASIA/); assert.match(r.cc, /s-maxage/);
  }
});
test('yang lain ditolak tanpa menyentuh YouTube', async () => {
  for (const [q, o, st] of [[{ p: 'cek' }, { site: 'cross-site' }, 403], [{ p: 'cek' }, { site: undefined }, 200], [{ p: 'cek' }, { key: '' }, 503], [{ p: 'comments', id: 'x' }, {}, 400], [{ p: 'constructor' }, {}, 400],
    [{ p: 'search', type: 'video', q: 'bebas' }, {}, 400], [{ p: 'videos', id: 'dQw4w9WgXcQ', key: 'lain' }, {}, 400], [{ p: 'videos', id: ['a', 'b'] }, {}, 400], [{ p: 'channels', part: 'id', forHandle: '@lain' }, {}, 400]]) {
    const r = await call(q, o); assert.equal(r.st, st, JSON.stringify(q)); assert.equal(r.seen.length, 0);
  }
});
test('kesalahan YouTube diteruskan alasannya, kuncinya tidak ikut', async () => {
  const r = await call({ p: 'videos', part: 'id', id: 'dQw4w9WgXcQ' }, { reply: { ok: false, status: 403, json: async () => ({ error: { message: 'key RAHASIA', errors: [{ reason: 'quotaExceeded' }] } }) } });
  assert.equal(r.st, 403); assert.match(r.b, /quotaExceeded/); assert.doesNotMatch(r.b, /RAHASIA/); assert.equal(r.cc, 'no-store');
});
test('app: server dulu, kalau kuncinya dicabut kembali ke kunci akun', async () => {
  const src = inlineScripts(html()).join('\n'), i = src.indexOf('async function yget('), f = src.slice(i, src.indexOf('async function yall('));
  const mk = (srv, key, st) => new Function('fetch', 'location', 'sv', `let ytSrv=${srv},ytKey='${key}';const YTA='https://y/';${f};return{yget,srv:()=>ytSrv}`)(async u => { const own = String(u).startsWith('https://a/'); log.push(own ? 's' : 'k'); return own && st !== 200 ? { ok: false, status: st, json: async () => ({ error: { errors: [{ reason: st === 503 ? 'nokey' : 'quotaExceeded' }] } }) } : { ok: true, json: async () => ({ a: 1 }) }; }, { origin: 'https://a' }, () => {});
  let log = []; await mk(1, '', 200).yget('videos', { id: 'x' }); assert.deepEqual(log, ['s']);
  log = []; const x = mk(1, 'K', 503); await x.yget('videos', {}); assert.deepEqual(log, ['s', 'k']); assert.equal(x.srv(), 0);
  log = []; await assert.rejects(mk(1, 'K', 403).yget('videos', {}), e => e.reason === 'quotaExceeded'); assert.deepEqual(log, ['s']);
  log = []; await assert.rejects(mk(0, '', 200).yget('videos', {}), e => e.reason === 'nokey');
});

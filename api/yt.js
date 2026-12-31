// AniDrive: YouTube Data API lewat server sendiri, jadi API key tidak perlu diisi di tiap perangkat (Iyos 31 Des).
// Kuncinya environment variable YOUTUBE_API_KEY di Vercel, tidak pernah dikirim ke browser maupun ditulis di repo.
// Hanya permintaan yang memang dipakai AniDrive yang diteruskan, supaya kuota kunci tidak bisa dipakai untuk hal lain.
const API = 'https://www.googleapis.com/youtube/v3/';
const ID = /^[\w-]{5,64}$/, IDS = /^[\w-]{11}(,[\w-]{11}){0,49}$/, PART = /^[a-zA-Z]+(,[a-zA-Z]+){0,5}$/;
const is = (...v) => x => v.includes(x);
const num = max => x => /^\d{1,4}$/.test(x) && +x <= max;
const base = { part: x => PART.test(x), maxResults: num(50), pageToken: x => /^[\w-]{1,200}$/.test(x) };
// per jalur: parameter yang boleh, yang wajib ada, dan lama simpan di CDN (detik)
const OK = {
  channels: { q: { ...base, forHandle: is('@AniOneAsia', '@AniOneID') }, must: ['forHandle'], age: 604800 },
  playlists: { q: { ...base, channelId: x => ID.test(x) }, must: ['channelId'], age: 1800 },
  playlistItems: { q: { ...base, playlistId: x => ID.test(x) }, must: ['playlistId'], age: 1800 },
  videos: { q: { ...base, id: x => IDS.test(x), maxWidth: num(4000), maxHeight: num(4000) }, must: ['id'], age: 21600 },
  search: {
    q: { ...base, type: is('channel', 'video'), videoDuration: is('short'), videoEmbeddable: is('true'), safeSearch: is('moderate'), q: x => x.length <= 160 && (x === 'Ani-One Asia' || x === 'Ani-One Indonesia' || / anime #shorts$/.test(x)) },
    must: ['q', 'type'], age: 604800,
  },
};

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const fail = (st, reason, message) => { res.setHeader('Cache-Control', 'no-store'); res.statusCode = st; res.end(JSON.stringify({ error: { message: message || reason, errors: [{ reason }] } })); };
  if (req.method !== 'GET') return fail(405, 'method');
  // hanya halaman AniDrive sendiri
  if (req.headers['sec-fetch-site'] !== 'same-origin') return fail(403, 'origin');
  const key = (process.env.YOUTUBE_API_KEY || '').trim();
  if (!key) return fail(503, 'nokey');
  const { p, ...q } = req.query || {};
  if (p === 'cek') { res.setHeader('Cache-Control', 'no-store'); res.statusCode = 200; return res.end('{"ok":1}'); }
  const rule = Object.hasOwn(OK, String(p)) ? OK[p] : null;
  if (!rule || rule.must.some(k => !q[k])) return fail(400, 'query');
  const u = new URL(API + p);
  for (const k of Object.keys(q)) {
    if (!Object.hasOwn(rule.q, k) || typeof q[k] !== 'string' || !rule.q[k](q[k])) return fail(400, 'query');
    u.searchParams.set(k, q[k]);
  }
  u.searchParams.set('key', key);
  try {
    // Referer situs ini: kunci yang dibatasi per situs di Google Cloud tetap jalan
    const r = await fetch(u, { headers: { Accept: 'application/json', Referer: 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host) + '/' }, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) return fail(r.ok ? 502 : r.status, j?.error?.errors?.[0]?.reason || 'youtube', String(j?.error?.message || 'YouTube ' + r.status).replaceAll(key, '***').slice(0, 300));
    res.setHeader('Cache-Control', `public, s-maxage=${rule.age}`);
    res.statusCode = 200;
    res.end(JSON.stringify(j));
  } catch (e) { fail(502, 'youtube'); }
};

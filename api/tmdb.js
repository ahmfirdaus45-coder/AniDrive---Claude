// AniDrive: cari keterangan film di TMDB untuk kategori Sex.
// Kunci API disimpan di Vercel sebagai environment variable TMDB_API_KEY (kunci API v3 atau token baca v4),
// tidak pernah dikirim ke browser. Hasil disimpan sementara di CDN Vercel, bukan di perangkat.
const API = 'https://api.themoviedb.org/3', IMG = 'https://image.tmdb.org/t/p/';

const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9぀-ヿ一-鿿]+/g, ' ').trim();
function score(r, q, y) {
  const qw = new Set(norm(q).split(' ').filter(Boolean));
  let best = 0;
  for (const t of [r.title, r.original_title]) {
    const n = norm(t);
    if (!n) continue;
    if (n === norm(q)) { best = 1; break; }
    const tw = new Set(n.split(' ').filter(Boolean));
    let hit = 0; qw.forEach(w => { if (tw.has(w)) hit++; });
    best = Math.max(best, hit / Math.max(qw.size, tw.size, 1));
  }
  const ry = String(r.release_date || '').slice(0, 4);
  if (y && ry === y) best += 0.25;
  return best;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const fail = (st, e) => { res.setHeader('Cache-Control', 'no-store'); res.statusCode = st; res.end(JSON.stringify({ e })); };
  if (req.method !== 'GET') return fail(405, 'method');
  // hanya untuk halaman AniDrive sendiri, bukan situs lain yang mau numpang kunci
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin') return fail(403, 'origin');
  const key = (process.env.TMDB_API_KEY || '').trim();
  if (!key) return fail(503, 'nokey');
  const q = String((req.query && req.query.q) || '').trim().slice(0, 120);
  const y = /^(19|20)\d\d$/.test(String((req.query && req.query.y) || '')) ? String(req.query.y) : '';
  if (q.length < 2) return fail(400, 'query');
  const bearer = key.startsWith('eyJ');
  const get = async (path, params) => {
    const u = new URL(API + path);
    for (const [k, v] of Object.entries(params || {})) if (v !== '') u.searchParams.set(k, v);
    if (!bearer) u.searchParams.set('api_key', key);
    const r = await fetch(u, { headers: { Accept: 'application/json', ...(bearer ? { Authorization: 'Bearer ' + key } : {}) } });
    if (!r.ok) { const e = new Error('tmdb ' + r.status); e.st = r.status; throw e; }
    return r.json();
  };
  try {
    // k=anime: poster cadangan untuk judul YouTube yang tidak ada di AniList/MyAnimeList/Kitsu. Hanya animasi (genre 16), serial lalu film.
    if (req.query.k === 'anime') {
      let m = null;
      for (const kind of ['tv', 'movie']) {
        const s = await get('/search/' + kind, { query: q, include_adult: 'false', language: 'en-US' });
        const b = (s.results || []).filter(r => r.poster_path && (r.genre_ids || []).includes(16))
          .map(r => ({ ...r, title: r.title || r.name, original_title: r.original_title || r.original_name, release_date: r.release_date || r.first_air_date }))
          .map(r => [r, score(r, q, y)]).filter(x => x[1] >= 0.6).sort((a, c) => c[1] - a[1])[0];
        if (!b) continue;
        const d = b[0];
        m = { id: 'tm' + kind + d.id, t: String(d.title || '').slice(0, 120), o: String(d.original_title || '').slice(0, 120), p: IMG + 'w500' + d.poster_path, d: String(d.overview || '').slice(0, 3000), g: [], sc: Math.round((+d.vote_average || 0) * 10), y: +String(d.release_date || '').slice(0, 4) || 0 };
        break;
      }
      res.setHeader('Cache-Control', 'public, s-maxage=' + (m ? 604800 : 86400));
      res.statusCode = 200;
      return res.end(JSON.stringify({ m }));
    }
    let s = await get('/search/movie', { query: q, include_adult: 'true', language: 'id-ID', year: y });
    if (!(s.results || []).length && y) s = await get('/search/movie', { query: q, include_adult: 'true', language: 'id-ID' });
    const pick = (s.results || []).map(r => [r, score(r, q, y)]).filter(x => x[1] >= 0.5)
      .sort((a, b) => b[1] - a[1] || (b[0].popularity || 0) - (a[0].popularity || 0))[0];
    if (!pick) { res.setHeader('Cache-Control', 'public, s-maxage=86400'); res.statusCode = 200; return res.end(JSON.stringify({ m: null })); }
    const d = await get('/movie/' + pick[0].id, { language: 'id-ID', append_to_response: 'credits' });
    let ov = d.overview || '';
    if (!ov) { try { ov = (await get('/movie/' + pick[0].id, { language: 'en-US' })).overview || ''; } catch (e) {} }
    const m = {
      id: 'tm' + d.id,
      t: String(d.title || d.original_title || '').slice(0, 120),
      p: d.poster_path ? IMG + 'w500' + d.poster_path : '',
      b: d.backdrop_path ? IMG + 'w780' + d.backdrop_path : '',
      d: String(ov).slice(0, 3000),
      g: (d.genres || []).map(g => String(g.name || '')).filter(Boolean).slice(0, 6),
      sc: Math.round((+d.vote_average || 0) * 10),
      y: +String(d.release_date || '').slice(0, 4) || 0,
      st: (d.production_companies || []).map(c => String(c.name || '')).filter(Boolean).slice(0, 2),
      cs: ((d.credits && d.credits.cast) || []).slice(0, 5).map(c => String(c.name || '')).filter(Boolean),
      r: +d.runtime || 0
    };
    res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=86400');
    res.statusCode = 200;
    res.end(JSON.stringify({ m }));
  } catch (e) {
    fail(e.st === 401 ? 503 : 502, e.st === 401 ? 'badkey' : 'tmdb');
  }
};

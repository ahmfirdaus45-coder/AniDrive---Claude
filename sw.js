// AniDrive service worker: streams Drive files into <video>/<img>/<audio> with the user's OAuth token, serves episode thumbnails,
// serves downloaded (offline) files from cache with Range support, and keeps the app shell for offline use.
let TOKEN = '';
const TOK_CACHE = 'layarku-token';
const OFF = 'ad-offline';
const SHELL = 'ad-shell';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'thr' && Array.isArray(e.data.map)) { e.data.map.forEach(([id, f]) => RM.set(String(id), String(f))); mapAt = Date.now(); }
  if (e.data && e.data.type === 'token') {
    TOKEN = e.data.token || '';
    e.waitUntil(caches.open(TOK_CACHE).then(c => c.put('/__token', new Response(TOKEN))));
  }
});

async function getToken() {
  if (TOKEN) return TOKEN;
  try {
    const c = await caches.open(TOK_CACHE);
    const r = await c.match('/__token');
    if (r) TOKEN = await r.text();
  } catch (e) {}
  return TOKEN;
}

async function fromOffline(id, req) {
  try {
    const c = await caches.open(OFF);
    const hit = await c.match('/drive/' + id);
    if (!hit) return null;
    const range = req.headers.get('Range');
    const blob = await hit.blob();
    const type = hit.headers.get('Content-Type') || blob.type || 'application/octet-stream';
    if (!range) return new Response(blob, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(blob.size), 'Accept-Ranges': 'bytes' } });
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    let a = m[1] ? +m[1] : 0, b = m[2] ? +m[2] : blob.size - 1;
    if (!m[1] && m[2]) { a = Math.max(0, blob.size - +m[2]); b = blob.size - 1; }
    b = Math.min(b, blob.size - 1);
    return new Response(blob.slice(a, b + 1, type), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${blob.size}`, 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes' } });
  } catch (e) { return null; }
}

// /thumb/<id>: thumbnail episode. Urutan: hasil ambil frame di perangkat ini → hasil dari perangkat lain (folder data aplikasi)
// → thumbnail bawaan Drive (link baru, karena link lama kedaluwarsa) → 404 supaya halaman memakai poster.
const TH = 'ad-thumbs', TL = new Map(), TX = new Map(), RM = new Map();
let mapAt = 0;
async function thumb(id) {
  const t0 = Date.now(), c = await caches.open(TH);
  const hit = await c.match('/thumb/' + id);
  if (hit) return hit;
  const nf = () => new Response('', { status: 404 });
  const x = TX.get(id) || 0;
  if (x > mapAt && t0 - x < 30 * 60000) return nf();
  const l = TL.get(id);
  if (l && Date.now() - l.t < 45 * 60000) return Response.redirect(l.u, 302);
  const tok = await getToken();
  if (!tok) return nf();
  const H = { Authorization: 'Bearer ' + tok };
  try {
    const fid = RM.get(id);
    if (fid) {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}?alt=media`, { headers: H });
      if (r.ok) {
        const res = new Response(await r.blob(), { headers: { 'Content-Type': 'image/jpeg' } });
        await c.put('/thumb/' + id, res.clone());
        return res;
      }
    }
  } catch (e) {}
  try {
    const j = await (await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=thumbnailLink`, { headers: H })).json();
    if (j.thumbnailLink) {
      const u = j.thumbnailLink.replace(/=s\d+$/, '=w640');
      TL.set(id, { u, t: Date.now() });
      return Response.redirect(u, 302);
    }
  } catch (e) {}
  TX.set(id, t0);
  return nf();
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate' && url.pathname === '/') {
    e.respondWith((async () => {
      try {
        const r = await fetch(e.request);
        if (r.ok) { const c = await caches.open(SHELL); c.put('/', r.clone()); }
        return r;
      } catch (err) {
        const c = await caches.open(SHELL);
        return (await c.match('/')) || Response.error();
      }
    })());
    return;
  }
  if (url.pathname.startsWith('/thumb/')) {
    const id = url.pathname.slice(7).replace(/[^\w-]/g, '');
    e.respondWith(thumb(id));
    return;
  }
  if (!url.pathname.startsWith('/drive/')) return;
  const id = url.pathname.slice(7).replace(/[^\w-]/g, '');
  e.respondWith((async () => {
    const off = await fromOffline(id, e.request);
    if (off) return off;
    const tok = await getToken();
    const headers = new Headers({ Authorization: 'Bearer ' + tok });
    const range = e.request.headers.get('Range');
    if (range) headers.set('Range', range);
    return fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers });
  })());
});

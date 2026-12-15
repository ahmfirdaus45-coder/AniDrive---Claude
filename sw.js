// AniDrive service worker: streams Drive files into <video>/<img>/<audio> with the user's OAuth token,
// serves downloaded (offline) files from cache with Range support, and keeps the app shell for offline use.
let TOKEN = '';
const TOK_CACHE = 'layarku-token';
const OFF = 'ad-offline';
const SHELL = 'ad-shell';
const DRIVE_DEST = new Set(['', 'video', 'audio', 'image', 'track']);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'token') {
    TOKEN = e.data.token || '';
    // token kosong (keluar akun): hapus juga salinan di cache, jangan simpan string kosong
    e.waitUntil(caches.open(TOK_CACHE).then(c => TOKEN ? c.put('/__token', new Response(TOKEN)) : c.delete('/__token')));
  }
});

// beri tahu halaman (yang baru dibuka) bahwa ada versi baru; dicoba beberapa kali karena halaman mungkin belum siap mendengar
async function notifyNew(id) {
  for (let i = 0; i < 6; i++) {
    const list = await self.clients.matchAll({ type: 'window' });
    const t = list.filter(x => !id || x.id === id);
    (t.length ? t : list).forEach(x => x.postMessage({ type: 'shell-new' }));
    await new Promise(r => setTimeout(r, 1500));
  }
}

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

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate' && url.pathname === '/') {
    // Buka app langsung dari salinan tersimpan (tanpa menunggu jaringan), lalu ambil versi terbaru di latar.
    // Kalau versinya berubah, halaman diberi tahu supaya muncul tombol "Muat ulang".
    e.respondWith((async () => {
      const c = await caches.open(SHELL);
      const hit = await c.match('/');
      const net = fetch(e.request).then(async r => {
        if (!r.ok || r.type === 'opaqueredirect') return r;
        const fresh = await r.clone().text();
        const old = hit ? await hit.clone().text() : null;
        await c.put('/', r.clone());
        if (old != null && old !== fresh) await notifyNew(e.resultingClientId || e.clientId);
        return r;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      try { return await net; } catch (err) { return Response.error(); }
    })());
    return;
  }
  if (!url.pathname.startsWith('/drive/')) return;
  // File Drive hanya boleh dimuat sebagai video/audio/gambar/subtitel atau lewat fetch() aplikasi,
  // jangan pernah dibuka sebagai halaman (dokumen/iframe/objek). Kalau dibuka sebagai halaman, file HTML
  // di Drive akan berjalan di domain AniDrive dan bisa membaca token login.
  if (!DRIVE_DEST.has(e.request.destination) || e.request.mode === 'navigate') return;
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

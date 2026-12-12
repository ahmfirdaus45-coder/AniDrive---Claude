// Layarku service worker: streams Drive files into <video>/<img> with the user's OAuth token.
let TOKEN = '';
const TOK_CACHE = 'layarku-token';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('message', e => {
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

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/drive/')) return;
  const id = url.pathname.slice(7).replace(/[^\w-]/g, '');
  e.respondWith((async () => {
    const tok = await getToken();
    const headers = new Headers({ Authorization: 'Bearer ' + tok });
    const range = e.request.headers.get('Range');
    if (range) headers.set('Range', range);
    return fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers });
  })());
});

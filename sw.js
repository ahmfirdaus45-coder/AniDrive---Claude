// AniDrive service worker: streams Drive files into <video>/<img>/<audio> with the user's OAuth token (or, for
// Awanku Drive files "awk_<id>", from Telegram through the page's Web Worker),
// serves downloaded (offline) files from cache with Range support, and keeps the app shell for offline use.
let TOKEN = '';
const TOK_CACHE = 'layarku-token';
const OFF = 'ad-offline';
const SHELL = 'ad-shell';
const ART = 'ad-art';
const DRIVE_DEST = new Set(['', 'video', 'audio', 'image', 'track']);
// Subtitel bawaan MKV: pemindai ada di mkvsub.js (tidak ada di tes vm, jadi dibungkus try).
try { importScripts('/mkvsub.js'); } catch (e) {}
// id file MKV yang sedang diputar -> info trek. Halaman menandai alamat videonya dengan ?mkv=1 (dan mengirim pesan 'mkvwant'),
// karena pesan bisa sampai sesudah permintaan video pertama; tanpa tanda di alamat, subtitel tidak pernah terbaca.
const MKV = new Map();
// hanya file yang diminta halaman yang dipindai; maksimal beberapa sekaligus
function mkvAdd(id, meta) {
  MKV.delete(id); MKV.set(id, meta);
  while (MKV.size > 4) MKV.delete(MKV.keys().next().value);
}

self.addEventListener('install', () => self.skipWaiting());
// Saat service worker baru aktif, salinan app ikut disegarkan: versi lama service worker kadang gagal memperbaruinya,
// jadi tanpa ini app bisa terus terbuka dengan tampilan lama.
async function refreshShell() {
  try {
    const r = await fetch('/', { cache: 'no-cache' });
    if (r.ok && r.type === 'basic') await (await caches.open(SHELL)).put('/', r);
  } catch (e) {}
}
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), refreshShell()])));

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'mkvwant' && e.data.id) {
    // info trek yang sudah terbaca dari aliran video tidak ditimpa pesan yang datang belakangan
    mkvAdd(e.data.id, e.data.meta || MKV.get(e.data.id) || null);
    return;
  }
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
    // hanya ke halaman yang baru dibuka itu; kalau dikirim ke semua, halaman yang sudah dimuat ulang ikut dapat pesan basi
    (id ? list.filter(x => x.id === id) : list).forEach(x => x.postMessage({ type: 'shell-new' }));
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

// Teruskan byte video apa adanya ke pemutar sambil mencatat blok subtitel teks yang lewat
// (tanpa unduhan tambahan). Kalau pemutar membatalkan (lompat waktu), aliran asal ikut dibatalkan.
// Browser mematikan service worker yang menganggur (mis. saat video dijeda), jadi info trek di MKV ikut hilang dan
// subtitel berhenti di tengah film. Halaman masih menyimpannya: tanyakan sekali sebelum memindai potongan tengah file.
function mkvAsk(id, clientId) {
  return new Promise(async res => {
    let ch = null;
    const t = setTimeout(() => { if (ch) ch.port1.close(); res(null); }, 500);
    try {
      const c = clientId && await self.clients.get(clientId);
      if (!c) { clearTimeout(t); return res(null); }
      ch = new MessageChannel();
      ch.port1.onmessage = ev => { clearTimeout(t); ch.port1.close(); res(ev.data || null); };
      c.postMessage({ type: 'mkvask', id }, [ch.port2]);
    } catch (e) {}
  });
}
const MKVSC = new Map(); // id -> { sc, at } pemindai terakhir dan posisi byte sesudahnya
async function tapMkv(id, r, req, clientId) {
  if (!self.MkvSub || !MKV.has(id) || !r || !r.body || !(r.status === 200 || r.status === 206)) return r;
  // Response baru hanya membawa header yang dibuka CORS. Kalau Content-Range tidak terbaca, potongan 206 tanpa
  // Content-Range ditolak pemutar ("format error") dan video tidak bisa diputar sama sekali: serahkan respons asli,
  // subtitel bawaan dilewati untuk potongan ini saja.
  if (r.status === 206 && !r.headers.get('Content-Range')) return r;
  const m = /bytes (\d+)-/.exec(r.headers.get('Content-Range') || '') || /bytes=(\d+)-/.exec(req.headers.get('Range') || '');
  const start = m ? +m[1] : 0;
  // dari tengah file hanya berguna kalau info trek sudah diketahui dari awal file. Respons tetap dibungkus ulang
  // (tanpa dipindai): potongan pertama sudah dibuat SW, dan Chrome menolak potongan berikutnya yang datang langsung
  // dari asal lain (Drive), jadi video MP4 yang dilanjutkan/digeser ke bagian yang belum termuat gagal diputar.
  if (start > 0 && !MKV.get(id)) { const meta = await mkvAsk(id, clientId); if (meta && !MKV.get(id)) MKV.set(id, meta); }
  if (start > 0 && !MKV.get(id)) return new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
  const post = async msg => {
    try {
      const c = clientId && await self.clients.get(clientId);
      (c ? [c] : await self.clients.matchAll({ type: 'window' })).forEach(x => x.postMessage(msg));
    } catch (e) {}
  };
  // potongan ini tepat menyambung potongan sebelumnya (jawaban Awanku dipotong tiap 16 MB): lanjutkan pemindai yang sama,
  // supaya baris subtitel di perbatasan potongan tidak hilang
  const prev = MKVSC.get(id);
  const sc = prev && start > 0 && prev.at === start && !prev.sc.dead ? prev.sc : new self.MkvSub.Scan({
    start, meta: MKV.get(id),
    onHead: meta => { MKV.set(id, meta); post({ type: 'mkvhead', id, meta }); },
    onEv: ev => post({ type: 'mkvsub', id, ev }),
  });
  const cur = { sc, at: start };
  MKVSC.set(id, cur);
  while (MKVSC.size > 2) MKVSC.delete(MKVSC.keys().next().value);
  const ts = new TransformStream({ transform(ch, ctl) {
    // pemindai yang sudah diteruskan permintaan lain tidak diisi lagi dari aliran lama
    const x = MKVSC.get(id);
    if (!x || x === cur || x.sc !== sc) { try { sc.push(ch); } catch (e) {} cur.at += ch.length; }
    ctl.enqueue(ch);
  } });
  return new Response(r.body.pipeThrough(ts), { status: r.status, statusText: r.statusText, headers: r.headers });
}

// simpan salinan logo/ikon; versi lama dari file yang sama (?v= lain) dibuang supaya cache tidak menumpuk
async function keepStatic(url, r) {
  try {
    const c = await caches.open(SHELL);
    for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) await c.delete(k); }
    await c.put(url.pathname + url.search, r);
  } catch (e) {}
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
    // Range di luar ukuran file (mis. bytes=10- untuk file 10 byte): jawab 416 seperti server, bukan 206 dengan Content-Range rusak
    if (a > b) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
    return new Response(blob.slice(a, b + 1, type), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${blob.size}`, 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes' } });
  } catch (e) { return null; }
}

// ---------- Awanku Drive (Telegram) ----------
// Service worker tidak bisa bicara dengan Telegram sendiri (login & koneksi ada di halaman). Tiap potongan diminta ke
// halaman lewat MessageChannel; halaman meneruskannya ke Web Worker Telegram yang menjawab langsung di port itu.
// AWK_IMG_MAX: katalog Iyos kini 180 judul (500+ gambar); batas 400 membuat sampul terus terbuang lalu diunduh ulang
const AWK_IMG = 'ad-awkimg', AWK_CH = 1048576, AWK_SM = 131072, AWK_MAX = 16 * 1048576, AWK_IMG_MAX = 2000;
async function awkClient(e) {
  if (e.clientId) { const c = await self.clients.get(e.clientId); if (c) return c; }
  const all = await self.clients.matchAll({ type: 'window' });
  return all.find(c => c.focused) || all[0] || null;
}
function awkAsk(c, msg) {
  return new Promise((res, rej) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => rej(Object.assign(new Error('timeout'), { status: 504 })), 60000);
    ch.port1.onmessage = ev => {
      clearTimeout(t);
      ch.port1.close();
      const d = ev.data || {};
      if (d.ok) res(d); else rej(Object.assign(new Error(d.err || 'gagal'), { status: d.status || 502 }));
    };
    c.postMessage(Object.assign({ type: 'awk-read' }, msg), [ch.port2]);
  });
}
// "bytes=a-b" -> { a, b } (b = null kalau terbuka), { tail: n } untuk "bytes=-n", null kalau tanpa Range
function awkRange(h) {
  const m = /bytes=(\d*)-(\d*)/.exec(h || '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (m[1] === '') return { tail: +m[2] };
  return { a: +m[1], b: m[2] === '' ? null : +m[2] };
}
async function awkKeep(key, r) {
  try {
    const c = await caches.open(AWK_IMG);
    await c.put(key, r);
    const ks = await c.keys();
    for (const k of ks.slice(0, Math.max(0, ks.length - AWK_IMG_MAX))) await c.delete(k);
  } catch (e) {}
}
// akhir potongan berikutnya: paling besar n byte, tidak melewati batas kelipatannya (syarat Telegram)
function awkEnd(pos, n) {
  while (n > AWK_SM && pos % n) n /= 2;
  return pos - (pos % n) + n - 1;
}
async function awkServe(e, id, th) {
  const rg = e.request.headers.get('Range');
  const img = e.request.destination === 'image' && !rg;
  // ?z=1: salinan gambar sejak 3.1 (diperkecil aplikasi); salinan lama ukuran penuh tidak dipakai lagi dan terbuang sendiri
  // ?w=: lebar gambar yang dibutuhkan kartu (aplikasi 3.2+ memperkecil sesuai lebar itu)
  const w = Math.min(2048, Math.max(0, parseInt(new URL(e.request.url).searchParams.get('w'), 10) || 0));
  const key = '/drive/' + id + (th ? '?th=1' : '?z=1' + (w ? '&w=' + w : ''));
  if (img) { try { const hit = await (await caches.open(AWK_IMG)).match(key); if (hit) return hit; } catch (x) {} }
  const c = await awkClient(e);
  if (!c) return new Response('', { status: 503 });
  try {
    // aplikasi 3.1+: gambar (sampul, banner) diambil mesin Telegram asli dan diperkecil di aplikasi (maks. 1280 px) sebelum
    // sampai ke tampilan, jadi poster besar tidak memakan memori mesin tampilan. Halaman yang tak bisa menjawab img:0 -> jalur biasa.
    if (img && !th) {
      try {
        const d = await awkAsk(c, { id, img: 1, w });
        if (d.img && d.buf && d.buf.byteLength) {
          const r = new Response(d.buf, { headers: { 'Content-Type': d.mime || 'image/jpeg', 'Content-Length': String(d.buf.byteLength) } });
          e.waitUntil(awkKeep(key, r.clone()));
          return r;
        }
      } catch (x) { if (x.status === 404) return new Response('', { status: 404 }); }
    }
    if (th) {
      const d = await awkAsk(c, { id, th: 1 });
      const r = new Response(d.buf, { headers: { 'Content-Type': d.mime || 'image/jpeg', 'Content-Length': String(d.buf.byteLength) } });
      if (img) e.waitUntil(awkKeep(key, r.clone()));
      return r;
    }
    const q = awkRange(rg);
    let a = q && q.a != null ? q.a : 0;
    if (q && q.tail != null) a = Math.max(0, (await awkAsk(c, { id, start: 0, end: 0 })).size - q.tail);
    const want = q && q.b != null ? q.b : Infinity;
    // potongan pertama kecil (sampai batas 128 KB) supaya pemutar langsung dapat data, lalu diteruskan per 1 MB
    const first = await awkAsk(c, { id, start: a, end: Math.min(want, a - (a % AWK_SM) + AWK_SM - 1) });
    const size = first.size;
    if (a >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    // satu jawaban Range maks. 16 MB: browser otomatis meminta lanjutannya, dan lompat waktu tidak menunggu sisa potongan
    const b = Math.min(size - 1, want, q ? a + AWK_MAX - 1 : Infinity);
    let pos = a + first.buf.byteLength, step = AWK_SM;
    const body = new ReadableStream({
      start(ctl) {
        if (first.buf.byteLength) ctl.enqueue(new Uint8Array(first.buf));
        if (pos > b) ctl.close();
      },
      async pull(ctl) {
        if (pos > b) return ctl.close();
        let err;
        for (let t = 0; t < 3; t++) {
          try {
            const d = await awkAsk(c, { id, start: pos, end: Math.min(b, awkEnd(pos, step)) });
            step = Math.min(AWK_CH, step * 2);
            if (!d.buf.byteLength) throw new Error('kosong');
            pos += d.buf.byteLength;
            ctl.enqueue(new Uint8Array(d.buf));
            if (pos > b) ctl.close();
            return;
          } catch (x) { err = x; await new Promise(r => setTimeout(r, 800 * (t + 1))); }
        }
        ctl.error(err);
      },
    }, { highWaterMark: 1 });
    const headers = { 'Content-Type': first.mime || 'application/octet-stream', 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
    if (q) headers['Content-Range'] = `bytes ${a}-${b}/${size}`;
    const r = new Response(body, { status: q ? 206 : 200, headers });
    if (img && size <= 8 * 1048576) e.waitUntil(awkKeep(key, r.clone()));
    return r;
  } catch (err) {
    // lama tunggu dari Telegram (429) diteruskan supaya pesan di pemutar menyebut waktunya
    const w = err.status === 429 && /(\d+) detik/.exec(err.message || '');
    return new Response('', { status: err.status || 502, headers: w ? { 'X-Awk-Wait': w[1] } : {} });
  }
}

// Tombol Download untuk file Awanku Drive (/drive/awk_<id>?dl=1&n=<nama>): file Telegram tidak punya halaman unduhan
// seperti Google Drive, jadi isinya dialirkan dari sini. Selalu sebagai lampiran (attachment, octet-stream, nosniff),
// jadi tidak pernah dibuka sebagai halaman di domain AniDrive walau datang lewat navigasi.
function awkDlName(n, id) {
  const t = String(n || '').replace(/[\u0000-\u001f\u007f"\\/:*?<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
  return t || id;
}
async function awkDownload(e, id, n) {
  const r = (await fromOffline(id, e.request)) || await awkServe(e, id, false);
  if (!r.ok) return new Response('File belum bisa diunduh. Buka AniDrive, pastikan Awanku Drive tersambung, lalu coba lagi.', { status: r.status || 502, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
  const name = awkDlName(n, id);
  const ascii = name.replace(/[^\x20-\x7e]/g, '_');
  const h = new Headers({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  const len = r.headers.get('Content-Length');
  if (len) h.set('Content-Length', len);
  return new Response(r.body, { status: 200, headers: h });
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
      // Isi salinan lama dibaca SEKARANG, sebelum salinan itu diserahkan ke browser. Setelah browser
      // membacanya, hit.clone() gagal ("body already used"), sehingga cache tak pernah diperbarui dan
      // app terus terbuka dengan versi lama tanpa pemberitahuan.
      const oldText = hit ? hit.clone().text().catch(() => null) : Promise.resolve(null);
      const net = fetch(e.request).then(async r => {
        if (!r.ok || r.type === 'opaqueredirect') return r;
        const fresh = await r.clone().text();
        const old = await oldText;
        await c.put('/', r.clone());
        if (old != null && old !== fresh) await notifyNew(e.resultingClientId || e.clientId);
        return r;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      try { return await net; } catch (err) { return Response.error(); }
    })());
    return;
  }
  // Logo, ikon, dan manifest: tetap diambil dari jaringan seperti biasa (logo baru langsung terpakai), tapi salinannya
  // disimpan, jadi saat offline logo di pojok kiri atas tidak tampil sebagai gambar rusak.
  if (e.request.method === 'GET' && /\.(png|ico|webmanifest)$/.test(url.pathname)) {
    e.respondWith((async () => {
      try {
        const r = await fetch(e.request);
        if (r.ok && r.type === 'basic') e.waitUntil(keepStatic(url, r.clone()));
        return r;
      } catch (err) {
        const hit = await (await caches.open(SHELL)).match(url.pathname + url.search);
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }
  // Mesin Telegram (0,7 MB) dan pembaca subtitel: pakai salinan tersimpan supaya app langsung menyambung saat dibuka,
  // versi terbaru diambil di latar untuk pembukaan berikutnya. Alamat berversi (?v=) baru selalu diambil dari jaringan.
  if (e.request.method === 'GET' && url.pathname === '/tg-worker.js') {
    e.respondWith((async () => {
      const hit = await caches.open(SHELL).then(c => c.match(url.pathname + url.search)).catch(() => null);
      const net = fetch(e.request).then(async r => { if (r.ok && r.type === 'basic') await keepStatic(url, r.clone()); return r; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    })());
    return;
  }
  // Sampul bawaan file audio ASMR yang sudah dibaca halaman (disimpan di cache 'ad-art', tidak pernah ke jaringan)
  if (url.pathname.startsWith('/art/')) {
    const id = url.pathname.slice(5).replace(/[^\w-]/g, '');
    e.respondWith(caches.open(ART).then(c => c.match('/art/' + id)).then(r => r || new Response('', { status: 404 })).catch(() => new Response('', { status: 404 })));
    return;
  }
  if (!url.pathname.startsWith('/drive/')) return;
  // File Drive hanya boleh dimuat sebagai video/audio/gambar/subtitel atau lewat fetch() aplikasi,
  // jangan pernah dibuka sebagai halaman (dokumen/iframe/objek). Kalau dibuka sebagai halaman, file HTML
  // di Drive akan berjalan di domain AniDrive dan bisa membaca token login.
  if (e.request.method === 'GET' && url.searchParams.get('dl') === '1' && /^\/drive\/awk_[\w-]+$/.test(url.pathname)) {
    e.respondWith(awkDownload(e, url.pathname.slice(7), url.searchParams.get('n')));
    return;
  }
  if (!DRIVE_DEST.has(e.request.destination) || e.request.mode === 'navigate') return;
  const id = url.pathname.slice(7).replace(/[^\w-]/g, '');
  if (e.request.destination === 'video' && url.searchParams.get('mkv') === '1' && !MKV.has(id)) mkvAdd(id, null);
  // File Awanku Drive (Telegram): byte diambil halaman AniDrive (Web Worker Telegram), bukan dari Google
  if (id.startsWith('awk_')) {
    const th = url.searchParams.get('th') === '1';
    e.respondWith((async () => {
      const off = th ? null : await fromOffline(id, e.request);
      const r = off || await awkServe(e, id, th);
      return e.request.destination === 'video' ? tapMkv(id, r, e.request, e.clientId) : r;
    })());
    return;
  }
  e.respondWith((async () => {
    const off = await fromOffline(id, e.request);
    if (off) return e.request.destination === 'video' ? tapMkv(id, off, e.request, e.clientId) : off;
    const tok = await getToken();
    const headers = new Headers({ Authorization: 'Bearer ' + tok });
    const range = e.request.headers.get('Range');
    if (range) headers.set('Range', range);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers });
    return e.request.destination === 'video' ? tapMkv(id, r, e.request, e.clientId) : r;
  })());
});

// Notifikasi unduhan (Pengaturan Aplikasi > Izinkan Notifikasi): ketuk untuk kembali ke AniDrive.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) return c.focus();
    if (self.clients.openWindow) return self.clients.openWindow('/');
  })());
});

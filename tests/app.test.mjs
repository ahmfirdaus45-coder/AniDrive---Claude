// Tes dasar AniDrive. Jalankan: npm test (atau node --test tests/). Tanpa dependensi.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, read, html, inlineScripts, load, extractConst } from './_util.mjs';

test('semua <script> di index.html bisa diparse (tidak ada salah ketik)', () => {
  const s = inlineScripts(html());
  assert.ok(s.length >= 2);
  s.forEach((code, i) => assert.doesNotThrow(() => new vm.Script(code, { filename: `index.html#script${i}` }), `script ke-${i}`));
});

test('sw.js dan fungsi api/ bisa diparse', () => {
  for (const f of ['sw.js', 'api/tmdb.js', 'api/yt.js', 'api/asisten.js', 'api/admin.js', 'api/_ai.js'])
    assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f);
});

test('nomor season/episode dari nama file', () => {
  const { seOf, epNum } = load(['VIDEXT', 'AUDEXT', 'seOf', 'epNum']);
  assert.deepEqual(seOf('Judul S02E05 1080p.mkv'), { ss: 2, n: 5 });
  assert.deepEqual(seOf('judul s1.e12.mp4'), { ss: 1, n: 12 });
  assert.deepEqual(seOf('Episode 3.mp4'), {});
  assert.equal(epNum('Episode 12.mp4'), 12);
  assert.equal(epNum('Ep.07 [1080p].mkv'), 7);
  assert.equal(epNum('[Grup] Judul - 09.mkv'), 9);
  assert.equal(epNum('Film.mp4'), 9999);
  assert.equal(epNum('Lagu.mp3'), 9999);
  assert.equal(epNum('Judul Ep.12'), 12);
});

test('subtitel dicocokkan ke video yang benar (Ep 1 tidak mengambil subtitel Ep 10)', () => {
  const { subsFor } = load(['base', 'subsFor']);
  const subs = ['Ep 1.srt', 'Ep 1.id.vtt', 'Ep 10.srt', 'Ep 1 - eng.ass'].map((name, i) => ({ id: 's' + i, name }));
  const r = subsFor({ name: 'Ep 1.mkv' }, subs);
  assert.deepEqual(r.map(x => x.id), ['s0', 's1', 's3']);
  assert.deepEqual(r.map(x => x.fmt), ['srt', 'vtt', 'ass']);
  assert.equal(r[1].label, 'ID');
  assert.equal(r[2].label, 'ENG');
});

test('teks dari Drive di-escape sebelum masuk HTML', () => {
  const { esc } = load(['esc']);
  assert.equal(esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  assert.equal(esc(null), '');
});

test('format durasi', () => {
  const { fmt } = load(['fmt']);
  assert.equal(fmt(65), '1:05');
  assert.equal(fmt(3725), '1:02:05');
  assert.equal(fmt(-4), '0:00');
  assert.equal(fmt(NaN), '0:00');
});

test('service worker memotong file offline sesuai Range', async () => {
  const data = new Blob(['0123456789'], { type: 'video/mp4' });
  const ctx = {
    self: { addEventListener() {}, location: { origin: 'https://x' } },
    caches: { open: async () => ({ match: async () => new Response(data, { headers: { 'Content-Type': 'video/mp4' } }) }) },
    Response, Headers, URL, fetch: () => { throw new Error('tidak boleh ke jaringan'); },
  };
  vm.runInNewContext(read('sw.js') + '\nself.fromOffline=fromOffline;', ctx);
  const get = async range => {
    const r = await ctx.self.fromOffline('abc', new Request('https://x/drive/abc', range ? { headers: { Range: range } } : {}));
    return [r.status, r.headers.get('Content-Range'), await r.text()];
  };
  assert.deepEqual(await get(), [200, null, '0123456789']);
  assert.deepEqual(await get('bytes=2-4'), [206, 'bytes 2-4/10', '234']);
  assert.deepEqual(await get('bytes=7-'), [206, 'bytes 7-9/10', '789']);
  assert.deepEqual(await get('bytes=-3'), [206, 'bytes 7-9/10', '789']);
  assert.deepEqual(await get('bytes=5-99'), [206, 'bytes 5-9/10', '56789']);
  // di luar ukuran file: 416, bukan 206 dengan Content-Range 'bytes 10-9/10'
  assert.deepEqual(await get('bytes=10-'), [416, 'bytes */10', '']);
  assert.deepEqual(await get('bytes=50-60'), [416, 'bytes */10', '']);
  assert.deepEqual(await get('bytes=-0'), [416, 'bytes */10', '']);
});

test('service worker membuka app dari salinan tersimpan dan memberi tahu kalau ada versi baru', async () => {
  const store = new Map([['/', new Response('versi-lama')]]), msgs = [], L = {};
  let netBody = 'versi-baru';
  const ctx = {
    self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' }, clients: { matchAll: async () => [{ id: 'c1', postMessage: m => msgs.push(m) }] } },
    caches: { open: async () => ({ match: async k => store.get(k)?.clone(), put: async (k, r) => { store.set(k, r); } }) },
    Response, Headers, URL, setTimeout: f => setTimeout(f, 0),
    fetch: async () => new Response(netBody),
  };
  vm.runInNewContext(read('sw.js'), ctx);
  const open = async () => {
    let resp, bg = [];
    L.fetch({ request: { url: 'https://x/', mode: 'navigate', headers: new Headers() }, resultingClientId: 'c1', respondWith: p => { resp = p; }, waitUntil: p => bg.push(p) });
    const r = await resp; await Promise.all(bg); return r.text();
  };
  assert.equal(await open(), 'versi-lama');          // langsung dari cache
  assert.equal(await store.get('/').clone().text(), 'versi-baru'); // cache diperbarui di latar
  assert.ok(msgs.some(m => m.type === 'shell-new'));
  msgs.length = 0;
  assert.equal(await open(), 'versi-baru');           // buka berikutnya sudah versi baru
  assert.equal(msgs.length, 0);                        // tidak ada yang berubah, tidak ada pemberitahuan
  store.clear();
  assert.equal(await open(), 'versi-baru');           // belum ada cache: ambil dari jaringan
});

test('service worker tetap memperbarui salinan app walau browser sudah membaca salinan lama duluan', async () => {
  // Di HP, browser membaca salinan lama sebelum jaringan menjawab. Dulu hit.clone() lalu gagal ("body already used"),
  // cache tak pernah diperbarui dan app terus terbuka dengan versi lama tanpa pemberitahuan.
  const store = new Map([['/', new Response('versi-lama')]]), msgs = [], L = {};
  let release;
  const gate = new Promise(r => { release = r; });
  const ctx = {
    self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' }, clients: { matchAll: async () => [{ id: 'c1', postMessage: m => msgs.push(m) }] } },
    caches: { open: async () => ({ match: async k => store.get(k)?.clone(), put: async (k, r) => { store.set(k, r); } }) },
    Response, Headers, URL, setTimeout: f => setTimeout(f, 0),
    fetch: async () => { await gate; return new Response('versi-baru'); },
  };
  vm.runInNewContext(read('sw.js'), ctx);
  let resp; const bg = [];
  L.fetch({ request: { url: 'https://x/', mode: 'navigate', headers: new Headers() }, resultingClientId: 'c1', respondWith: p => { resp = p; }, waitUntil: p => bg.push(p) });
  assert.equal(await (await resp).text(), 'versi-lama'); // browser menghabiskan isi salinan lama dulu
  release();                                            // baru jaringan menjawab
  await Promise.all(bg);
  assert.equal(await store.get('/').clone().text(), 'versi-baru');
  assert.ok(msgs.some(m => m.type === 'shell-new'));
});

test('service worker baru menyegarkan salinan app saat aktif', async () => {
  const store = new Map([['/', new Response('versi-lama')]]), L = {};
  const ctx = {
    self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' }, clients: { claim: async () => {} } },
    caches: { open: async () => ({ match: async k => store.get(k)?.clone(), put: async (k, r) => { store.set(k, r); } }) },
    Response, Headers, URL,
    fetch: async () => { const r = new Response('versi-baru'); Object.defineProperty(r, 'type', { value: 'basic' }); return r; },
  };
  vm.runInNewContext(read('sw.js'), ctx);
  const w = []; L.activate({ waitUntil: p => w.push(p) }); await Promise.all(w);
  assert.equal(await store.get('/').clone().text(), 'versi-baru');
});

test('judul di layar kunci/notifikasi saat menonton video', () => {
  const { msMeta } = load(['msMeta']);
  const seri = { title: 'Frieren', cat: 'Anime', eps: [{ name: 'Ep 1' }, { name: 'Ep 2' }] };
  const m = msMeta(seri, seri.eps[1], 'https://x/p.jpg');
  assert.equal(m.title, 'Ep 2');
  assert.equal(m.artist, 'Frieren');
  assert.equal(m.album, 'Anime');
  assert.equal(m.artwork[0].src, 'https://x/p.jpg');
  const film = { title: 'Titanic', eps: [{ name: 'Titanic.mp4' }] };
  const f = msMeta(film, film.eps[0], '');
  assert.equal(f.title, 'Titanic');
  assert.equal(f.artist, 'AniDrive');
  assert.equal(f.artwork[0].src, '/ad-512.png?v=3');
});

test('tombol media diarahkan ke video saat pemutar video terbuka', () => {
  const h = html();
  for (const a of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekbackward', 'seekforward', 'seekto'])
    assert.match(h, new RegExp(`h\\('${a}',[^\\n]{0,60}msVid\\(\\)`), a);
  assert.match(h, /classList\.add\('on'\);renderPrate\(\);msVidMeta\(\);/);
  assert.match(h, /\$\('player'\)\.classList\.remove\('on'\);msRestore\(\);/);
});

test('requestToken: permintaan paralel menunggu satu popup, tanpa ketukan tidak membuka popup', async () => {
  const src = html();
  const fn = n => extractConst(src, n);
  let calls = 0, client = {};
  const mk = (active) => new Function('navigator', 'client', 'onReq', `
    let tokW=null,tokTm=0,token=null,tokExp=0;const SCV=3;
    const ld=()=> '';const localStorage={setItem(){}};const sendTok=()=>{};
    const getTC=async()=>client;client.requestAccessToken=o=>onReq(o);
    ${fn('tokEnd')}
    ${fn('requestToken')}
    return {requestToken, get token(){return token}};`)({ userActivation: { isActive: active } }, client, () => { calls++; });
  const a = mk(true);
  const p1 = a.requestToken(''), p2 = a.requestToken(''), p3 = a.requestToken('');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls, 1);
  client.callback({ access_token: 'T', expires_in: 3600 });
  assert.deepEqual(await Promise.all([p1, p2, p3]), ['T', 'T', 'T']);
  assert.equal(a.token, 'T');
  calls = 0; client = {};
  const b = mk(false);
  await assert.rejects(b.requestToken(''), e => e.type === 'need_gesture');
  assert.equal(calls, 0);
});

test('pemutar ASMR: ikon Daftarku ikut berubah, tombol Berikutnya hidup kalau antrean berisi', () => {
  const h = html();
  assert.ok(!h.includes("ltab==='a'"), 'tab Daftarku ASMR tidak lagi bernama "a"');
  assert.match(h, /\$\('mpnext'\)\.disabled=[^;]*!aQ\.length/);
  assert.match(h, /one\?\(d\?fmt\(d\):s\.aud\?'Audio':'Video'\)/);
});

test('ASMR: sampul utuh di kartu/pemutar, keyboard pemutar penuh, rak Episode terbaru tanpa ASMR', () => {
  const h = html();
  assert.match(h, /aArt=\(s,e\)=>\{const p=aPic\(s,e\);return p\?acImg\(p\)/);
  assert.match(h, /isAsmr\(s\)\?acImg\(posterSrc\(s\)\)/);
  assert.match(h, /function mpKey\(e\)\{[^}]*'Escape'/);
  assert.match(h, /classList\.contains\('mp'\)|\$\('mp'\)\.classList\.contains\('on'\)\)\{mpKey\(e\)/);
  assert.match(h, /const latest=S\.filter\(s=>!isAsmr\(s\)\)/);
});

test('internet putus saat menonton: pesan koneksi, bukan pesan codec, dan lanjut sendiri', () => {
  const src = html();
  // error pemutar meneruskan posisi dan kode error ke cdFail
  assert.match(src, /V\.addEventListener\('error',\(\)=>\{[^}]*cdFail\(curE,V\.currentTime\|\|null,V\.error\?\.code\|\|0\)/);
  // fetch gagal total ditangani sebelum cek kuota/codec
  const body = extractConst(src, 'cdFail');
  assert.ok(body.indexOf('netMsg(e,at)') > 0 && body.indexOf('netMsg(e,at)') < body.indexOf('downloadQuota'), 'putus internet dicek duluan');
  assert.match(src, /addEventListener\('online',/);
  // batas lanjut otomatis: 3x per menit per episode
  const fn = new Function('Date', extractConst(src, 'netRe').replace(/^const/, 'let') + '\n' + extractConst(src, 'netAgain') + '\nreturn netAgain;');
  let now = 1e6; const netAgain = fn({ now: () => now });
  const a = { id: 'a' }, b = { id: 'b' };
  assert.deepEqual([1, 2, 3, 4].map(() => netAgain(a)), [true, true, true, false]);
  assert.equal(netAgain(b), true, 'episode lain dihitung terpisah');
  now += 61000;
  assert.equal(netAgain(b), true);
  assert.equal(netAgain(a), true, 'setelah semenit boleh lagi');
});

test('cari judul lewat judul AniList, studio, dan genre (bukan cuma nama folder)', () => {
  const { sScore, norm } = load(['norm', 'lev', 'fscore', 'GL', 'gLab', 'sScore']);
  const s = { title: 'Kimetsu no Yaiba', cat: 'Anime' };
  const al = { t: 'Demon Slayer: Kimetsu no Yaiba', st: ['ufotable'], g: ['Action', 'Supernatural'] };
  const q = t => norm(t);
  assert.equal(sScore(q('kimetsu'), s, al), 3);
  assert.ok(sScore(q('demon slayer'), s, al) > 2, 'judul Inggris AniList ketemu');
  assert.ok(sScore(q('demon slayer'), s, al) < sScore(q('kimetsu'), s, al), 'nama folder tetap di atas');
  assert.ok(sScore(q('demon slyer'), s, al) > 0, 'salah ketik sedikit tetap ketemu');
  assert.equal(sScore(q('ufotable'), s, al), 1);
  assert.equal(sScore(q('aksi'), s, al), 1);
  assert.equal(sScore(q('demon slayer'), s, null), 0, 'tanpa metadata tidak ada hasil palsu');
  assert.equal(sScore(q('naruto'), s, al), 0);
});

test('timer tidur video: label sisa waktu dan episode berikutnya tidak diputar', () => {
  const { vsLab } = load(['vsLab']);
  const now = 1_000_000;
  assert.equal(vsLab(0, false, now), '');
  assert.equal(vsLab(0, true, now), 'akhir video');
  assert.equal(vsLab(now + 30 * 60000, false, now), '30 mnt');
  assert.equal(vsLab(now + 61000, false, now), '2 mnt');
  assert.equal(vsLab(now + 5000, false, now), '1 mnt');
  const h = html();
  // akhir video (Drive & YouTube) berhenti, bukan lanjut episode berikutnya
  assert.match(h, /V\.addEventListener\('ended',\(\)=>\{[^\n]*if\(vsEOT\)\{vsClear\(\);[^\n]*return\}/);
  assert.match(h, /if\(ev\.data===0\)\{ytSave\(true\);const T=nxTarget\(\);if\(vsEOT\)/);
  // hitung mundur "episode berikutnya" tidak muncul saat timer akhir video aktif
  assert.equal((h.match(/!nxFired&&!vsEOT&&cs!=null/g) || []).length, 2);
  // menutup pemutar mematikan timer
  assert.match(h, /function closeP\(\)\{vsClear\(\);/);
});

test('tandai judul sudah/belum ditonton: Putar pindah ke episode berikutnya, urungkan mengembalikan riwayat', () => {
  const { seenMark, seenBack } = load(['seenMark', 'seenBack']);
  const eps = [{ id: 'a', dur: 1400 }, { id: 'b', dur: 1400 }, { id: 'c' }];
  const now = 1_000_000;
  const P = { a: { t: 600, d: 1400, at: 500, done: false } };
  const on = seenMark(eps, P, true, now);
  assert.deepEqual(Object.keys(on), ['a', 'b', 'c']);
  assert.ok(Object.values(on).every(p => p.done));
  assert.equal(on.a.t, 1400);
  assert.ok(on.c.at > on.b.at && on.b.at > on.a.at, 'episode terakhir paling baru');
  assert.equal(on.c.at, now);
  // hapus tanda: hanya episode yang punya riwayat, dinolkan (bukan dihapus), episode pertama paling baru
  const P2 = { a: on.a, c: on.c };
  const off = seenMark(eps, P2, false, now + 10);
  assert.deepEqual(Object.keys(off), ['a', 'c']);
  assert.ok(Object.values(off).every(p => !p.done && p.t === 0));
  assert.ok(off.a.at > off.c.at);
  // urungkan "tandai ditonton": riwayat lama kembali dengan at terbaru, episode yang tadinya kosong dinolkan
  const cur = { ...P, ...on };
  const back = seenBack(eps, { a: P.a }, cur, now + 20);
  assert.deepEqual(back.a, { t: 600, d: 1400, at: now + 20, done: false });
  assert.ok(!back.b.done && back.b.t === 0 && back.b.at < back.a.at);
  assert.ok(!back.c.done && back.c.t === 0);
  assert.ok(back.a.at > on.c.at, 'lebih baru dari tanda, jadi sync tidak menimpanya');
  const h = html();
  assert.match(h, /<button data-seen="\$\{esc\(s\.id\)\}"/);
  assert.match(h, /else if\(b\.dataset\.seen\)\{/);
});

test('rak beranda tidak balik ke kiri saat beranda dirender ulang di latar', () => {
  const { railKeep, railBack } = load(['railKeep', 'railBack']);
  // DOM tiruan: tiap .row punya h2 (judul rak) dan .rail (yang digeser)
  const mk = rows => ({ querySelectorAll: () => rows.map(([t, x]) => {
    const r = { scrollLeft: x }, h = { textContent: t };
    return { rail: r, querySelector: q => (q === '.rail' ? r : h) };
  }) });
  const lama = mk([['Lanjutkan Menonton', 0], ['Anime', 640], ['Episode terbaru', 0], ['Anime', 120]]);
  const lamaRows = lama.querySelectorAll();
  const keep = rows => ({ querySelectorAll: () => rows });
  const m = railKeep(keep(lamaRows));
  assert.deepEqual(m, { 'Anime#1': 640, 'Anime#2': 120 }, 'judul sama dibedakan urutannya');
  // render ulang: rak baru mulai dari 0, Top 10 muncul di tengah, posisi tetap per judul
  const baru = mk([['Lanjutkan Menonton', 0], ['Top 10 Minggu Ini', 0], ['Anime', 0], ['Episode terbaru', 0], ['Anime', 0]]).querySelectorAll();
  railBack(keep(baru), m);
  assert.deepEqual(baru.map(w => w.rail.scrollLeft), [0, 0, 640, 0, 120]);
  const h = html();
  // beranda memakai setRows (simpan & pulihkan posisi), bukan menimpa #rows langsung
  assert.match(h, /setRows\(\[\['cont',row\('Lanjutkan Menonton'/);
  assert.doesNotMatch(h, /\$\('rows'\)\.innerHTML=row\(/);
  // render ditunda selama rak/chip/sorotan sedang digeser
  assert.match(h, /function renderHome\(\)\{if\(railBusy\(\)\)\{clearTimeout\(rhT\);rhT=setTimeout\(renderHome,RAIL_IDLE\);return\}/);
  assert.match(h, /closest\?\.\('\.rail,\.chips,#slides'\)\)railT=Date\.now\(\)/);
  // chip kategori hanya diganti kalau isinya berubah, posisi gesernya dijaga
  assert.match(h, /if\(ch\.dataset\.h!==chH\)\{const x=ch\.scrollLeft;/);  // tab kategori Daftarku juga menjaga posisi gesernya
  assert.match(h, /const el=\$\('lseg'\),x=el\.scrollLeft;el\.innerHTML=/);
});

test('subtitle YouTube: Indonesia dulu, lalu terjemahan otomatis ke Indonesia, lalu trek bawaan', () => {
  const { ytCcPick } = load(['ccId', 'ccIsId', 'ytCcPick']);
  const en = { languageCode: 'en', kind: '', is_translateable: true }, enA = { languageCode: 'en', kind: 'asr' };
  const idA = { languageCode: 'id', kind: 'asr' }, idO = { languageCode: 'id', kind: '' };
  const TL = [{ languageCode: 'ja', languageName: 'Jepang' }, { languageCode: 'id', languageName: 'Indonesia' }];
  assert.deepEqual(ytCcPick([en, idA, idO], TL, { languageCode: 'en' }), { languageCode: 'id' });
  assert.deepEqual(ytCcPick([en, idA], TL, {}), { languageCode: 'id' });
  assert.equal(ytCcPick([en, idO], TL, { languageCode: 'id' }), null, 'sudah Indonesia, jangan diganti');
  const tr = ytCcPick([enA, en], TL, { languageCode: 'en' });
  assert.equal(tr.languageCode, 'en'); assert.equal(tr.translationLanguage.languageCode, 'id');
  assert.equal(ytCcPick([en], TL, { languageCode: 'en', translationLanguage: { languageCode: 'id' } }), null, 'terjemahan Indonesia sudah jalan');
  assert.equal(ytCcPick([en], [], { languageCode: 'en' }), null, 'tanpa Indonesia & tanpa terjemahan: biarkan trek yang jalan');
  assert.deepEqual(ytCcPick([enA, en], [], {}), { languageCode: 'en' }, 'subtitle mati: nyalakan trek terbaik');
  assert.equal(ytCcPick([], TL, {}), null);
});

test('pemutar YouTube: subtitle wajib nyala, bahasa Indonesia, ukuran Sedang', () => {
  const h = html();
  assert.match(h, /cc_load_policy:1/); assert.match(h, /cc_lang_pref:'id'/); assert.match(h, /hl:'id'/);
  assert.match(h, /setOption\('captions','fontSize',0\)/);
  assert.match(h, /onReady:\(\)=>\{ytFit\(\);ytCc\(\)/);
});

test('cubit zoom YouTube: ikut jari, menempel ke pas/isi layar, subtitle tidak terpotong', () => {
  const { ytFill, ytOrg, pzScale, pzEnd } = load(['ytFill', 'ytOrg', 'pzScale', 'pzEnd']);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-3, `${a} ≈ ${b}`);
  // HP 20:9 (2400x1080): video 16:9 diperbesar 1,25x supaya tanpa garis hitam
  near(ytFill(2400, 1080), 1.25);
  near(ytFill(1920, 1080), 1); // layar 16:9: sudah pas
  near(ytFill(1600, 1200), (16 / 9) / (4 / 3)); // tablet 4:3: isi samping
  // subtitle nyala di layar lebih lebar dari 16:9: potong dari atas saja (jangkar di bawah)
  assert.equal(ytOrg(2400, 1080, true), 100);
  assert.equal(ytOrg(2400, 1080, false), 50, 'tanpa subtitle: potong rata atas-bawah seperti YouTube');
  assert.equal(ytOrg(1600, 1200, true), 50, 'tablet: atas-bawah tidak terpotong');
  // selama mencubit, skala mengikuti jari dengan pantulan halus di ujung
  near(pzScale(1.1, 1, 1.25), 1.1);
  near(pzScale(0.9, 1.25, 1.25), 1.125);
  assert.ok(pzScale(3, 1, 1.25) <= 1.4 && pzScale(3, 1, 1.25) > 1.25);
  assert.ok(pzScale(0.3, 1, 1.25) >= 0.9 && pzScale(0.3, 1, 1.25) < 1);
  // lepas jari: cubit keluar = isi layar, cubit masuk = ukuran asli, cubit kecil = tetap
  assert.equal(pzEnd(1.2, false), true);
  assert.equal(pzEnd(0.8, true), false);
  assert.equal(pzEnd(1.03, false), false);
  assert.equal(pzEnd(0.97, true), true);
  const h = html();
  assert.match(h, /\.ytin\{[^}]*transform-origin:50% var\(--yto,50%\)/);
  assert.match(h, /\.ytin\.pinch\{transition:none\}/);
  // tulisan zoom tidak ditampilkan lagi (Iyos 24 Des), fungsi zoom tetap
  assert.doesNotMatch(h, /Zoom untuk mengisi layar/);
  assert.match(h, /function setZoom\(on\)\{ytZoomVars\(\);\$\('player'\)\.classList\.toggle\('zoom',on\)\}/);
  assert.match(h, /addEventListener\('touchcancel',pinchEnd/);
  // kontrol YouTube tetap disembunyikan
  assert.match(h, /controls:0/);
});

test('sampul ASMR di halaman detail HP: utuh di tengah dengan latar blur', () => {
  const h = html();
  assert.match(h, /\.sheet>\.art\.tall\.aud>img\.ok:not\(\.blur\)\{background:none!important\}/);
  const m = h.match(/@media\(max-width:759px\)\{\.sheet>\.art\.tall\.aud>img\.blur\{display:block\}\.sheet>\.art\.tall\.aud>img:not\(\.blur\)\{margin:0 auto\}\}/);
  assert.ok(m, 'aturan HP untuk sampul ASMR ada');
  // selektor lebih spesifik dari .art>img.blur (yang disembunyikan di HP), jadi latar blur tetap tampil
  assert.ok(h.includes('.art>img.blur'));
});

test('pemutar di HP miring (bukan layar penuh) tidak terdorong ke bawah', () => {
  const h = html();
  const pad = '.player:not(.land){padding-top:calc(48px + var(--st))}';
  const fix = '@media (orientation:landscape) and (max-height:600px){.player:not(.land){padding-top:0}}';
  assert.ok(h.includes(pad));
  // harus setelah aturan padding supaya menang (spesifisitas sama)
  assert.ok(h.indexOf(fix) > h.indexOf(pad), 'aturan miring ada setelah padding pemutar');
});

test('satu suara: ASMR dan video tidak berbunyi bersamaan', () => {
  const src = html();
  const code = ['soloA', 'soloV'].map(n => extractConst(src, n)).join('\n');
  const media = paused => ({ paused, muted: false, pause() { this.paused = true; } });
  const env = (o) => new Function('V', 'A', 'AE', 'YP', 'ytOn', 'mPaused', 'document', code + '\nreturn {soloA,soloV};')(o.V, o.A, o.AE, o.YP, o.ytOn, o.mPaused, o.document);
  const clip = { ...media(false), cls: [], closest: () => ({ classList: { add: c => clip.cls.push(c) } }) };
  const mutedClip = { ...media(false), muted: true, closest: () => null };
  const yt = { n: 0, pauseVideo() { this.n++; } };
  const V = media(false), A = media(false);
  const f = env({ V, A, AE: { id: 'a' }, YP: yt, ytOn: () => true, mPaused: () => false, document: { querySelectorAll: () => [clip, mutedClip] } });
  f.soloA(); // ASMR mulai: video, YouTube, dan klip bersuara dijeda; klip bisu dibiarkan
  assert.equal(V.paused, true);
  assert.equal(yt.n, 1);
  assert.equal(clip.paused, true);
  assert.deepEqual(clip.cls, ['paused']);
  assert.equal(mutedClip.paused, false);
  f.soloV(); // video mulai: ASMR dijeda
  assert.equal(A.paused, true);
  // dipasang untuk semua jalur: event play/volumechange di tahap capture dan YouTube mulai main
  assert.match(src, /document\.addEventListener\('play',e=>\{const t=e\.target;if\(t===A\)soloA\(\);else if\(t instanceof HTMLVideoElement&&!t\.muted\)soloV\(\)\},true\)/);
  assert.match(src, /document\.addEventListener\('volumechange',[^\n]*soloV\(\)\},true\)/);
  assert.match(src, /onStateChange:ev=>\{if\(ev\.data===1\)\{soloV\(\);/);
});

test('ASMR pertama dibuka: lanjut dari posisi yang benar, penanda tidak nempel di ujung saat memuat', () => {
  const src = html();
  const { aResume, aStuck } = load(['aResume', 'aStuck']);
  assert.equal(aResume(undefined), 0);
  assert.equal(aResume({ t: 150, d: 300, done: false }), 148);
  assert.equal(aResume({ t: 295, d: 300, done: false }), 0); // sisa < 10 detik: mulai dari awal
  assert.equal(aResume({ t: 300, d: 300, done: true }), 0);
  assert.equal(aResume({ t: 1, d: 0, done: false }), 0);
  // durasi file belum terbaca: pakai durasi tersimpan (dulu batas bilah 100 sehingga posisi > 100 dtk tampil di ujung)
  const aDur = (A, AE, prog) => new Function('A', 'AE', 'prog', extractConst(src, 'aDur') + '\nreturn aDur();')(A, AE, prog);
  assert.equal(aDur({ duration: NaN }, { id: 'x', dur: 0 }, { x: { t: 1800, d: 3600 } }), 3600);
  assert.equal(aDur({ duration: Infinity }, { id: 'x', dur: 0 }, {}), 0);
  assert.equal(aDur({ duration: 240 }, { id: 'x' }, { x: { d: 3600 } }), 240);
  assert.match(src, /function aUi\(\)\{const d=aDur\(\),at=A\.currentTime\|\|0,t=d\?Math\.min\(at,d\):0/);
  // macet: hanya didorong ulang kalau data sudah ada (readyState >= 3) dan waktu diam 3 kali cek
  assert.equal(aStuck(3, 4), true);
  assert.equal(aStuck(2, 4), false);
  assert.equal(aStuck(5, 1), false);
  assert.match(src, /body\.aload \.mpctl \.big::after/);
});

test('tombol aksi di halaman detail HP: label panjang turun ke baris kedua, tidak bertabrakan', () => {
  const src = html();
  // 5 tombol di layar 390 px = 72 px per tombol; "Download Semua" (85 px) dulu menabrak "Bagikan"/"Antrean" dan terpotong di tepi layar
  const m = /@media\(max-width:(\d+)px\)\{\.acts>\*\{([^}]*)\}\}/.exec(src);
  assert.ok(m, 'aturan .acts>* untuk layar sempit tidak ada');
  assert.ok(+m[1] >= 420, 'harus berlaku di HP (lebar 390-420 px)');
  assert.match(m[2], /white-space:normal/);
  assert.match(m[2], /text-align:center/);
  assert.match(m[2], /min-width:0/);
});

test('tombol bilah bawah pemutar di HP tetap punya nama untuk pembaca layar', () => {
  const src = html();
  // di HP label (Pangkas, Kecepatan, Episode, Audio & Subtitle, Eps. Berikutnya) cuma ikon; dulu display:none sehingga tombolnya tanpa nama
  assert.doesNotMatch(src, /\.player:not\(\.land\) \.pbar2 span\{display:none\}/);
  const m = /\.player:not\(\.land\) \.pbar2 span\{([^}]*)\}/.exec(src);
  assert.ok(m);
  assert.match(m[1], /position:absolute/);
  assert.match(m[1], /clip/);
  for (const id of ['pclip', 'pspeed', 'peps', 'psub', 'pnext']) assert.match(src, new RegExp(`<button id="${id}"[^>]*><svg[\\s\\S]*?</svg><span[^>]*>[^<]+</span></button>`), id);
});

// Subtitel bawaan MKV: pemindai aliran (mkvsub.js), sambungan di sw.js, dan penggambar ASS di index.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, load } from './_util.mjs';

const ctx = { TextDecoder, Uint8Array, Set, Map, Math };
ctx.self = ctx;
vm.runInNewContext(read('mkvsub.js'), ctx);
const { Scan } = ctx.MkvSub;
const J = x => JSON.parse(JSON.stringify(x)); // nilai dari vm punya prototipe lain

// ---- penulis EBML kecil untuk membuat file MKV buatan ----
const idB = id => { const b = []; while (id) { b.unshift(id & 255); id = Math.floor(id / 256); } return b; };
const szB = n => { // vint 8 byte supaya sederhana; n = -1 -> ukuran tidak diketahui
  if (n < 0) return [0x01, 255, 255, 255, 255, 255, 255, 255];
  const b = [0x01]; for (let i = 6; i >= 0; i--) b.push(Math.floor(n / 2 ** (8 * i)) & 255); return b;
};
const cat = (...a) => a.flat();
const el = (id, body) => cat(idB(id), szB(body.length), body);
const u = n => { const b = []; do { b.unshift(n & 255); n = Math.floor(n / 256); } while (n); return b; };
const s = t => [...Buffer.from(t, 'utf8')];
const block = (track, rel, data) => cat([0x80 | track], [(rel >> 8) & 255, rel & 255], [0x80], data);

const ASSHEAD = '[Script Info]\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Italic, Alignment, MarginL, MarginR, MarginV, Outline, Shadow, BorderStyle\nStyle: Default,Arial,60,&H00FFFFFF,&H00000000,&H80000000,-1,0,2,40,40,50,3,1,1\nStyle: Atas,Arial,50,&H0000FFFF,&H00000000,&H00000000,0,0,8,10,10,20,2,0,1\n';
function mkv({ unknown = false } = {}) {
  const tracks = el(0x1654AE6B, cat(
    el(0xAE, cat(el(0xD7, u(1)), el(0x83, u(1)), el(0x86, s('V_MPEG4/ISO/AVC')))),
    el(0xAE, cat(el(0xD7, u(2)), el(0x83, u(0x11)), el(0x86, s('S_TEXT/ASS')), el(0x63A2, s(ASSHEAD)), el(0x22B59C, s('ind')), el(0x536E, s('Indonesia')), el(0x88, u(1)))),
    el(0xAE, cat(el(0xD7, u(3)), el(0x83, u(0x11)), el(0x86, s('S_TEXT/UTF8')), el(0x22B59C, s('eng')), el(0x88, u(0)))),
    el(0xAE, cat(el(0xD7, u(4)), el(0x83, u(0x11)), el(0x86, s('S_HDMV/PGS')), el(0x22B59C, s('jpn')))),
  ));
  const video = n => el(0xA3, block(1, 0, new Array(n).fill(0x1F))); // isi video yang mirip penanda Cluster
  // crc: CRC-32 di depan Timecode seperti keluaran ffmpeg
  const cluster = (tc, kids, crc) => { const body = cat(crc ? el(0xBF, [1, 2, 3, 4]) : [], el(0xE7, u(tc)), ...kids); return cat(idB(0x1F43B675), szB(unknown ? -1 : body.length), body); };
  const clusters = [
    cluster(0, [video(5000), el(0xA0, cat(el(0xA1, block(2, 1000, s('1,0,Default,,0,0,0,,Halo, {\\i1}dunia{\\i0}'))), el(0x9B, u(2000)))), video(3000),
      el(0xA0, cat(el(0xA1, block(3, 1500, s('Hello <i>world</i>'))), el(0x9B, u(1000))))]),
    cluster(10000, [video(7000), el(0xA0, cat(el(0xA1, block(2, 500, s('2,0,Atas,,0,0,0,,{\\an8}Papan nama'))), el(0x9B, u(3000)))), el(0xA3, block(3, 900, s('tanpa durasi')))], true),
  ];
  const seg = cat(el(0x114D9B74, s('seekhead')), el(0x1549A966, el(0x2AD7B1, u(1000000))), tracks, el(0x1941A469, new Array(20000).fill(7)), ...clusters);
  const head = el(0x1A45DFA3, el(0x4282, s('matroska')));
  const segHead = cat(idB(0x18538067), szB(-1));
  return { bytes: Uint8Array.from(cat(head, segHead, seg)), c2: head.length + segHead.length + seg.length - clusters[1].length };
}
function run(bytes, start, meta, chunk = 997) {
  const out = { ev: [], meta: null };
  const sc = new Scan({ start, meta, onHead: m => { out.meta = m; }, onEv: e => out.ev.push(...e) });
  for (let i = 0; i < bytes.length; i += chunk) sc.push(bytes.subarray(i, i + chunk));
  return out;
}

test('MKV: trek subtitel dan blok ASS/SRT terbaca dari aliran, potongan berapa pun', () => {
  const { bytes } = mkv();
  for (const ch of [1, 7, 997, 65536]) {
    const r = run(bytes, 0, null, ch);
    assert.equal(r.meta.sc, 1000000);
    assert.deepEqual(J(r.meta.tr).map(t => [t.n, t.t, t.l, t.df]), [[2, 'ass', 'ind', 1], [3, 'srt', 'eng', 0], [4, 'img', 'jpn', 1]]);
    assert.ok(r.meta.tr[0].p.includes('PlayResY: 1080'));
    assert.deepEqual(J(r.ev).map(e => [e.n, e.s, e.d, e.x]), [
      [2, 1000, 2000, '1,0,Default,,0,0,0,,Halo, {\\i1}dunia{\\i0}'],
      [3, 1500, 1000, 'Hello <i>world</i>'],
      [2, 10500, 3000, '2,0,Atas,,0,0,0,,{\\an8}Papan nama'],
      [3, 10900, null, 'tanpa durasi'],
    ], 'potongan ' + ch);
  }
});

test('MKV: ukuran Cluster tidak diketahui (file hasil rekam langsung) tetap terbaca', () => {
  const r = run(mkv({ unknown: true }).bytes, 0, null, 333);
  assert.equal(r.ev.length, 4);
  assert.equal(r.ev[2].s, 10500);
});

test('MKV: mulai dari tengah file (lompat waktu) mencari Cluster berikutnya', () => {
  const { bytes, c2 } = mkv();
  const meta = run(bytes, 0, null).meta;
  const from = c2 - 123; // jatuh di tengah isi video cluster pertama
  const r = run(bytes.subarray(from), from, meta, 4096);
  assert.deepEqual(J(r.ev).map(e => e.s), [10500, 10900]);
  assert.equal(r.meta, null);
});

test('MKV: file bukan Matroska (MP4) langsung dilewati', () => {
  const mp4 = new Uint8Array(50000); mp4.set([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]);
  mp4.set([0x1F, 0x43, 0xB6, 0x75, 0x81, 0xE7], 30000);
  const sc = new Scan({ start: 0, onHead() { throw new Error('bukan mkv'); }, onEv() { throw new Error('bukan mkv'); } });
  sc.push(mp4.subarray(0, 100)); sc.push(mp4.subarray(100));
  assert.equal(sc.dead, true);
});

test('sw.js meneruskan byte video apa adanya sambil mengirim subtitel ke halaman', async () => {
  const { bytes } = mkv();
  const msgs = [], L = {};
  const sw = {
    addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' },
    clients: { get: async () => ({ postMessage: m => msgs.push(m) }), matchAll: async () => [] },
  };
  const c = {
    self: sw, caches: { open: async () => ({ match: async () => null, put: async () => {} }) },
    Response, Headers, URL, TransformStream, TextDecoder, Uint8Array, Set, Map, Math,
    importScripts: () => vm.runInNewContext(read('mkvsub.js'), c),
    fetch: async () => new Response(bytes, { status: 206, headers: { 'Content-Range': `bytes 0-${bytes.length - 1}/${bytes.length}` } }),
  };
  vm.runInNewContext(read('sw.js'), c);
  assert.ok(sw.MkvSub, 'mkvsub.js dimuat lewat importScripts');
  L.message({ data: { type: 'mkvwant', id: 'abc' } });
  let resp;
  L.fetch({ request: { url: 'https://x/drive/abc', destination: 'video', mode: 'no-cors', headers: new Headers({ Range: 'bytes=0-' }) }, clientId: 'c1', respondWith: p => { resp = p; } });
  const r = await resp;
  assert.equal(r.status, 206);
  const got = new Uint8Array(await r.arrayBuffer());
  assert.equal(got.length, bytes.length);
  assert.ok(got.every((b, i) => b === bytes[i]), 'byte video tidak berubah');
  await new Promise(res => setTimeout(res, 10));
  assert.ok(msgs.some(m => m.type === 'mkvhead' && m.id === 'abc' && m.meta.tr.length === 3));
  assert.equal(msgs.filter(m => m.type === 'mkvsub').flatMap(m => m.ev).length, 4);
  // file lain (tidak diminta halaman) tidak disentuh
  msgs.length = 0;
  L.fetch({ request: { url: 'https://x/drive/lain', destination: 'video', mode: 'no-cors', headers: new Headers() }, clientId: 'c1', respondWith: p => { resp = p; } });
  await (await resp).arrayBuffer();
  await new Promise(res => setTimeout(res, 10));
  assert.equal(msgs.length, 0);
});

test('sw.js: subtitel MKV tetap terbaca walau permintaan video sampai sebelum pesan halaman', async () => {
  const { bytes } = mkv();
  const msgs = [], L = {}, ranges = [];
  const sw = {
    addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' },
    clients: { get: async () => ({ postMessage: m => msgs.push(m) }), matchAll: async () => [] },
  };
  const c = {
    self: sw, caches: { open: async () => ({ match: async () => null, put: async () => {} }) },
    Response, Headers, URL, TransformStream, TextDecoder, Uint8Array, Set, Map, Math,
    importScripts: () => vm.runInNewContext(read('mkvsub.js'), c),
    fetch: async (u, o) => {
      const m = /bytes=(\d+)-/.exec(o.headers.get('Range') || '') || [0, 0], a = +m[1];
      ranges.push(a);
      return new Response(bytes.slice(a), { status: 206, headers: { 'Content-Range': `bytes ${a}-${bytes.length - 1}/${bytes.length}` } });
    },
  };
  vm.runInNewContext(read('sw.js') + '\nself.MKVMAP=MKV;', c);
  const get = async (url, range) => {
    let resp;
    L.fetch({ request: { url, destination: 'video', mode: 'no-cors', headers: new Headers(range ? { Range: range } : {}) }, clientId: 'c1', respondWith: p => { resp = p; } });
    await (await resp).arrayBuffer();
    await new Promise(res => setTimeout(res, 10));
  };
  // halaman memutar: alamat bertanda ?mkv=1 sampai duluan, pesan 'mkvwant' menyusul
  await get('https://x/drive/abc?mkv=1', 'bytes=0-');
  assert.ok(msgs.some(m => m.type === 'mkvhead' && m.id === 'abc'), 'info trek terbaca tanpa menunggu pesan');
  assert.equal(msgs.filter(m => m.type === 'mkvsub').flatMap(m => m.ev).length, 4);
  // pesan yang datang belakangan (tanpa info trek) tidak menghapus info yang sudah terbaca
  L.message({ data: { type: 'mkvwant', id: 'abc' } });
  assert.equal(sw.MKVMAP.get('abc')?.tr?.length, 3, 'info trek masih ada');
  msgs.length = 0;
  const mid = bytes.length - 200;
  await get('https://x/drive/abc?mkv=1', `bytes=${mid}-`);
  assert.equal(ranges[ranges.length - 1], mid);
  assert.ok(!msgs.some(m => m.type === 'mkvhead'), 'lompat ke tengah file memakai info trek yang tersimpan');
  // video tanpa tanda (bukan dari pemutar) tetap tidak dipindai
  msgs.length = 0;
  await get('https://x/drive/lain', 'bytes=0-');
  assert.equal(msgs.length, 0);
});

test('Pemutar menandai alamat video supaya service worker memindai subtitel MKV sejak permintaan pertama', () => {
  assert.match(read('index.html'), /mkWant\(e\);playAt=Date\.now\(\);thStop\?\.\(\);if\(nvWant\(e\)\)nvLoad\(e\);else\{nvOff\(\);V\.src=dimg\(e\.id\)\+'\?mkv=1'/);
});

test('ASS: gaya, PlayRes, warna, dan tag dibaca', () => {
  const { assHead, assLine, assCol, mkAssEv, srtAss } = load(['ssaAn', 'assCol', 'assStyle', 'assHead', 'mkAssEv', 'srtAss', 'assLine']);
  const h = assHead(ASSHEAD);
  assert.equal(h.x, 1920); assert.equal(h.y, 1080);
  assert.deepEqual([h.st.default.fs, h.st.default.an, h.st.default.mv, h.st.default.b, h.st.default.ol], [60, 2, 50, true, 3]);
  assert.equal(h.st.default.c4, 'rgba(0,0,0,0.498)');
  assert.equal(h.st.atas.c1, 'rgba(255,255,0,1)');
  assert.equal(assCol('&H000000FF', ''), 'rgba(255,0,0,1)');
  assert.equal(assCol('salah', 'x'), 'x');
  assert.deepEqual(assHead('[Script Info]\nPlayResY: 720\n'), { x: 960, y: 720, wr: 0, st: {} });
  const ev = mkAssEv('5,1,Default,Nama,0,0,30,,Kata, koma, tetap');
  assert.deepEqual([ev.ro, ev.l, ev.st, ev.mv, ev.tx], [5, 1, 'default', 30, 'Kata, koma, tetap']);
  const l = assLine('{\\an8\\b0}Atas\\Nbaris {\\i1\\c&H0000FF&}dua{\\r}', h.st.default, 0);
  assert.equal(l.an, 8);
  assert.deepEqual(l.seg.map(x => x.br ? '|' : x.t), ['Atas', '|', 'baris ', 'dua']);
  assert.equal(l.seg[0].g.b, false);
  assert.equal(l.seg[3].g.i, true); assert.equal(l.seg[3].g.c1, 'rgba(255,0,0,1)');
  assert.deepEqual(assLine('{\\pos(960,100)\\fad(200,200)\\t(0,500,\\fs80)}Papan', h.st.default, 0).pos, [960, 100]);
  assert.deepEqual(assLine('{\\p1}m 0 0 l 100 0 100 100{\\p0}', h.st.default, 0).seg, [], 'gambar vektor tidak tampil sebagai teks');
  assert.deepEqual(assLine('{\\alpha&HFF&}tersembunyi', h.st.default, 0).seg, []);
  assert.equal(assLine('{\\a6}SSA', h.st.default, 0).an, 8);
  assert.equal(srtAss('<i>Halo</i>\n<font color="red">dunia</font>'), '{\\i1}Halo{\\i0}\\Ndunia');
});

test('subtitel bawaan dipilih otomatis: Indonesia, lalu default, bukan subtitel gambar', () => {
  const { mkPick, mkLab } = load(['mkIsId', 'mkPick', 'mkLab', 'mkLang']);
  const tr = [{ n: 2, t: 'ass', l: 'eng', df: 1 }, { n: 3, t: 'srt', l: 'ind', df: 0 }, { n: 4, t: 'img', l: 'ind', df: 1 }];
  assert.equal(mkPick(tr), 3);
  assert.equal(mkPick([tr[0], tr[2]]), 2);
  assert.equal(mkPick([tr[2]]), 0);
  assert.equal(mkPick([{ n: 5, t: 'ass', l: 'und', nm: 'Sub Indo', df: 0 }, { n: 6, t: 'ass', l: 'eng', df: 1 }]), 5);
  assert.equal(mkLab({ n: 2, l: 'ind' }), 'Indonesia');
  assert.equal(mkLab({ n: 2, l: 'und', nm: '' }), 'Trek 2');
  assert.equal(mkLab({ n: 2, l: 'eng', nm: 'Signs', fo: 1 }), 'Signs (paksa)');
});

test('file .ass terpisah dibaca untuk lapisan subtitel yang sama', () => {
  const { assFile } = load(['ssaAn', 'assCol', 'assStyle', 'assHead', 'assT', 'assFile']);
  const f = assFile('\uFEFF' + ASSHEAD + '\n[Events]\r\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\r\nDialogue: 0,0:00:05.00,0:00:07.50,Default,,0,0,0,,Kedua, ya\nComment: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,catatan\nDialogue: 1,0:00:01.25,0:00:03.00,Atas,,0,0,25,,{\\an8}Pertama\n');
  assert.equal(f.hd.y, 1080);
  assert.deepEqual(JSON.parse(JSON.stringify(f.ev)).map(e => [e.s, e.e, e.l, e.st, e.mv, e.tx]), [
    [1250, 3000, 1, 'atas', 25, '{\\an8}Pertama'],
    [5000, 7500, 0, 'default', 0, 'Kedua, ya'],
  ]);
});

test('sw.js: potongan video tanpa Content-Range yang terbaca diteruskan apa adanya (video tetap bisa diputar)', async () => {
  const { bytes } = mkv();
  const L = {};
  const sw = {
    addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' },
    clients: { get: async () => ({ postMessage: () => {} }), matchAll: async () => [] },
  };
  // respons CORS: header Content-Range tidak dibuka ke skrip, jadi Response buatan SW akan kehilangannya
  const orig = new Response(bytes, { status: 206 });
  const c = {
    self: sw, caches: { open: async () => ({ match: async () => null, put: async () => {} }) },
    Response, Headers, URL, TransformStream, TextDecoder, Uint8Array, Set, Map, Math,
    importScripts: () => vm.runInNewContext(read('mkvsub.js'), c),
    fetch: async () => orig,
  };
  vm.runInNewContext(read('sw.js'), c);
  let resp;
  L.fetch({ request: { url: 'https://x/drive/abc?mkv=1', destination: 'video', mode: 'no-cors', headers: new Headers({ Range: 'bytes=0-' }) }, clientId: 'c1', respondWith: p => { resp = p; } });
  assert.equal(await resp, orig, 'respons asli dari Drive yang diserahkan ke pemutar');
});

// ---- subtitel terkompresi (bawaan mkvmerge) ----
import zlib from 'node:zlib';
test('inflate: sama dengan zlib untuk semua jenis blok', () => {
  const t = Buffer.from('1,0,Default,,0,0,0,,Halo dunia, hujan turun terus di Tokyo. '.repeat(40) + 'çéñ 天気の子');
  for (const x of [t, t.subarray(0, 40), Buffer.alloc(70000, 'ab')])
    for (const o of [{ level: 9 }, { level: 0 }, { strategy: zlib.constants.Z_FIXED }])
      assert.deepEqual(Buffer.from(ctx.MkvSub.inflate(Uint8Array.from(zlib.deflateSync(x, o)), 1 << 20)), x);
  assert.throws(() => ctx.MkvSub.inflate(Uint8Array.from([0x78, 0x9c, 1, 2]), 100));
});
test('MKV: blok dan CodecPrivate terkompresi zlib terbaca; satu baris rusak dilewati', () => {
  const z = t => [...zlib.deflateSync(Buffer.from(t))];
  const enc = el(0x6D80, el(0x6240, cat(el(0x5032, u(3)), el(0x5034, el(0x4254, u(0))))));
  const tr = el(0x1654AE6B, el(0xAE, cat(el(0xD7, u(2)), el(0x83, u(0x11)), el(0x86, s('S_TEXT/ASS')), el(0x63A2, z(ASSHEAD)), enc, el(0x536E, s('[Aizu] Gadis Cuaca')))));
  const g = (rel, d) => el(0xA0, cat(el(0xA1, block(2, rel, d)), el(0x9B, u(2000))));
  const cl = el(0x1F43B675, cat(el(0xE7, u(0)), g(100, z('1,0,Default,,0,0,0,,Hujan')), g(200, [9, 9, 9]), g(300, z('2,0,Default,,0,0,0,,Cerah'))));
  const bytes = Uint8Array.from(cat(el(0x1A45DFA3, el(0x4282, s('matroska'))), idB(0x18538067), szB(-1), tr, cl));
  const r = run(bytes, 0, null, 13);
  assert.ok(r.meta.tr[0].p.includes('PlayResY: 1080'));
  assert.deepEqual(J(r.ev).map(e => e.x), ['1,0,Default,,0,0,0,,Hujan', '2,0,Default,,0,0,0,,Cerah']);
  assert.equal(run(bytes.subarray(bytes.length - cl.length), bytes.length - cl.length, J(r.meta)).ev.length, 2, 'dari tengah file');
});

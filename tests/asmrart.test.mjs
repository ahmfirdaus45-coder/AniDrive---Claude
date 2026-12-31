// Sampul bawaan file audio ASMR: pembaca kotak covr (m4a) dan bingkai APIC (mp3) di index.html, rute /art/ di sw.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, html, inlineScripts, extractConst } from './_util.mjs';

const src = inlineScripts(html()).join('\n');
const JPG = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0xFF, 0xD9]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 73, 72, 68, 82]);
const cat = (...a) => { const n = a.reduce((t, x) => t + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const be = n => Uint8Array.from([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
const ascii = s => Uint8Array.from([...s].map(c => c.charCodeAt(0)));
const box = (t, ...kids) => { const body = cat(...kids); return cat(be(8 + body.length), ascii(t), body); };
const cover = img => box('covr', box('data', be(13), be(0), img));
// m4a gaya iTunes/ffmpeg: moov > udta > meta (full box) > hdlr + ilst > ©nam + covr
const moov = img => box('moov', box('mvhd', new Uint8Array(100)), box('trak', box('tkhd', new Uint8Array(84)), box('mdia', new Uint8Array(4000))),
  box('udta', box('meta', be(0), box('hdlr', new Uint8Array(25)), box('ilst', box('\xA9nam', box('data', be(1), be(0), ascii('Judul'))), cover(img)))));

function env(file) {
  const got = [];
  const ctx = {
    ARTMAX: 16777216, got,
    dimg: id => '/drive/' + id,
    fetch: async (u, o) => {
      const m = /bytes=(\d+)-(\d+)/.exec(o.headers.Range); const a = +m[1], b = Math.min(+m[2], file.length - 1);
      if (a >= file.length) return { status: 416, arrayBuffer: async () => new ArrayBuffer(0) };
      got.push([a, b]);
      return { status: 206, arrayBuffer: async () => file.slice(a, b + 1).buffer };
    },
    String, Uint8Array, Math, Infinity,
  };
  const code = ['artMime'].map(n => extractConst(src, n)).join('\n') + '\n' + ['artMp4', 'artId3', 'artGet', 'artFind'].map(n => (/^art(Get|Find)$/.test(n) ? 'async ' : '') + extractConst(src, n)).join('\n');
  vm.runInNewContext(code + '\nthis.artMp4=artMp4;this.artId3=artId3;this.artFind=artFind;', ctx);
  return ctx;
}

test('m4a: sampul di moov/udta/meta/ilst/covr terbaca (meta dengan dan tanpa versi)', () => {
  const { artMp4 } = env(new Uint8Array(0));
  const r = artMp4(moov(JPG));
  assert.equal(r.t, 'image/jpeg');
  assert.deepEqual([...r.b], [...JPG]);
  // gaya QuickTime: meta tanpa 4 byte versi
  const qt = box('udta', box('meta', box('hdlr', new Uint8Array(25)), box('ilst', cover(PNG))));
  assert.equal(artMp4(qt).t, 'image/png');
  // tanpa sampul / data rusak -> null, tidak melempar galat
  assert.equal(artMp4(box('moov', box('udta', box('meta', be(0), box('ilst'))))), null);
  assert.equal(artMp4(Uint8Array.from([0, 0, 0, 99, 109, 111, 111, 118])), null);
});

test('m4a: moov di akhir file dibaca tanpa mengunduh audionya', async () => {
  const mdat = box('mdat', new Uint8Array(3_000_000));
  const file = cat(box('ftyp', ascii('M4A '), be(0), ascii('M4A mp42isom')), mdat, moov(JPG));
  const ctx = env(file);
  const r = await ctx.artFind('x');
  assert.equal(r.t, 'image/jpeg');
  const bytes = ctx.got.reduce((t, [a, b]) => t + b - a + 1, 0);
  assert.ok(bytes < 200_000, 'hanya potongan kecil yang diambil, bukan ' + bytes + ' byte');
  // moov di awal (faststart) cukup satu permintaan
  const fs = env(cat(box('ftyp', ascii('M4A '), be(0)), moov(PNG), box('mdat', new Uint8Array(1000))));
  assert.equal((await fs.artFind('y')).t, 'image/png');
  assert.equal(fs.got.length, 1);
  // file tanpa sampul -> null
  assert.equal(await env(cat(box('ftyp', ascii('M4A '), be(0)), box('moov', box('mvhd', new Uint8Array(100))))).artFind('z'), null);
});

test('mp3: sampul depan dari ID3 APIC (v2.3, v2.4) dan PIC (v2.2)', async () => {
  const ss = n => Uint8Array.from([n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127]);
  const apic = (kind, img, v4) => { const body = cat(Uint8Array.of(0), ascii('image/jpeg'), Uint8Array.of(0, kind), ascii('d'), Uint8Array.of(0), img); return cat(ascii('APIC'), v4 ? ss(body.length) : be(body.length), Uint8Array.of(0, 0), body); };
  const tag = (v, frames) => cat(ascii('ID3'), Uint8Array.of(v, 0, 0), ss(frames.length + 20), frames, new Uint8Array(20));
  const t3 = tag(3, cat(apic(0, PNG), apic(3, JPG)));
  const { artId3 } = env(new Uint8Array(0));
  assert.equal(artId3(t3).t, 'image/jpeg', 'jenis 3 (sampul depan) didahulukan');
  assert.equal(artId3(tag(4, apic(3, PNG, 1))).t, 'image/png');
  const pic = cat(ascii('PIC'), Uint8Array.of(0, 0, 4 + 2 + JPG.length), Uint8Array.of(0), ascii('JPG'), Uint8Array.of(3, 0), JPG);
  assert.equal(artId3(tag(2, pic)).t, 'image/jpeg');
  assert.equal(artId3(tag(3, new Uint8Array(0))), null);
  const ctx = env(cat(t3, new Uint8Array(5000)));
  assert.equal((await ctx.artFind('m')).t, 'image/jpeg');
});

test('sampul bawaan dipakai di kartu, detail, pemutar dan layar kunci; disajikan service worker dari cache', async () => {
  const h = html();
  assert.match(h, /posterSrc=\(s,w\)=>s\.yt\?alOf\(s\)\?\.p\|\|'':alCv\(s\)\|\|\(s\.cover\?thumbOr\(s\.cover,w===1\?1000:500\):artOf\(s\)\|\|/, 'AniList (bukan ASMR), cover.jpg, lalu sampul bawaan');
  assert.match(h, /aPic=\(s,e\)=>\(e&&artUrl\(e\.id\)\)\|\|posterSrc\(s\)/, 'pemutar pakai sampul trek yang diputar');
  assert.match(h, /function setMeta\(\)\{[^}]*const p=aPic\(AS,AE\)/, 'layar kunci pakai sampul trek');
  assert.match(h, /setTimeout\(artAll,3000\)/);
  assert.doesNotMatch(src.slice(src.indexOf('function artMake'), src.indexOf('function artRefresh')), /UP\b|uploadType/, 'tidak menulis ke Drive');
  const store = new Map([['/art/abc', new Response('gambar', { headers: { 'Content-Type': 'image/jpeg' } })]]), L = {};
  const ctx = { self: { addEventListener: (t, f) => { L[t] = f; }, location: { origin: 'https://x' } }, caches: { open: async () => ({ match: async k => store.get(k)?.clone() }) }, Response, Headers, URL, fetch: () => { throw new Error('tidak boleh ke jaringan'); } };
  vm.runInNewContext(read('sw.js'), ctx);
  const get = async p => { let resp; L.fetch({ request: { url: 'https://x' + p, mode: 'no-cors', destination: 'image', headers: new Headers() }, respondWith: r => { resp = r; } }); return resp; };
  const a = await get('/art/abc');
  assert.equal(a.status, 200); assert.equal(await a.text(), 'gambar');
  assert.equal((await get('/art/zzz')).status, 404);
});

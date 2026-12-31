// Kategori Music (Iyos 27 Des: "Tambahkan kategori Music juga"; "bingkai covernya kotak aja, covernya sesuai dengan cover di dalam nya").
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts, extractConst } from './_util.mjs';

const H = html();
const src = inlineScripts(H).join('\n');
const ctx = { String, Uint8Array, Math, TextDecoder, Set };
vm.runInNewContext(['AUDEXT', 'MUS_CATS', 'isMusC', 'musNm', 'id3Txt'].map(n => extractConst(src, n)).join('\n') + '\n' +
  extractConst(src, 'tagId3') + '\n' + extractConst(src, 'tagMp4') +
  '\nthis.isMusC=isMusC;this.musNm=musNm;this.tagId3=tagId3;this.tagMp4=tagMp4;', ctx);

const cat = (...a) => { const n = a.reduce((t, x) => t + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const be = n => Uint8Array.from([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
const ascii = s => Uint8Array.from([...s].map(c => c.charCodeAt(0)));
const utf8 = s => new TextEncoder().encode(s);
const box = (t, ...kids) => { const body = cat(...kids); return cat(be(8 + body.length), ascii(t), body); };
const ss = n => Uint8Array.from([n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127]);
const frame = (id, enc, body) => { const b = cat(Uint8Array.from([enc]), body); return cat(ascii(id), be(b.length), Uint8Array.from([0, 0]), b); };
const tag3 = (...fr) => { const b = cat(...fr); return cat(ascii('ID3'), Uint8Array.from([3, 0, 0]), ss(b.length), b); };

test('folder Music/Musik/Lagu jadi kategori audio, ASMR tetap', () => {
  assert.match(src, /MUS_CATS=\['music','musik','lagu','songs'\],AUD_CATS=\['asmr',\.\.\.MUS_CATS\]/);
  for (const c of ['Music', ' musik ', 'LAGU']) assert.equal(ctx.isMusC(c), true);
  assert.equal(ctx.isMusC('ASMR'), false);
  assert.match(src, /SAFE_HIDE=\['asmr','hentai','sex'\]/, 'mode aman tidak menyembunyikan musik');
});

test('nama file lagu dirapikan: nomor trek dibuang, "Artis - Judul" dipisah', () => {
  const m = (n, a) => { const r = ctx.musNm(n, a); return [r.t, r.a]; };
  assert.deepEqual(m('01 - Yoasobi - Idol.mp3'), ['Idol', 'Yoasobi']);
  assert.deepEqual(m('03. Gurenge'), ['Gurenge', '']);
  assert.deepEqual(m('LiSA_-_Homura.flac'), ['Homura', 'LiSA']);
  assert.deepEqual(m('1999'), ['1999', '']);
  assert.deepEqual(m('7 Rings'), ['7 Rings', '']);
  assert.deepEqual(m('05 Kick Back', 'Kenshi Yonezu'), ['Kick Back', 'Kenshi Yonezu']);
  assert.deepEqual(m('Unravel - Acoustic', 'TK'), ['Unravel - Acoustic', 'TK'], 'artis folder dipakai, judul tidak dipotong sembarangan');
});

test('tag ID3 (latin1, UTF-16, UTF-8) dan MP4 terbaca', () => {
  const t = ctx.tagId3(tag3(frame('TIT2', 0, ascii('Idol')), frame('TPE1', 1, Uint8Array.from([0xFF, 0xFE, 89, 0, 79, 0, 0, 0])), frame('TALB', 3, utf8('THE BOOK 3'))));
  assert.deepEqual({ ...t }, { t: 'Idol', a: 'YO', b: 'THE BOOK 3' });
  assert.equal(ctx.tagId3(tag3(frame('TCON', 0, ascii('Pop')))), null);
  assert.equal(ctx.tagId3(ascii('nope nope nope')), null);
  const d = box('moov', box('udta', box('meta', be(0), box('hdlr', new Uint8Array(25)), box('ilst',
    box('\xA9nam', box('data', be(1), be(0), utf8('Gurenge'))), box('\xA9ART', box('data', be(1), be(0), utf8('LiSA')))))));
  assert.deepEqual({ ...ctx.tagMp4(d) }, { t: 'Gurenge', a: 'LiSA' });
  assert.equal(ctx.tagMp4(box('moov', box('mvhd', new Uint8Array(20)))), null);
});

test('scan Music: album, Artis/Album, CD1/CD2 digabung; tag dibaca bersama sampul', () => {
  assert.match(src, /if\(!mus\)\{[^\n]*return\[\.\.\.one,/);
  assert.match(src, /s\.art=t\.name\.trim\(\)/);
  assert.match(src, /const DISCDIR=/);
  assert.match(src, /async function artMake\(id\)\{const o=\{\},r=await artFind\(id,o\);[^\n]*tagSet\(id,o\.tag\);/);
  assert.match(src, /function musQ\(s\)\{if\(saver\|\|!isMus\(s\)\)return;/);
});

test('sampul musik kotak 1:1 di kartu, halaman album, dan pemutar; tanpa sampul AniList', () => {
  assert.match(H, /\.card\.mu \.im,\.card\.sq\.mu \.im\{aspect-ratio:1!important\}/);
  assert.match(H, /\.sheet>\.art\.tall\.aud\.mu>img:not\(\.blur\)\{aspect-ratio:1!important/);
  assert.match(src, /function mpAr\(\)\{[^}]*if\(isMus\(AS\)\)\{f\.style\.setProperty\('--ar',MV&&MV\.isConnected&&MV\.videoWidth\?[^;]*:1\);return\}/);
  assert.match(src, /alSkip=s=>[^\n]*\[\.\.\.FLAT_CATS,\.\.\.AUD_CATS\]/, 'musik tidak dicocokkan ke AniList');
  assert.match(src, /const posterSrc=\(s,w\)=>s\.yt\?alOf\(s\)\?\.p\|\|'':alCv\(s\)\|\|\(s\.cover\?thumbOr\(s\.cover,w===1\?1000:500\):artOf\(s\)/, 'cover di folder dulu, lalu sampul di file');
});

test('Music tanpa subfolder: lagu lepas lanjut ke lagu berikutnya di folder, judul kartu ikut tag', () => {
  const S = [
    { id: 'a', cat: 'Music', title: 'Bravely', eps: [{ id: 'a', added: '2026-12-27T01:00:00Z' }] },
    { id: 'b', cat: 'Music', title: 'Akuma', eps: [{ id: 'b', added: '2026-12-27T03:00:00Z' }] },
    { id: 'c', cat: 'Music', title: 'Chu', eps: [{ id: 'c', added: '2026-12-27T02:00:00Z' }] },
    { id: 'x', cat: 'ASMR', title: 'Hujan', eps: [{ id: 'x', added: '2026-12-27T04:00:00Z' }] },
  ];
  const c = { S, AS: null, aShuf: false, aRep: 0, catSort: 'new', TAG: { a: { t: 'Bravely You', a: 'Lyrical Lily' } }, Math, Date };
  vm.runInNewContext(['MUS_CATS', 'isMusC', 'isMus', 'sAdded'].map(n => extractConst(src, n)).join('\n') + '\n' +
    ['musPeers', 'musStep', 'musTag'].map(n => extractConst(src, n)).join('\n') +
    '\nlet MPC={k:"",l:[]};this.musPeers=musPeers;this.musStep=musStep;this.musTag=musTag;this.set=(k,v)=>{eval(k+"=v")};', c);
  c.set('AS', S[1]);
  assert.deepEqual(c.musPeers(S[1]).map(s => s.id), ['b', 'c', 'a'], 'Terbaru dulu, ASMR tidak ikut');
  assert.equal(c.musStep(1).id, 'c');
  assert.equal(c.musStep(-1), null, 'lagu pertama tidak punya sebelumnya');
  c.set('AS', S[0]);
  assert.equal(c.musStep(1), null, 'lagu terakhir berhenti kalau Ulangi mati');
  c.set('aRep', 1);
  assert.equal(c.musStep(1).id, 'b', 'Ulangi semua kembali ke lagu pertama');
  c.set('catSort', 'az');
  assert.deepEqual(c.musPeers(S[0]).map(s => s.id), ['b', 'a', 'c'], 'A–Z kalau dipilih');
  const one = c.musTag({ ...S[0], eps: S[0].eps });
  assert.equal(one.title, 'Bravely You');
  assert.equal(one.art, 'Lyrical Lily');
  assert.match(src, /mOne=isMus\(AS\)&&AS\.eps\.length===1,j=mOne\?-1:nextIdx\(1\);if\(j<0\)\{const nx=isMus\(AS\)&&musStep\(1\)/);
  assert.match(src, /SA=c\.S\.filter\([^;]*;SA\.forEach\(x=>\{.*?musTag\(x\)\}\);/);
});

test('cache dari versi lama dibaca ulang supaya folder Music langsung jadi kategori', () => {
  assert.match(src, /const SCANV=([4-9]|\d{2,});let cSV=0;/);
  assert.match(src, /function saveCache\(\)\{const o=\{v:2,sv:SCANV,/);
  assert.match(src, /cSV=c\.sv\|\|0;/);
  assert.match(src, /const ch=force\|\|!SA\.length\|\|cSV!==SCANV&&/);
  assert.match(src, /cSV=SCANV;markDups\(res\);/);
  assert.match(src, /isMus\(s\)&&s\.eps\.length===1\?esc\(s\.art\|\|\(s\.eps\[0\]\?\.dur\?fmt\(s\.eps\[0\]\.dur\):'Lagu'\)\)/, 'kartu lagu satuan: artis/durasi, bukan "1 trek"');
});

test('refreshLib: cache versi lama -> baca ulang walau tak ada perubahan; versi sama -> tidak', async () => {
  const run = async (cSV) => {
    const o = { scan: 0 };
    await new Function('o', 'cSV', `const isAwk=()=>false,tgOn=()=>true,SCANV=2;let libBusy=null,SA=[1],cT=Date.now(),cS=Date.now(),STALE=24*36e5;const drvChanged=async()=>false,saveCache=()=>true,renderSyncNote=()=>{},scan=async()=>{o.scan++};
${extractConst(src, 'refreshLib')}
return refreshLib();`)(o, cSV);
    return o.scan;
  };
  assert.equal(await run(0), 1);
  assert.equal(await run(2), 0);
});

test('lirik: LRC bertanda waktu jadi lirik jalan, tanpa waktu jadi teks biasa', () => {
  const c = {};
  vm.runInNewContext(extractConst(src, 'lrcParse') + '\nthis.lrcParse=lrcParse;', c);
  const p = c.lrcParse('[ar:YOASOBI]\n[ti:Idol]\n[offset:+500]\n[00:12.30]Baris satu\n[00:15.00][01:15.00]Reff\n[00:20.5]Baris tiga\n');
  assert.equal(p.sync, true);
  assert.deepEqual(JSON.parse(JSON.stringify(p.l.map(z => [Math.round(z.t * 10) / 10, z.x]))), [[11.8, 'Baris satu'], [14.5, 'Reff'], [20, 'Baris tiga'], [74.5, 'Reff']]);
  const q = c.lrcParse('Baris tanpa waktu\nBaris dua\n');
  assert.equal(q.sync, false);
  assert.deepEqual(JSON.parse(JSON.stringify(q.l.map(z => z.x))), ['Baris tanpa waktu', 'Baris dua']);
  assert.match(H, /<div class="mply" id="mply" hidden><\/div>/);
  assert.match(src, /aMore\(s\);lyLoad\(s,e\);/);
  assert.match(src, /function musLrc\(s,files\)/);
  assert.match(src, /const SCANV=([3-9]|\d{2,});/, 'katalog dibaca ulang supaya file .lrc ikut terbaca');
});

test('lirik di tag: ID3 USLT, Vorbis LYRICS, MP4 ©lyr', () => {
  const lyr = cat(Uint8Array.from([3]), ascii('eng'), Uint8Array.from([0]), utf8('[00:01.00]Halo\n[00:02.00]Dunia'));
  const t = ctx2().tagId3(tag3(frame('TIT2', 0, ascii('Lagu')), cat(ascii('USLT'), be(lyr.length), Uint8Array.from([0, 0]), lyr)));
  assert.equal(t.t, 'Lagu');
  assert.equal(t.l, '[00:01.00]Halo\n[00:02.00]Dunia');
  const d = box('moov', box('udta', box('meta', be(0), box('hdlr', new Uint8Array(25)), box('ilst',
    box('\xA9lyr', box('data', be(1), be(0), utf8('x'.repeat(500))))))));
  assert.equal(ctx.tagMp4(d).l.length, 500, 'lirik tidak dipotong 200 huruf');
});
function ctx2() { const c = { String, Uint8Array, Math, TextDecoder }; vm.runInNewContext(['id3Txt', 'id3Lyr'].map(n => extractConst(src, n)).join('\n') + '\n' + extractConst(src, 'tagId3') + '\nthis.tagId3=tagId3;', c); return c; }

test('Ogg/Opus: judul, artis, dan sampul dari komentar Vorbis', async () => {
  const le = n => Uint8Array.from([n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255]);
  const JPG = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0xFF, 0xD9]);
  const pic = cat(be(3), be(10), ascii('image/jpeg'), be(0), be(1), be(1), be(24), be(0), be(JPG.length), JPG);
  const com = (...kv) => cat(le(6), ascii('vendor'), le(kv.length), ...kv.map(x => { const b = utf8(x); return cat(le(b.length), b); }));
  const tags = cat(ascii('OpusTags'), com('TITLE=Gurenge', 'ARTIST=LiSA', 'METADATA_BLOCK_PICTURE=' + Buffer.from(pic).toString('base64')));
  const page = (pkt, seq) => { const segs = []; let n = pkt.length; while (n >= 255) { segs.push(255); n -= 255; } segs.push(n); return cat(ascii('OggS'), Uint8Array.from([0, seq ? 0 : 2]), new Uint8Array(8), be(1), be(seq), be(0), Uint8Array.from([segs.length]), Uint8Array.from(segs), pkt); };
  const file = cat(page(cat(ascii('OpusHead'), new Uint8Array(11)), 0), page(tags, 1));
  const c = { ARTMAX: 16777216, String, Uint8Array, Math, Infinity, TextDecoder, atob, dimg: id => '/drive/' + id,
    fetch: async (u, o) => { const m = /bytes=(\d+)-(\d+)/.exec(o.headers.Range); const a = +m[1], b = Math.min(+m[2], file.length - 1); if (a >= file.length) return { status: 416, arrayBuffer: async () => new ArrayBuffer(0) }; return { status: 206, arrayBuffer: async () => file.slice(a, b + 1).buffer }; } };
  vm.runInNewContext(extractConst(src, 'artMime') + '\n' + ['tagVorb', 'vorbPic', 'artFlacPic', 'tagId3', 'artId3', 'tagMp4', 'artMp4', 'artGet', 'oggTags', 'artFind']
    .map(n => (/^(artGet|artFind|oggTags)$/.test(n) ? 'async ' : '') + extractConst(src, n)).join('\n') + '\nthis.artFind=artFind;', c);
  const out = {};
  const r = await c.artFind('o', out);
  assert.equal(r.t, 'image/jpeg');
  assert.equal(out.tag.t, 'Gurenge');
  assert.equal(out.tag.a, 'LiSA');
});

test('lagu .mp4/.webm di Music tetap diputar di pemutar lagu, ketuk kartu langsung memutar', () => {
  const c = { String, Uint8Array, Math, TextDecoder, Set };
  vm.runInNewContext(['AUDEXT', 'MUS_CATS', 'isMusC', 'musNm', 'musLead'].map(n => extractConst(src, n)).join('\n') + '\n' + extractConst(src, 'musFix') + '\nthis.musFix=musFix;', c);
  const s = c.musFix({ cat: 'Music', id: 'v', title: 'atarashii asa e', eps: [{ id: 'v', name: 'atarashii asa e', n: 9999, aud: 0 }] });
  assert.equal(s.aud, 1);
  assert.equal(s.eps[0].aud, 1);
  assert.match(src, /if\(!np&&isMus\(s\)&&s\.eps\.length===1\)\{play\(s\.eps\[0\]\.id\);return\}/);
});

test('katalog tersimpan lama: lagu Music langsung ditandai audio sebelum scan ulang', async () => {
  const fs = await import('node:fs');
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const m = h.match(/function showCached\(c\)\{[^\n]*/);
  assert.ok(m && /isMus\(x\)&&x\.eps\.length\)\{x\.eps\.forEach\(e=>\{if\(!e\.aud\)e\.vid=1;e\.aud=1\}\);x\.aud=1\}/.test(m[0]));
});

test('lagu Music berupa video: video bisu di gambar besar, suara tetap dari audio, dijeda saat tersembunyi', () => {
  const src = inlineScripts(html()).join('\n');
  const i = src.indexOf('let MV=null,MVK='), j = src.indexOf("document.addEventListener('visibilitychange',()=>mvOn());");
  assert.ok(i > 0 && j > i);
  const code = src.slice(i, j);
  const mk = () => { const cl = new Set(); return { classList: { add: c => cl.add(c), remove: c => cl.delete(c), contains: c => cl.has(c) }, kids: [], appendChild(v) { this.kids.push(v); v.isConnected = true; v.parent = this } }; };
  const els = { mpart: mk(), mp: mk() };
  const doc = { hidden: false, createElement: () => { const ev = {}; return { ev, paused: true, readyState: 1, currentTime: 0, playbackRate: 1, isConnected: false, setAttribute() {}, removeAttribute() {}, load() {}, addEventListener(t, f) { ev[t] = f }, play() { this.paused = false; return Promise.resolve() }, pause() { this.paused = true }, remove() { this.isConnected = false; const k = this.parent.kids; k.splice(k.indexOf(this), 1) } }; }, addEventListener() {} };
  const A = { src: 'blob:x', currentSrc: 'blob:x', paused: false, currentTime: 12, playbackRate: 1, on: {}, addEventListener(t, f) { (this.on[t] ||= []).push(f) } };
  const ctx = { A, document: doc, $: id => els[id], saver: false, AE: { id: 'e1', vid: 1 }, AS: { cat: 'Music' }, isMus: s => s.cat === 'Music', mpAr: () => {}, Date };
  vm.createContext(ctx);
  vm.runInContext(code + ';this.api={mvOn,mvSync,get MV(){return MV},MVNO}', ctx);
  const api = ctx.api;
  api.mvOn(); assert.equal(api.MV, null, 'pemutar lagu tertutup: tidak memuat video');
  els.mp.classList.add('on'); api.mvOn();
  const v = api.MV; assert.ok(v && v.isConnected && v.src === 'blob:x' && !v.paused, 'video dimuat & diputar di gambar besar');
  assert.equal(v.currentTime, 12, 'posisi ikut audio');
  v.ev.playing(); assert.ok(els.mpart.classList.contains('vid'));
  doc.hidden = true; api.mvSync(); assert.ok(v.paused, 'halaman tersembunyi: video dijeda (suara tetap dari audio)');
  doc.hidden = false; A.paused = true; api.mvSync(); assert.ok(v.paused);
  A.paused = false; A.currentTime = 40; api.mvSync(); assert.ok(!v.paused); assert.equal(v.currentTime, 40);
  ctx.AE = { id: 'e2' }; api.mvSync(); assert.equal(api.MV, null, 'lagu audio biasa: video dilepas, sampul tampil');
  assert.ok(!els.mpart.classList.contains('vid'));
  ctx.AE = { id: 'e3', vid: 1 }; api.mvOn(); const w = api.MV; w.videoWidth = 0; w.ev.loadedmetadata();
  assert.equal(api.MV, null); assert.ok(api.MVNO.has('e3'), 'mp4 tanpa gambar: kembali ke sampul');
});

test('Music: file video ditandai vid saat scan & dari katalog tersimpan', () => {
  const h = html();
  assert.match(h, /function musFix\(s\)\{if\(!s\|\|!isMusC\(s\.cat\)\)return s;s\.eps\.forEach\(e=>\{if\(!e\.aud\)e\.vid=1;e\.aud=1\}\);/);
  assert.match(h, /x\.eps\.forEach\(e=>\{if\(!e\.aud\)e\.vid=1;e\.aud=1\}\);x\.aud=1\}else if\(isAsmr\(x\)\)asVid\(x\);musTag\(x\)\}/);
  assert.match(h, /aMore\(s\);lyLoad\(s,e\);mvOn\(\);/);
  assert.match(h, /\.mp \.mpart \.mpv\{position:absolute;inset:0;/);
});

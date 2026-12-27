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
  assert.match(src, /if\(!mus\)return\[\.\.\.one,/);
  assert.match(src, /s\.art=t\.name\.trim\(\)/);
  assert.match(src, /const DISCDIR=/);
  assert.match(src, /async function artMake\(id\)\{const o=\{\},r=await artFind\(id,o\);tagSet\(id,o\.tag\);/);
  assert.match(src, /function musQ\(s\)\{if\(saver\|\|!isMus\(s\)\)return;/);
});

test('sampul musik kotak 1:1 di kartu, halaman album, dan pemutar; tanpa sampul AniList', () => {
  assert.match(H, /\.card\.mu \.im,\.card\.sq\.mu \.im\{aspect-ratio:1!important\}/);
  assert.match(H, /\.sheet>\.art\.tall\.aud\.mu>img:not\(\.blur\)\{aspect-ratio:1!important/);
  assert.match(src, /function mpAr\(\)\{[^}]*if\(isMus\(AS\)\)\{f\.style\.setProperty\('--ar',1\);return\}/);
  assert.match(src, /alSkip=s=>[^\n]*\[\.\.\.FLAT_CATS,\.\.\.AUD_CATS\]/, 'musik tidak dicocokkan ke AniList');
  assert.match(src, /const posterSrc=\(s,w\)=>alCv\(s\)\|\|\(s\.cover\?thumbOr\(s\.cover,w===1\?1000:500\):artOf\(s\)/, 'cover di folder dulu, lalu sampul di file');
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
  assert.match(src, /SA=c\.S\.filter\([^;]*;SA\.forEach\(musTag\);/);
});

test('cache dari versi lama dibaca ulang supaya folder Music langsung jadi kategori', () => {
  assert.match(src, /const SCANV=2;let cSV=0;/);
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

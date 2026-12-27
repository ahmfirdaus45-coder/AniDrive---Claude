// Putaran cek 27 Des 11.21 WIB: kategori Music (#312) — urutan & judul lagu bernomor, sampul/tag file FLAC.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts, extractConst } from './_util.mjs';

const src = inlineScripts(html()).join('\n');
const ctx = { String, Uint8Array, Math, TextDecoder, Set, Object };
vm.runInNewContext(['AUDEXT', 'MUS_CATS', 'isMusC', 'musNm', 'musLead', 'artMime'].map(n => extractConst(src, n)).join('\n') + '\n' +
  ['musFix', 'tagVorb', 'artFlacPic'].map(n => extractConst(src, n)).join('\n') +
  '\nthis.musNm=musNm;this.musLead=musLead;this.musFix=musFix;this.tagVorb=tagVorb;this.artFlacPic=artFlacPic;', ctx);

const album = (names, extra = {}) => ctx.musFix({ cat: 'Music', ...extra, eps: names.map((n, i) => ({ id: 'f' + i, name: n, n: 9999 })) });
const view = s => s.eps.map(e => [e.ss ?? null, e.n, e.tt]);

test('album bernomor: urutan dari nomor depan, judul angka tidak dianggap nomor', () => {
  const s = album(['05 - 7 Rings', '01 - 22', '10 Outro', '02 Idol']);
  assert.deepEqual(view(s), [[null, 1, '22'], [null, 2, 'Idol'], [null, 5, '7 Rings'], [null, 10, 'Outro']]);
});

test('disc-trek "1-05" dari dua disc jadi CD 1 / CD 2', () => {
  const s = album(['2-01 Ending', '1-02 Insert', '1-01 Opening']);
  assert.deepEqual(view(s), [[1, 1, 'Opening'], [1, 2, 'Insert'], [2, 1, 'Ending']]);
  assert.deepEqual({ ...s.ssl }, { 1: 'CD 1', 2: 'CD 2' });
  const one = album(['1-01 A', '1-02 B']);
  assert.equal(one.ssl, undefined, 'satu disc saja tidak dikelompokkan');
  assert.deepEqual(view(one), [[null, 1, 'A'], [null, 2, 'B']]);
});

test('album tidak semua bernomor: nama dibiarkan seperti sebelumnya', () => {
  const s = album(['7 Rings', 'Thank U Next']);
  assert.deepEqual(s.eps.map(e => e.tt), ['7 Rings', 'Thank U Next']);
  assert.deepEqual(s.eps.map(e => e.n), [9999, 9999]);
  assert.equal(ctx.musLead('22'), null);
  assert.equal(ctx.musLead('1999 Remix'), null);
});

test('"Artis - 03 - Judul" dan folder CD (ss sudah ada) tetap rapi', () => {
  assert.deepEqual({ ...ctx.musNm('LiSA - 03 - Gurenge') }, { t: 'Gurenge', a: 'LiSA' });
  const s = ctx.musFix({ cat: 'Musik', art: 'LiSA', eps: [{ name: '02 Homura', ss: 1, n: 2 }, { name: '01 Gurenge', ss: 1, n: 1 }, { name: '01 Shirushi', ss: 2, n: 1 }] });
  assert.deepEqual(view(s), [[1, 1, 'Gurenge'], [1, 2, 'Homura'], [2, 1, 'Shirushi']]);
  assert.equal(s.ssl, undefined);
});

const le = n => Uint8Array.from([n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24 & 255]);
const be = n => Uint8Array.from([n >>> 24 & 255, n >> 16 & 255, n >> 8 & 255, n & 255]);
const cat = (...a) => { const o = new Uint8Array(a.reduce((t, x) => t + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const u8 = s => new TextEncoder().encode(s);
const vstr = s => cat(le(u8(s).length), u8(s));

test('FLAC: VORBIS_COMMENT dan PICTURE terbaca', () => {
  const vc = cat(vstr('reference libFLAC'), le(3), vstr('title=Gurenge'), vstr('ARTIST=LiSA'), vstr('ALBUM=LEO-NiNE'));
  assert.deepEqual({ ...ctx.tagVorb(vc) }, { t: 'Gurenge', a: 'LiSA', b: 'LEO-NiNE' });
  assert.equal(ctx.tagVorb(cat(vstr('x'), le(1), vstr('GENRE=Pop'))), null);
  assert.equal(ctx.tagVorb(cat(le(999), le(0))), null, 'blok rusak tidak melempar');
  const jpg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const pic = cat(be(3), be(10), u8('image/jpeg'), be(0), be(500), be(500), be(24), be(0), be(jpg.length), jpg);
  const r = ctx.artFlacPic(pic);
  assert.equal(r.t, 'image/jpeg'); assert.equal(r.k, 3); assert.deepEqual([...r.b], [...jpg]);
  assert.equal(ctx.artFlacPic(pic.subarray(0, pic.length - 3)), null, 'data terpotong');
});

test('artFind membaca blok FLAC sebelum MP4', () => {
  assert.match(src, /if\(h\.length>=8&&tp\(h,0\)==='fLaC'\)\{/);
  assert.ok(src.indexOf("tp(h,0)==='fLaC'") < src.indexOf("tp(h,4)!=='ftyp'"));
});

test('FLAC lengkap: sampul depan didahulukan, tag ikut, padding besar tidak diunduh', async () => {
  const blk = (ty, d, last) => cat(Uint8Array.from([(last ? 128 : 0) | ty, d.length >> 16 & 255, d.length >> 8 & 255, d.length & 255]), d);
  const img = k => cat(Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, k]), new Uint8Array(90000));
  const pic = k => { const j = img(k); return cat(be(k), be(10), u8('image/jpeg'), be(0), be(1), be(1), be(24), be(0), be(j.length), j); };
  const file = cat(u8('fLaC'), blk(0, new Uint8Array(34)), blk(4, cat(vstr('v'), le(2), vstr('TITLE=Lagu'), vstr('ARTIST=Aku'))),
    blk(1, new Uint8Array(3_000_000)), blk(6, pic(0)), blk(6, pic(3), 1), new Uint8Array(5000));
  const got = [];
  const c = {
    ARTMAX: 16777216, String, Uint8Array, Math, Infinity, TextDecoder, dimg: id => '/drive/' + id,
    fetch: async (u, o) => { const m = /bytes=(\d+)-(\d+)/.exec(o.headers.Range), a = +m[1], b = Math.min(+m[2], file.length - 1); got.push([a, b]); return { status: 206, arrayBuffer: async () => file.slice(a, b + 1).buffer }; },
  };
  vm.runInNewContext(extractConst(src, 'artMime') + '\n' + ['tagVorb', 'artFlacPic', 'tagId3', 'artId3', 'tagMp4', 'artMp4', 'artGet', 'artFind']
    .map(n => (/^art(Get|Find)$/.test(n) ? 'async ' : '') + extractConst(src, n)).join('\n') + '\nthis.artFind=artFind;', c);
  const o = {}, r = await c.artFind('x', o);
  assert.equal(r.t, 'image/jpeg'); assert.equal(r.b[4], 3, 'sampul depan (jenis 3)');
  assert.deepEqual({ ...o.tag }, { t: 'Lagu', a: 'Aku' });
  assert.ok(got.reduce((t, [a, b]) => t + b - a + 1, 0) < 400_000, 'padding 3 MB tidak diambil');
});

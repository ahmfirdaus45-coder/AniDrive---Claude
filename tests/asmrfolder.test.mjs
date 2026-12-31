// Iyos 31 Des: karya ASMR bertingkat (01 mp3/, 02 wav/, 03 SEcut/mp3/, 05 LRC/) tidak muncul; naskah kadang satu PDF untuk semua trek.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts } from './_util.mjs';
const src = inlineScripts(html()).join('\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const D = 'application/vnd.google-apps.folder';
const env = (saved = {}) => new Function('ld', '$', `const AUDEXT=/\\.(m4a|mp3|aac|wav|flac|ogg|oga|opus)\\s*$/i,VIDEXT=/\\.(mkv|mp4|m4v|webm|mov|avi|ts)\\s*$/i;
const isAudF=x=>AUDEXT.test(x.name),isMedF=x=>AUDEXT.test(x.name)||VIDEXT.test(x.name);let S=[],curSid='';
const mkSeries=(t,k,cat)=>{const eps=k.filter(isMedF).map(x=>({id:x.id,name:x.name.replace(VIDEXT,'').replace(AUDEXT,''),aud:isAudF(x)?1:0})).sort((a,b)=>+(/\\d+/.exec(a.name)||[9999])[0]-+(/\\d+/.exec(b.name)||[9999])[0]||a.name.localeCompare(b.name));return{id:t.id,title:t.name,cat,cover:k.find(x=>x.mimeType.startsWith('image/'))?.id||'',aud:eps.every(e=>e.aud)?1:0,eps}};
${cut('const asKey=', "$('sheet').addEventListener('click',e=>{const b=e.target.closest('[data-asv]')")}
return{mkAsmr,asVer,asLyr}`)(() => saved, () => null);
let n = 0;
const tree = o => { const kids = {}; const mk = (name, v) => { const id = 'i' + ++n; if (Array.isArray(v) || typeof v === 'object') { kids[id] = Array.isArray(v) ? v.map(x => ({ id: 'i' + ++n, name: x, mimeType: /\.(jpg|png)$/.test(x) ? 'image/jpeg' : 'x/y' })) : Object.entries(v).map(([a, b]) => mk(a, b)); return { id, name, mimeType: D }; } return { id, name, mimeType: /\.(jpg|png)$/.test(name) ? 'image/jpeg' : 'x/y' }; }; const root = mk('Judul', o); return { root, ch: async id => kids[id] || [] }; };
const T = ['JTrack01_a', 'JTrack02_b', 'STrack01_c', 'STrack02_d'], ext = (e, l = T) => l.map(x => x + e);
const baca = async (o, sv) => { const { root, ch } = tree(o); return env(sv).mkAsmr(root, await ch(root.id), 'ASMR', ch); };
const LAY = { '01卌mp3': [...ext('.mp3'), ...ext('.vtt')], '02卌wav': [...ext('.wav'), ...ext('.vtt')], '03卌SEcut (Sound effects removed ver)': { '01卌mp3': ext('.mp3'), '02卌wav': ext('.wav') }, '04卌Subtitled audio video': ext('.mp4'), '05卌LyRiCs(LRC)': ext('.lrc'), 'readme.txt': '' };

test('susunan bertingkat: MP3 jadi utama, format lain jadi pilihan versi, urutan J lalu S', async () => {
  const s = await baca(LAY);
  assert.deepEqual(s.eps.map(e => e.name), T);
  assert.deepEqual(s.vers.map(v => v.n), ['MP3', 'WAV', 'Video', 'MP3 tanpa efek suara', 'WAV tanpa efek suara']);
  assert.ok(s.vers.every(v => v.eps.length === 4));
  assert.ok(s.eps.every(e => e.lrc) && new Set(s.eps.map(e => e.lrc)).size === 4);
  assert.equal(s.aud, 1);
  assert.equal(s.vers[2].aud, 1, 'versi video ikut pemutar ASMR');
  assert.ok(s.vers[2].eps.every(e => e.aud && e.vid) && s.eps.every(e => !e.vid));
  const w = await baca(LAY, new Proxy({}, { get: () => 'WAV' }));
  assert.equal(w.eps, w.vers[1].eps, 'versi pilihan diingat');
});
test('folder datar tetap seperti dulu; bonus di subfolder menyambung, bukan versi', async () => {
  const s = await baca(ext('.wav', ['トラック1 x', 'トラック2 y', 'トラック10 z']));
  assert.equal(s.vers, undefined);
  assert.deepEqual(s.eps.map(e => e.name), ['トラック1 x', 'トラック2 y', 'トラック10 z']);
  const b = await baca({ '本編': ['01 a.mp3', '02 b.mp3'], '特典': ['おまけ1 c.wav'] });
  assert.equal(b.vers, undefined);
  assert.equal(b.eps.length, 3);
});
test('kode karya sebagai nama folder: judul dari nama filenya', async () => {
  const { ch } = tree([]); const s = await env().mkAsmr({ id: 'q', name: 'RJ01649166', mimeType: D }, [{ id: 'z', name: 'Hujan malam.mp3', mimeType: 'x/y' }], 'ASMR', ch);
  assert.equal(s.title, 'Hujan malam');
});
test('satu PDF dipakai semua trek; file lepas hanya PDF bernama sama', async () => {
  const s = await baca(['トラック1 x.wav', 'トラック2 y.wav', '台本.pdf', 'katalog.pdf', 'a.jpg']);
  assert.ok(s.eps[0].pdf && s.eps.every(e => e.pdf === s.eps[0].pdf));
  const f = [{ id: '1', name: 'A.mp3', _d: '' }, { id: '2', name: 'B.mp3', _d: '' }, { id: '3', name: 'B.pdf', _d: '' }], e = [{ id: '1', name: 'A', aud: 1 }, { id: '2', name: 'B', aud: 1 }];
  env().asLyr(e, f, false);
  assert.deepEqual(e.map(x => x.pdf), [undefined, '3']);
});
const P = new Function(cut('function pdfCut(', 'async function lyLoad(') + ';return pdfCut')();
test('naskah dipotong per trek, daftar isi di depan dilewati', () => {
  const eps = [{ name: 'トラック1 hujan' }, { name: 'トラック2.malam(1)' }, { name: 'トラック10 pagi' }];
  const t = '目次\nトラック1 hujan\nトラック2 malam(1)\nトラック10 pagi\n\nトラック1 hujan\nhalo\nsatu\n■トラック2\u3000malam(1)\nhalo\ndua\nトラック１０ pagi\nhalo\nsepuluh';
  assert.equal(P(t, eps, eps[0]), 'トラック1 hujan\nhalo\nsatu');
  assert.match(P(t, eps, eps[1]), /dua$/);
  assert.match(P(t, eps, eps[2]), /sepuluh$/);
  assert.equal(P('tanpa judul\nbagian', eps, eps[0]), null);
});
const L = new Function(cut('function lyParse(', 'function lrcParse(') + src.match(/function lrcParse[\s\S]*?\n(?=async|\/\/)/)[0] + ';return lyParse')();
test('VTT, SRT, ASS, dan LRC jadi teks berwaktu', () => {
  assert.deepEqual(L('WEBVTT\n\n00:01.500 --> 00:03.000\n<v A>Halo\ndunia\n\n1:00:02.000 --> 1:00:03.000\nDua').l, [{ t: 1.5, x: 'Halo dunia' }, { t: 3602, x: 'Dua' }]);
  assert.deepEqual(L('1\n00:00:02,250 --> 00:00:03,000\nSatu\n').l, [{ t: 2.25, x: 'Satu' }]);
  assert.deepEqual(L('[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,D,,0,0,0,,{\\an8}Hai, kamu\\Nya').l, [{ t: 1, x: 'Hai, kamu ya' }]);
  assert.equal(L('[00:01.00]a\n[00:02.00]b\n[00:03.00]c').sync, true);
});
test('daftar trek di pemutar diringkas di sekitar trek yang diputar; aksen pemutar lagu putih', () => {
  const w = new Function(src.match(/const TRMAX=5;let trAll='';const trWin=[^\n]*/)[0] + ';return trWin')();
  assert.deepEqual(w(12, 0), [0, 4]); assert.deepEqual(w(12, 6), [5, 9]); assert.deepEqual(w(12, 11), [8, 12]);
  assert.deepEqual(w(5, 2), [0, 5]); assert.deepEqual(w(12, 6, true), [0, 12]);
  assert.match(html(), /\.mp\{--acc:#fff\}/);
});
test('teks Indonesia (.id.srt) didahulukan, teks asli tetap tersimpan; Disc lain tidak tertukar', async () => {
  const s = await baca({ '01 mp3': ['01_a.mp3', '02_b.mp3', '01_a.id.srt'], '02 wav': ['01_a.wav', '02_b.wav'], '05 LRC': ['01_a.lrc', '02_b.lrc'] });
  for (const v of s.vers) { assert.ok(v.eps[0].lri && v.eps[0].lro && v.eps[0].lro !== v.eps[0].lrc, v.n); assert.ok(v.eps[1].lrc && !v.eps[1].lri && !v.eps[1].lro, v.n); }
  const F = [['1', '01.mp3', '/Disc 1'], ['i', '01.id.srt', '/Disc 1'], ['2', '01.mp3', '/Disc 2']].map(([id, name, _d]) => ({ id, name, _d })), E = [{ id: '1', name: '01', aud: 1 }, { id: '2', name: '01', aud: 1 }];
  env().asLyr(E, F);
  assert.equal(E[0].lrc, 'i'); assert.equal(E[1].lrc, undefined);
  const p = await baca(['1 x.mp3', '1 x.id.srt', 'script.pdf']);
  assert.ok(p.eps[0].lri && p.eps[0].pdf, 'naskah PDF jadi teks asli');
});

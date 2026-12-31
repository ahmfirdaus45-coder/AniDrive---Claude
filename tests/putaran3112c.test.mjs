// Putaran cek 31 Des 19.21 WIB: karya ASMR berfolder Disc 1/Disc 2 (#339). Dulu file bernama sama di folder lain langsung dianggap
// salinan, jadi "Disc 2/01.mp3" dst. (isinya beda) hilang dari app. Kini salinan = nama & ukuran sama; nama berulang di folder
// berbeda jadi kelompok sendiri (seperti CD di Music), dan riwayat antarversi dicocokkan per kelompok.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts } from './_util.mjs';
const src = inlineScripts(html()).join('\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const D = 'application/vnd.google-apps.folder';
const env = () => {
  const o = { saved: {} };
  Object.assign(o, new Function('o', `const AUDEXT=/\\.(m4a|mp3|aac|wav|flac|ogg|oga|opus)\\s*$/i,VIDEXT=/\\.(mkv|mp4|m4v|webm|mov|avi|ts)\\s*$/i;
const isAudF=x=>AUDEXT.test(x.name),isMedF=x=>AUDEXT.test(x.name)||VIDEXT.test(x.name);let S=[],curSid='',prog={};
const ld=(k,d)=>d,sv=(k,v)=>{o.saved[k]=JSON.parse(JSON.stringify(v))},syncSoon=()=>{},saveCache=()=>{},$=()=>null;
const mkSeries=(t,k,cat,ssl)=>{const eps=k.filter(isMedF).map(x=>({id:x.id,name:x.name.replace(VIDEXT,'').replace(AUDEXT,''),aud:isAudF(x)?1:0,...(x._ss!=null?{ss:x._ss}:{})})).sort((a,b)=>(a.ss||0)-(b.ss||0)||a.name.localeCompare(b.name));return{id:t.id,title:t.name,cat,aud:1,...(ssl?{ssl}:{}),eps}};
${cut('const asKey=', "$('sheet').addEventListener('click',e=>{const b=e.target.closest('[data-asv]')")}
return{mkAsmr,asSet,prog}`)(o));
  return o;
};
let n = 0;
// v: { 'nama folder': {...} | [[nama, ukuran], ...] }
const tree = o => { const kids = {}; const mk = (name, v) => { const id = 'i' + ++n; if (v && typeof v === 'object' && !Array.isArray(v)) { kids[id] = Object.entries(v).map(([a, b]) => mk(a, b)); return { id, name, mimeType: D }; } if (Array.isArray(v)) { kids[id] = v.map(([x, z]) => ({ id: 'i' + ++n, name: x, size: String(z), mimeType: 'x/y' })); return { id, name, mimeType: D }; } return { id, name, mimeType: 'x/y', size: String(v) }; }; const root = mk('Karya', o); return { root, ch: async id => kids[id] || [] }; };
const baca = async (c, o) => { const { root, ch } = tree(o); return c.mkAsmr(root, await ch(root.id), 'ASMR', ch); };
const disc = (e, z) => [['01' + e, z + 1], ['02' + e, z + 2], ['03' + e, z + 3]];

test('Disc 1 & Disc 2 bernama sama tapi isinya beda: semua trek tampil, dikelompokkan per folder', async () => {
  const s = await baca(env(), { 'Disc 1': disc('.mp3', 5e6), 'Disc 2': disc('.mp3', 8e6) });
  assert.equal(s.eps.length, 6);
  assert.deepEqual(s.eps.map(e => e.ss), [1, 1, 1, 2, 2, 2]);
  assert.deepEqual(s.ssl, { 1: 'Disc 1', 2: 'Disc 2' });
});

test('salinan persis di folder lain (nama & ukuran sama) tetap sekali', async () => {
  const s = await baca(env(), { mp3: disc('.mp3', 4e6), 'mp3 copy': disc('.mp3', 4e6) });
  assert.equal(s.eps.length, 3);
  assert.equal(s.ssl, undefined);
  assert.ok(s.eps.every(e => e.ss == null));
});

test('folder datar / nama unik tidak berubah', async () => {
  const s = await baca(env(), { '本編': [['01 a.mp3', 1], ['02 b.mp3', 2]], '特典': [['おまけ c.mp3', 3]] });
  assert.equal(s.eps.length, 3);
  assert.equal(s.ssl, undefined);
});

test('ganti versi: riwayat Disc 2 tidak pindah ke Disc 1', async () => {
  const c = env();
  const s = await baca(c, { mp3: { 'Disc 1': disc('.mp3', 5e6), 'Disc 2': disc('.mp3', 8e6) }, wav: { 'Disc 1': disc('.wav', 5e7), 'Disc 2': disc('.wav', 8e7) } });
  assert.deepEqual(s.vers.map(v => v.n), ['MP3', 'WAV']);
  const m = s.vers[0].eps, w = s.vers[1].eps;
  c.prog[m[3].id] = { t: 200, d: 600, at: 50 }; // Disc 2 / 01
  c.asSet(s, 'WAV');
  assert.equal(w[3].ss, 2);
  assert.deepEqual(c.prog[w[3].id], { t: 200, d: 600, at: 50 });
  assert.equal(c.prog[w[0].id], undefined, 'Disc 1 / 01 tidak ikut');
});

test('label kelompok audio: nama folder saja, jumlahnya "trek"', () => {
  const ssLab = new Function('EXS', cut('const ssLab=', '\n') + ';return ssLab')(-1);
  assert.equal(ssLab({ aud: 1, ssl: { 1: 'Disc 1' } }, 1), 'Disc 1');
  assert.equal(ssLab({ aud: 1 }, 2), 'Bagian 2');
  assert.equal(ssLab({ ssl: { 1: 'Arc A' } }, 1), 'Season 1 · Arc A');
  assert.match(cut('function ssHead(', '\n'), /s\.aud\?'trek':'episode'/);
});

// Putaran cek 31 Des 15.21 WIB: pilihan versi audio ASMR (#339). Dulu begitu versinya diganti (mis. MP3 -> WAV):
// (1) progres, tanda selesai, dan kartu Lanjutkan Menonton trek itu hilang karena trek WAV punya id lain;
// (2) trek yang sudah diunduh dari versi lama masuk Unduhan sebagai "Sudah tidak ada di Drive" dan tidak bisa diputar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts } from './_util.mjs';
const src = inlineScripts(html()).join('\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };

const env = () => {
  const o = { saved: {}, synced: 0 };
  const f = new Function('o', `const AUDEXT=/\\.(m4a|mp3|aac|wav|flac|ogg|oga|opus)\\s*$/i,VIDEXT=/\\.(mkv|mp4|m4v|webm|mov|avi|ts)\\s*$/i;
let prog={},SA=[],S=SA;const ld=(k,d)=>d,sv=(k,v)=>{o.saved[k]=JSON.parse(JSON.stringify(v))},syncSoon=()=>{o.synced++},saveCache=()=>{};
${cut('const asKey=', 'const AS_NOSE=')}
${cut('let ASV=ld(', 'function asPick(')}
return{asSet,epVer,asAll,prog,SA}`);
  return Object.assign(o, f(o));
};
const ver = (n, x) => ({ n, aud: 1, eps: ['トラック1 挨拶', 'トラック2 耳かき', 'トラック3 添い寝'].map((t, i) => ({ id: x + i, name: t, aud: 1 })) });
const judul = () => { const v = [ver('MP3', 'm'), ver('WAV', 'w')]; return { id: 'J', title: 'Karya', vers: v, eps: v[0].eps, aud: 1 }; };

test('ganti versi: riwayat trek bernama sama ikut pindah', () => {
  const c = env(), s = judul(); c.SA.push(s);
  c.prog.m1 = { t: 120, d: 600, at: 100 }; c.prog.m2 = { t: 590, d: 600, at: 90, done: true };
  c.asSet(s, 'WAV');
  assert.equal(s.eps[0].id, 'w0');
  assert.deepEqual(c.prog.w1, { t: 120, d: 600, at: 100 });
  assert.equal(c.prog.w2.done, true);
  assert.equal(c.prog.w0, undefined);
  assert.ok(c.saved.lk2_prog.w1 && c.synced === 1);
});

test('bolak-balik versi: yang terbaru menang, posisi tidak mundur', () => {
  const c = env(), s = judul(); c.SA.push(s);
  c.prog.m1 = { t: 120, d: 600, at: 100 };
  c.asSet(s, 'WAV'); c.prog.w1 = { t: 300, d: 600, at: 200 };
  c.asSet(s, 'MP3');
  assert.equal(c.prog.m1.t, 300);
  c.prog.m1 = { t: 50, d: 600, at: 50 }; c.asSet(s, 'WAV');
  assert.equal(c.prog.w1.t, 300, 'riwayat lama tidak menimpa yang baru');
});

test('trek versi lain tetap dikenali (unduhan), tanpa mengubah versi saat dicari', () => {
  const c = env(), s = judul(); c.SA.push(s);
  c.asSet(s, 'WAV');
  const [a, e, v] = c.epVer('m2');
  assert.equal(a, s); assert.equal(e.id, 'm2'); assert.equal(v.n, 'MP3');
  assert.equal(s.eps[0].id, 'w0', 'epVer tidak mengganti versi');
  assert.deepEqual(c.epVer('w2'), [], 'trek versi terpilih bukan urusan epVer');
  assert.deepEqual(c.asAll(s).map(x => x.id).sort(), ['m0', 'm1', 'm2', 'w0', 'w1', 'w2']);
});

test('play() dan Unduhan memakai trek versi lain', () => {
  assert.match(src, /function play\(id,at,vp\)\{let\[s,e\]=epById\(id\);if\(!s\)\{const x=epVer\(id,S\);if\(x\[0\]\)\{asSet\(x\[0\],x\[2\]\.n\)/);
  assert.match(src, /let r=epById\(id\);if\(!r\[0\]\)r=epVer\(id,S\);/);
  assert.match(src, /const E=\(o\.s\.eps\?asAll\(o\.s\):\[\]\)\.filter\(e=>offl\[e\.id\]\)/);
  assert.match(src, /!epByIdA\(id\)\[0\]&&!epVer\(id\)\[0\]\):asAll\(s\)/);
});

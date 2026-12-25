// Putaran cek 25 Des 15.21 WIB: volume & klik video di desktop, nama tombol yang sama dengan tulisannya (jadwal, unduh season),
// urutan judul halaman Jadwal/Rekap, kabar thumbnail terbaca pembaca layar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const H = html();

function volRig(yt) {
  const st = { ind: [], woke: 0, ytv: 50, ytm: false };
  const V = { volume: 1, muted: false };
  const YP = { isMuted: () => st.ytm, getVolume: () => st.ytv, setVolume: v => { st.ytv = v; }, mute: () => { st.ytm = true; }, unMute: () => { st.ytm = false; } };
  const pVol = new Function('V', 'YP', 'ytOn', 'gInd', 'wake', extractConst(H, 'pVol') + '\nreturn pVol;')(
    V, YP, () => yt, (k, v) => st.ind.push([k, v]), () => st.woke++);
  return { pVol, V, st };
}

test('panah atas/bawah mengubah volume video, berhenti di 0 dan 100%, 0 = bisu', () => {
  const { pVol, V, st } = volRig(false);
  pVol(-.1); pVol(-.1);
  assert.equal(V.volume, .8);
  assert.deepEqual(st.ind.at(-1), ['v', .8]);
  for (let i = 0; i < 12; i++) pVol(-.1);
  assert.equal(V.volume, 0); assert.equal(V.muted, true);
  pVol(.1);
  assert.equal(V.volume, .1); assert.equal(V.muted, false);
  for (let i = 0; i < 15; i++) pVol(.1);
  assert.equal(V.volume, 1);
  assert.ok(st.woke > 0, 'kontrol ikut muncul');
});

test('video bisu: panah atas mulai dari 0, bukan dari volume lama', () => {
  const { pVol, V } = volRig(false);
  V.volume = .7; V.muted = true;
  pVol(.1);
  assert.equal(V.volume, .1); assert.equal(V.muted, false);
});

test('YouTube: volume lewat API pemutar YouTube (0-100)', () => {
  const { pVol, st } = volRig(true);
  pVol(.1); assert.equal(st.ytv, 60);
  st.ytm = true; pVol(.1); assert.equal(st.ytv, 10); assert.equal(st.ytm, false);
  st.ytv = 5; pVol(-.1); assert.equal(st.ytv, 0); assert.equal(st.ytm, true);
});

test('pintasan panah atas/bawah ada di pemutar, di luar layar penuh hanya saat fokus di video', () => {
  const i = H.indexOf("(k==='ArrowUp'||k==='ArrowDown')");
  assert.ok(i > 0);
  const seg = H.slice(i, i + 300);
  assert.match(seg, /contains\('land'\)/);
  assert.match(seg, /closest\?\.\('#vbox'\)/);
  assert.match(seg, /preventDefault\(\);pVol\(k==='ArrowUp'\?\.1:-\.1\)/);
});

test('mouse: klik video = putar/jeda (ditunda), klik ganda = layar penuh; sentuhan tetap seperti dulu', () => {
  const i = H.indexOf("$('ov').addEventListener('click'");
  const seg = H.slice(i, H.indexOf('\n', H.indexOf("if(o.classList.contains('hide'))wake()", i)));
  const m = seg.indexOf("e.pointerType==='mouse'"), t = seg.indexOf('now-lastTap<350');
  assert.ok(m > 0 && t > m, 'cabang mouse sebelum ketuk ganda sisi (sentuh)');
  const mb = seg.slice(m, t);
  assert.match(mb, /now-lastTap<300\)\{lastTap=0;\$\('pfs'\)\.click\(\);return\}/);
  assert.match(mb, /clkT=setTimeout\(/);
  assert.match(mb, /\$\('ppp'\)\.click\(\)/);
  assert.match(mb, /clearTimeout\(clkT\)/);
  assert.match(H, /let lastTap=0,clkT=0;/);
});

test('tombol putar/jeda tidak meninggalkan galat Promise saat video belum punya sumber', () => {
  assert.match(H, /V\.paused\?V\.play\(\)\.catch\(\(\)=>\{\}\):V\.pause\(\)/);
  assert.equal(/V\.play\(\)(?!\.catch)/.test(H), false);
});

test('jadwal: tombol hari tanpa aria-label yang berbeda dari tulisannya, judul bagian h3', () => {
  const i = H.indexOf('data-jdk="${g.k}"');
  const seg = H.slice(i, H.indexOf('</button>', i));
  assert.doesNotMatch(seg, /aria-label/);
  assert.match(seg, /<span class="vh">\$\{g\.v\.length\?' judul':' kosong'\}<\/span>/);
  assert.match(H, /\$\{cur\.v\.length\?`<h3>\$\{esc\(cur\.lab\)\}/);
  for (const h of ['Paling sering ditonton', 'Genre favorit', 'Per bulan']) assert.ok(H.includes(`<h3>${h}</h3>`), h);
  assert.ok(H.includes('.pg :is(.rk,.jd) h3{'));
  assert.ok(!/\.(rk|jd) h4/.test(H));
});

test('tombol unduh season: nama tombol diawali tulisan yang terlihat', () => {
  const mk = (act, have) => new Function('sdlEps', 'sdlLab', 'dqAct', 'offl', extractConst(H, 'sdlAria') + '\nreturn sdlAria;')(
    () => [{ id: 'a' }, { id: 'b' }], () => 'TULISAN', () => act, have ? { a: 1, b: 1 } : {});
  for (const [a, h] of [[0, 0], [1, 0], [0, 1]]) assert.match(mk(a, h)({ id: 's' }), /^TULISAN\. /);
  assert.match(mk(1, 0)({ id: 's' }), /menghentikan/);
  assert.match(mk(0, 0)({ id: 's' }), /2 episode/);
});

test('kabar thumbnail (#thpill) dibacakan sebagai status', () => {
  assert.ok(H.includes('<div class="thpill" id="thpill" role="status" aria-live="polite"></div>'));
});

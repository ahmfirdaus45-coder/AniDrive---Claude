// 3.0: ExoPlayer jadi pemutar utama di bawah tampilan pemutar web (nvLoad/nvState/nvFail, subtitel SRT & ASS).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {html} from './_util.mjs';
const h = html();
const glue = h.slice(h.indexOf('// ---- 3.0: ExoPlayer sebagai pemutar utama'), h.indexOf('window.__aniNat={'));
const flush = () => new Promise(r => setTimeout(r, 5));

class FakeV {
  constructor() { this.ev = []; this.style = {filter: ''}; this.real = {t: 0, paused: true}; }
  dispatchEvent(e) { this.ev.push(e.type); }
}
function env(over = {}) {
  const posts = [], toasts = [], played = [];
  const V = new FakeV();
  const PM = {play() { V.real.paused = false; return Promise.resolve(); }, pause() { V.real.paused = true; }};
  Object.defineProperty(PM, 'currentTime', {get() { return V.real.t; }, set(v) { V.real.t = v; }, configurable: true});
  for (const k of ['duration', 'paused', 'ended', 'seeking', 'readyState', 'playbackRate', 'volume', 'muted', 'error', 'currentSrc', 'networkState', 'audioTracks'])
    Object.defineProperty(PM, k, {get() { return k === 'paused' ? V.real.paused : undefined; }, set() {}, configurable: true});
  const PV = {getVideoPlaybackQuality() { return {totalVideoFrames: 1}; }, requestVideoFrameCallback() {}};
  for (const k of ['videoWidth', 'videoHeight']) Object.defineProperty(PV, k, {get() { return 0; }, configurable: true});
  const cls = () => { const s = new Set(); return {add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c)}; };
  const els = {player: {classList: cls(), addEventListener() {}, scrollTop: 0}, pinfo: {scrollTop: 0}, vbox: {classList: cls(), getBoundingClientRect: () => ({left: 0, top: 0, width: 360, height: 225})}, vcue: {innerHTML: ''}};
  els.player.classList.add('on');
  const store = {};
  const e = {
    V, HTMLMediaElement: {prototype: PM}, HTMLVideoElement: {prototype: PV},
    Event: class { constructor(t) { this.type = t; } }, MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} },
    natOn: () => true, NATV: {code: 17}, natPost: o => posts.push(o), ld: (k, d) => (k in store ? store[k] : d), sv: (k, v) => { store[k] = v; },
    $: i => els[i], document: {documentElement: {classList: cls()}, addEventListener() {}, hidden: false},
    getComputedStyle: () => ({objectFit: 'contain', getPropertyValue: () => '#0f0c14'}), addEventListener() {}, devicePixelRatio: 2,
    requestAnimationFrame: f => setTimeout(f, 0), performance, location: {origin: 'https://x'}, queueMicrotask,
    dimg: id => '/drive/' + encodeURIComponent(id), isAwkId: id => id.startsWith('awk_'), AWM: {awk_mp4: {m: 'video/mp4'}, awk_mkv: {m: 'video/x-matroska'}},
    curS: {title: 'Judul'}, curE: null, MK: null, subCur: null, subSt: {sz: 'm', pos: 'n'}, srWant: false, srBadE: null,
    esc: s => String(s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])),
    natTg: false, tapLoad: () => Promise.resolve(), natAsk: (o, cb) => setTimeout(() => cb({text: ''}), 0),
    toast: t => toasts.push(t), play: (id, at) => played.push([id, at]), NTR: new Map(), ntrN: 0, ImageData: class {},
    setInterval: (f, ms) => { const t = setInterval(f, ms); t.unref?.(); return t; }, clearInterval,
    setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref?.(); return t; }, clearTimeout,
    ...over,
  };
  const api = new Function(...Object.keys(e), glue + ';return {nvWant,nvLoad,nvOff,nvState,nvFail,nvVtt,nvCueTick,nvAssWant,nvAssSync,nvBad,NVS,setCurE:x=>{curE=x},setMK:x=>{MK=x},setSub:x=>{subCur=x},setCues:t=>{nvCues=nvVtt(t);nvCueK=""},sub:v=>{nvSubOk=v},get nvA(){return nvA}}')(...Object.values(e));
  return {api, posts, toasts, played, V, els, store};
}
const st = (o = {}) => ({ep: 'awk_mp4', t: 0, d: 0, p: false, s: 2, b: true, e: false, w: 0, h: 0, r: 1, k: 0, tf: 0, df: 0, ...o});

test('hanya video biasa di aplikasi 3.0 yang lewat ExoPlayer', () => {
  const t = env();
  assert.equal(t.api.nvWant({id: 'awk_mp4'}), true);
  assert.equal(t.api.nvWant({id: 'awk_mp4', yt: 1}), false);
  assert.equal(t.api.nvWant({id: 'awk_mp4', aud: 1}), false);
  t.api.nvBad.add('awk_mp4');
  assert.equal(t.api.nvWant({id: 'awk_mp4'}), false);
  assert.equal(env({NATV: {code: 16}}).api.nvWant({id: 'awk_mp4'}), false);
  assert.equal(env({natOn: () => false}).api.nvWant({id: 'awk_mp4'}), false);
});

test('muat: posisi & kecepatan dari play() ikut satu perintah; MP4 langsung, MKV lewat ?mkv=1', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mp4', subs: [{id: 'awk_s', fmt: 'ass', label: 'Eng'}, {id: 'awk_r', fmt: 'srt'}]});
  t.V.currentTime = 95; t.V.playbackRate = 1.5; t.V.play();
  await flush();
  const ld = t.posts.find(p => p.k === 'load');
  assert.equal(ld.src, 'https://x/drive/awk_mp4');
  assert.equal(ld.at, 95); assert.equal(ld.rate, 1.5); assert.equal(ld.go, true);
  // file .ass terpisah digambar halaman di #asub, tidak dikirim ke libass (25 Des)
  assert.deepEqual(ld.ext, []);
  assert.equal(t.posts.filter(p => p.k === 'seek' || p.k === 'rate' || p.k === 'play').length, 0);
  // kotak video baru tampil setelah ExoPlayer siap (laporan Iyos 25 Des: gambar video sebelumnya terlihat saat memuat)
  assert.ok(t.posts.some(p => p.k === 'rect' && p.w === 360 && p.dpr === 2 && !p.vis));
  assert.ok(!t.posts.some(p => p.k === 'rect' && p.vis));
  t.api.nvState({ep: 'awk_mp4', t: 95, d: 1400, p: false, s: 2, b: true, e: false, w: 0, h: 0, k: 0});
  assert.ok(!t.posts.some(p => p.k === 'rect' && p.vis), 'masih memuat: tetap tersembunyi');
  t.api.nvState({ep: 'awk_old', t: 3, d: 1400, p: false, s: 3, b: false, e: false, w: 1920, h: 1080, k: 0});
  assert.ok(!t.posts.some(p => p.k === 'rect' && p.vis), 'keadaan video lama tidak membuka kotak');
  t.api.nvState({ep: 'awk_mp4', t: 95, d: 1400, p: false, s: 3, b: false, e: false, w: 1920, h: 1080, k: 0});
  assert.ok(t.posts.some(p => p.k === 'rect' && p.w === 360 && p.vis));
  // ganti video: tersembunyi lagi sampai siap
  t.posts.length = 0; t.api.nvLoad({id: 'awk_mkv'}); await flush();
  assert.ok(t.posts.some(p => p.k === 'rect' && !p.vis));
  const u = env();
  u.api.nvLoad({id: 'awk_mkv'});
  await flush();
  assert.equal(u.posts.find(p => p.k === 'load').src, 'https://x/drive/awk_mkv?mkv=1&tap=1');
});

test('keadaan ExoPlayer jadi event <video> biasa', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mp4'});
  await flush();
  t.api.nvState(st({d: 1440, w: 1920, h: 1080}));
  assert.equal(t.V.duration, 1440); assert.equal(t.V.videoWidth, 1920); assert.equal(t.V.readyState, 1);
  assert.ok(t.V.ev.includes('loadedmetadata'));
  t.V.ev.length = 0;
  t.api.nvState(st({d: 1440, w: 1920, h: 1080, s: 3, b: false, t: 1}));
  assert.deepEqual(t.V.ev.filter(x => x !== 'timeupdate'), ['canplay', 'canplaythrough', 'playing']);
  assert.equal(t.V.paused, false); assert.equal(t.V.readyState, 4);
  t.V.ev.length = 0;
  t.V.pause();
  assert.equal(t.V.paused, true);
  assert.deepEqual(t.V.ev, ['pause']);
  assert.equal(t.posts.at(-1).k, 'pause');
  // geser: seeking sampai ExoPlayer selesai menggeser lalu siap
  t.V.ev.length = 0;
  t.V.currentTime = 600;
  assert.equal(t.posts.at(-1).k, 'seek'); assert.equal(t.posts.at(-1).at, 600);
  assert.equal(t.V.seeking, true); assert.equal(t.V.currentTime, 600);
  t.api.nvState(st({d: 1440, s: 2, b: true, p: true, t: 600, k: 1}));
  assert.equal(t.V.seeking, true);
  t.api.nvState(st({d: 1440, s: 3, b: false, p: true, t: 600, k: 1}));
  assert.equal(t.V.seeking, false);
  assert.ok(t.V.ev.includes('seeking') && t.V.ev.includes('seeked'));
  t.V.ev.length = 0;
  t.api.nvState(st({d: 1440, s: 4, e: true, p: false, t: 1440, k: 1}));
  assert.ok(t.V.ev.includes('ended')); assert.equal(t.V.ended, true);
});

test('waktu berjalan halus di antara laporan', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mp4'});
  await flush();
  t.api.nvState(st({d: 100, s: 3, b: false, t: 10}));
  await new Promise(r => setTimeout(r, 120));
  const c = t.V.currentTime;
  assert.ok(c > 10.05 && c < 10.5, String(c));
});

test('tutup: kembali ke <video> asli', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mp4'});
  await flush();
  t.api.nvOff();
  assert.equal(t.posts.at(-1).k, 'stop');
  t.V.currentTime = 7;
  assert.equal(t.V.real.t, 7);
  assert.equal(t.V.paused, true);
  assert.equal(typeof t.V.requestVideoFrameCallback, 'function');
});

test('ExoPlayer gagal: episode itu diputar pemutar web di detik yang sama', async () => {
  const t = env();
  const e = {id: 'awk_mp4'};
  t.api.setCurE(e);
  t.api.nvLoad(e);
  await flush();
  // decoder gagal sekali: dicoba lagi di ExoPlayer, belum pindah
  t.api.nvFail('awk_mp4', 321.5, 'ERROR_CODE_DECODING_FAILED');
  await new Promise(r => setTimeout(r, 450));
  assert.deepEqual(t.played, [['awk_mp4', 321.5]]);
  assert.equal(t.api.nvWant(e), true);
  assert.equal(t.toasts.length, 0);
  t.played.length = 0;
  t.api.nvLoad(e);
  await flush();
  t.api.nvFail('awk_mp4', 321.5, 'ERROR_CODE_DECODING_FAILED');
  assert.deepEqual(t.played, [['awk_mp4', 321.5]]);
  assert.equal(t.api.nvA, false);
  assert.equal(t.api.nvWant(e), false);
  assert.match(t.toasts[0], /pemutar web/);
});

test('SRT/VTT (juga jam 1 digit, milidetik pendek, {\\an8} -> line:0) digambar di #vcue', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mp4'});
  await flush();
  const L = t.api.nvVtt('WEBVTT\n\n1:02:03.5 --> 1:02:05.25\nHalo <i>dunia</i>\n\n00:00:01.000 --> 00:00:02.000 line:0\nAtas');
  assert.equal(L[0].s, 3723.5); assert.equal(L[0].e, 3725.25); assert.equal(L[1].top, true);
  t.api.setCues('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHalo <i>dunia</i>\n\n00:00:02.000 --> 00:00:03.000 line:0\nAtas');
  t.api.nvState(st({d: 100, s: 3, b: false, t: 2.2, p: true}));
  assert.match(t.els.vcue.innerHTML, /<div class="tp"><span>Atas<\/span><\/div><div><span>Halo <i>dunia<\/i><\/span><\/div>/);
  t.api.nvState(st({d: 100, s: 3, b: false, t: 5, p: true}));
  assert.equal(t.els.vcue.innerHTML, '<div class="tp"></div><div></div>');
});

test('ASS bawaan MKV tanpa terjemahan: libass di aplikasi; tak ketemu atau file .ass terpisah -> halaman menggambar', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mkv'});
  await flush();
  t.api.setMK({tr: 3, trOn: 0, meta: {tr: [{n: 3, t: 'ass'}, {n: 4, t: 'srt'}]}});
  assert.equal(t.api.nvAssSync(), true);
  assert.deepEqual(t.posts.at(-1), {t: 'nv', k: 'sub', id: '3'});
  t.api.sub(false);
  assert.equal(t.api.nvAssSync(), false);
  t.api.setMK({tr: 4, trOn: 0, meta: {tr: [{n: 3, t: 'ass'}, {n: 4, t: 'srt'}]}});
  assert.equal(t.api.nvAssSync(), false);
  assert.deepEqual(t.posts.at(-1), {t: 'nv', k: 'sub', id: null});
  t.api.setMK({tr: 3, trOn: 1, meta: {tr: [{n: 3, t: 'ass'}]}});
  assert.equal(t.api.nvAssWant(), null);
  t.api.setMK({tr: -1, trOn: 0});
  t.api.setSub('awk_s');
  assert.equal(t.api.nvAssWant(), null);
});

test('aplikasi: pemutar di bawah halaman, libass, cadangan, PiP', async () => {
  const {read} = await import('./_util.mjs');
  const nv = read('android/app/src/main/java/com/anidrive/app/Nv.kt');
  assert.match(nv, /withAssMkvSupport/); assert.match(nv, /withAssSupport/); assert.match(nv, /"nvFail"/);
  const g = read('android/app/build.gradle');
  assert.match(g, /io\.github\.peerless2012:ass-media:/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Bridge.java'), /case "nv"/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/MainActivity.java'), /Nv\.attach\(this, root\)/);
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /supportsPictureInPicture="true"/);
  // MKV ExoPlayer: halaman baru (&tap=1) menerima salinan byte, jadi diambil langsung oleh mesin Telegram asli
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /\[\?&\]th=/); assert.match(tg, /tap=1/); assert.match(tg, /Web\.tap\(p\.id/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Web.java'), /putInt\(-pid\)\.putInt\(3\)/);
  assert.match(h, /if\(nvWant\(e\)\)nvLoad\(e\);else\{nvOff\(\);V\.src=/);
});

test('aplikasi tertutup 2x saat ExoPlayer memutar: kembali ke pemutar web', async () => {
  const store = {lk2_nvrun: 123, lk2_nvcrash: 1, lk2_nvfix1: 1}, z = new Date(), galat = `${z.getDate()}/${z.getMonth() + 1} ${z.getHours()}.${String(z.getMinutes()).padStart(2, '0')} (3.0) Berhenti mendadak di main`;
  const t = env({ld: (k, d) => (k in store ? store[k] : d), sv: (k, v) => { store[k] = v; }, setTimeout: f => f(), natAsk: (o, cb) => cb({text: galat})});
  assert.equal(t.api.nvWant({id: 'awk_mp4'}), false);
  assert.equal(store.lk2_nv, false); assert.ok(store.lk2_nvauto > 0);
  const s2 = {lk2_nvrun: 123, lk2_nvfix1: 1};
  const u = env({ld: (k, d) => (k in s2 ? s2[k] : d), sv: (k, v) => { s2[k] = v; }, setTimeout: f => f(), natAsk: (o, cb) => cb({text: galat})});
  assert.equal(u.api.nvWant({id: 'awk_mp4'}), true);
  assert.equal(s2.lk2_nvcrash, 1);
  u.api.nvLoad({id: 'awk_mp4'});
  assert.ok(s2.lk2_nvrun > 0);
  await flush();
  u.api.nvOff();
  assert.equal(s2.lk2_nvrun, 0); assert.equal(s2.lk2_nvcrash, 0);
});

test('tertutup saat ExoPlayer memutar: hanya galat sungguhan yang dihitung', () => {
  const run = Date.now() - 120000, d = new Date(run + 60000), p = n => String(n).padStart(2, '0');
  const at = `${d.getDate()}/${d.getMonth() + 1} ${p(d.getHours())}.${p(d.getMinutes())}`;
  const go = text => { const o = {lk2_nvrun: run, lk2_nvcrash: 1, lk2_nvfix1: 1, lk2_nvfix2: 1};
    env({ld: (k, x) => (k in o ? o[k] : x), sv: (k, v) => { o[k] = v; }, setTimeout: f => f(), natAsk: (q, cb) => cb({text})}); return o; };
  // digeser tutup dari daftar aplikasi terakhir (tak ada catatan), memori, dan galat lama: ExoPlayer tetap nyala
  for (const t of ['', `${at} (3.5) Mesin tampilan dimatikan Android (memori), dimulai ulang`, `${at} Android: memori HP habis, memori 400 MB`, '1/3 00.00 (3.0) Berhenti mendadak di main'])
    { const o = go(t); assert.notEqual(o.lk2_nv, false, t); assert.equal(o.lk2_nvcrash, 1); assert.equal(o.lk2_nvrun, 0); }
  for (const t of [`${at} (3.5) Berhenti mendadak di main`, `${at} Android: galat kode asli, memori 400 MB`, `${at} Android: macet, tidak merespons, memori 1 MB`]) assert.equal(go(t).lk2_nv, false, t);
});

test('ExoPlayer yang dimatikan hitungan salah menyala lagi sekali', () => {
  const o = {lk2_nv: false, lk2_nvfix1: 1, lk2_nvauto: 5};
  env({ld: (k, x) => (k in o ? o[k] : x), sv: (k, v) => { o[k] = v; }});
  assert.equal(o.lk2_nv, true); assert.equal(o.lk2_nvfix2, 1);
});

test('episode yang sudah diunduh diputar dari HP, bukan diminta ke mesin Telegram', async () => {
  const t = env({offl: {awk_mkv: 9, awk_mp4: 9}});
  for (const id of ['awk_mkv', 'awk_mp4']) { t.posts.length = 0; t.api.nvLoad({id}); await flush(); assert.equal(t.posts.find(p => p.k === 'load').src, `https://x/drive/${id}?mkv=1`); }
  assert.match(h, /function natItem\(s,e,at\)\{return\{src:location\.origin\+dimg\(e\.id\)\+\(nvLocal/);
});

test('ExoPlayer yang dulu dimatikan otomatis dinyalakan lagi sekali; pilihan sakelar dihormati', () => {
  const a = {lk2_nv: false};
  const t = env({ld: (k, d) => (k in a ? a[k] : d), sv: (k, v) => { a[k] = v; }});
  assert.equal(t.api.nvWant({id: 'awk_mp4'}), true); assert.equal(a.lk2_nv, true); assert.equal(a.lk2_nvfix1, 1);
  const b = {lk2_nv: false, lk2_nvuser: 1};
  assert.equal(env({ld: (k, d) => (k in b ? b[k] : d), sv: (k, v) => { b[k] = v; }}).api.nvWant({id: 'awk_mp4'}), false);
});

test('MKV di ExoPlayer: alamat ditandai &tap=1 dan aplikasi diminta mengoper salinan byte', async () => {
  const t = env();
  t.api.nvLoad({id: 'awk_mkv'}); await flush();
  assert.equal(t.posts.find(p => p.k === 'load').src, 'https://x/drive/awk_mkv?mkv=1&tap=1');
  assert.ok(t.posts.some(p => p.t === 'tg' && p.k === 'tap' && p.id === 'awk_mkv' && p.on));
});

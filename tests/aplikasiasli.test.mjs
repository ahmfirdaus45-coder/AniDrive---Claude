// Aplikasi Android asli (AniDrive 2.x): jembatan halaman -> aplikasi.
// natPump mengalirkan byte /drive/... ke pemutar asli: Range berlanjut melewati batas jawaban SW (maks. 16 MB),
// potongan <= 256 KB, hanya dikirim kalau aplikasi memberi kredit, berhenti saat ditutup, status error diteruskan.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, read } from './_util.mjs';

const H = html();
const glue = H.slice(H.indexOf('// <native-glue>'), H.indexOf('// </native-glue>'));

const SIZE = 700_000 + 13;
const DATA = new Uint8Array(SIZE).map((_, i) => (i * 31 + 7) & 255);

// SW palsu: jawaban 206 dipotong maksimal CAP byte, isi dialirkan per 100 KB
function fakeFetch({ cap = 300_000, status, log = [] } = {}) {
  return async (src, o) => {
    log.push(o.headers.Range);
    if (status) return new Response('{}', { status });
    const m = /bytes=(\d+)-(\d*)/.exec(o.headers.Range);
    const a = +m[1], want = m[2] === '' ? SIZE - 1 : Math.min(+m[2], SIZE - 1);
    if (a >= SIZE) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${SIZE}` } });
    const b = Math.min(want, a + cap - 1);
    let p = a;
    const body = new ReadableStream({
      pull(ctl) {
        if (o.signal.aborted) return ctl.error(new Error('aborted'));
        const e = Math.min(b + 1, p + 100_000);
        ctl.enqueue(DATA.slice(p, e)); p = e;
        if (p > b) ctl.close();
      },
    });
    return new Response(body, { status: 206, headers: { 'Content-Range': `bytes ${a}-${b}/${SIZE}` } });
  };
}

function env(fetch) {
  const msgs = [];
  const ctx = {
    window: {}, navigator: { userAgent: 'x AniDriveApp/2.0 (7)' }, location: { origin: 'https://ani', search: '', pathname: '/' },
    URLSearchParams, $: () => null, S: [], prog: {},
    fetch, AbortController, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
    setTimeout, clearTimeout, Promise, Uint8Array, Map, JSON, String, Math, Error, Blob, Date,
    ld: (k, d) => d, sv() {}, CD: {}, CDV: 1, nvWant: () => false, cdBad: () => ({ v: [], a: [] }),
    A: { addEventListener() {} }, dimg: id => '/drive/' + id,
  };
  ctx.window.AniNative = { postMessage: s => msgs.push(JSON.parse(s)) };
  vm.createContext(ctx);
  vm.runInContext(glue + ';this.natPump=natPump;this.NP=NP;this.natWant=natWant;this.NATV=NATV', ctx);
  return { ctx, msgs, N: ctx.window.__aniNat };
}

const bytes = msgs => Buffer.concat(msgs.filter(m => m.t === 'pd').map(m => Buffer.from(m.d, 'base64')));
const tick = () => new Promise(r => setTimeout(r, 5));
async function drain(e, id) {
  for (let i = 0; i < 400 && !e.msgs.some(m => m.t === 'pe' && m.id === id); i++) { e.N.more(id, 50); await tick(); }
}

test('seluruh file lewat beberapa jawaban Range (batas jawaban SW dilewati)', async () => {
  const log = [];
  const e = env(fakeFetch({ log }));
  e.N.open(1, 'https://ani/drive/awk_1', 0, -1, 6);
  await drain(e, 1);
  const head = e.msgs.find(m => m.t === 'ph');
  assert.equal(head.st, 206);
  assert.equal(head.total, SIZE);
  assert.ok(e.msgs.filter(m => m.t === 'pd').every(m => Buffer.from(m.d, 'base64').length <= 262144));
  assert.deepEqual(bytes(e.msgs), Buffer.from(DATA));
  assert.equal(e.msgs.at(-1).err, '');
  assert.deepEqual(log, ['bytes=0-', 'bytes=300000-', 'bytes=600000-']);
});

test('rentang dengan akhir (blok thumbnail) dan mulai di tengah', async () => {
  const e = env(fakeFetch());
  e.N.open(2, 'https://ani/drive/awk_1', 123_456, 523_455, 6);
  await drain(e, 2);
  assert.deepEqual(bytes(e.msgs), Buffer.from(DATA.slice(123_456, 523_456)));
});

test('tanpa kredit dari aplikasi, potongan tidak dikirim (memori tidak penuh)', async () => {
  const e = env(fakeFetch());
  e.N.open(3, 'https://ani/drive/awk_1', 0, -1, 2);
  for (let i = 0; i < 40; i++) await tick();
  assert.equal(e.msgs.filter(m => m.t === 'pd').length, 2);
  e.N.more(3, 1);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(e.msgs.filter(m => m.t === 'pd').length, 3);
  e.N.close(3);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(e.ctx.NP.size, 0);
  assert.ok(!e.msgs.some(m => m.t === 'pe'), 'aliran yang ditutup aplikasi tidak dilaporkan lagi');
});

test('status error dan 416 diteruskan ke aplikasi', async () => {
  const e = env(fakeFetch({ status: 503 }));
  e.N.open(4, 'https://ani/drive/awk_1', 0, -1, 6);
  await drain(e, 4);
  assert.equal(e.msgs.find(m => m.t === 'ph').st, 503);
  assert.match(e.msgs.find(m => m.t === 'pe').err, /503/);
  const f = env(fakeFetch());
  f.N.open(5, 'https://ani/drive/awk_1', SIZE + 10, -1, 6);
  await drain(f, 5);
  assert.equal(f.msgs.find(m => m.t === 'ph').st, 416);
});

test('pemutar asli hanya untuk codec yang tidak didukung, kecuali diatur selalu', () => {
  const e = env(fakeFetch());
  assert.equal(e.ctx.NATV.name, '2.0');
  assert.equal(e.ctx.natWant({ id: 'a' }), false);
  e.ctx.CD.a = { v: 1, k: ['DTS'] };
  e.ctx.cdBad = () => ({ v: [], a: ['DTS'] });
  assert.equal(e.ctx.natWant({ id: 'a' }), true);
  assert.equal(e.ctx.natWant({ id: 'a', yt: 'x' }), false);
  // pemutar utama (ExoPlayer) sanggup: catatan codec browser tidak memindahkan film ke pemutar asli
  e.ctx.nvWant = () => true;
  assert.equal(e.ctx.natWant({ id: 'a' }), false);
  e.ctx.nvWant = () => false;
  assert.equal(e.ctx.natWant({ id: 'a' }), true);
});

test('hook di index.html terpasang', () => {
  assert.match(H, /if\(natWant\(e\)\)\{/);
  assert.match(H, /if\(natOn\(\)&&\(b\.v\.length\|\|b\.a\.length\)\)return natSwitch\(e\)/);
  assert.match(H, /const fix=\(\)=>\{if\(natOn\(\)\|\|/, 'layar penuh otomatis (pemicu notifikasi Chrome) mati di aplikasi asli');
  assert.match(H, /thHid\(\)/);
  assert.match(H, /\$\{natOn\(\)\?grp\('app','Aplikasi',natPrefsHtml\(\)\):''\}/);
  assert.match(H, /function afterLib\(\)\{natLibDone\(\);/, 'cek episode baru sesudah daftar diperbarui');
});

test('episode baru: pertama kali hanya dicatat, berikutnya satu notifikasi per judul', () => {
  const e = env(fakeFetch());
  const store = {};
  e.ctx.ld = (k, d) => (k in store ? store[k] : d);
  e.ctx.sv = (k, v) => { store[k] = v; };
  vm.runInContext('this.natNewCheck=natNewCheck', e.ctx);
  e.ctx.S.push({ id: 's1', title: 'Judul A', eps: [{ id: 'a1', name: 'Ep 1' }, { id: 'a2', name: 'Ep 2' }] });
  e.ctx.natNewCheck();
  assert.equal(e.msgs.filter(m => m.t === 'notif').length, 0);
  e.ctx.S[0].eps.push({ id: 'a3', name: 'Ep 3' });
  e.ctx.S.push({ id: 's2', title: 'Film B', eps: [{ id: 'b1', name: 'Film B' }] });
  e.ctx.natNewCheck();
  const n = e.msgs.filter(m => m.t === 'notif');
  assert.deepEqual(n.map(x => x.title), ['Episode baru: Judul A', 'Judul baru: Film B']);
  assert.equal(n[0].text, 'Ep 3');
  e.ctx.natNewCheck();
  assert.equal(e.msgs.filter(m => m.t === 'notif').length, 2, 'tidak diulang');
});

test('2.3: layar penuh di aplikasi memutar layar HP (bukan CSS), pemutar lebih rapi', () => {
  assert.match(H, /if\(natOn\(\)&&\(NATV\?\.code\|\|0\)>=10\)\{natPost\(\{t:'orient',m:'land'\}\);return\}/, 'aplikasi 2.1/2.2 (belum kenal orient) tetap pakai cara lama');
  assert.match(H, /natPost\(\{t:'orient',m:'auto'\}\)/);
  assert.match(H, /html\.natapp \.player\.land \.vbox\{width:100vw;height:100vh;height:100dvh;transform:none\}/);
  assert.match(H, /\.player \.prate,\.player\.land \.prate\{display:none!important\}/, 'tombol nilai tidak di pemutar');
  assert.match(H, /id="pmore" aria-label="Lainnya"/);
  const bar = H.slice(H.indexOf('<div class="pbar2">'), H.indexOf('</div>', H.indexOf('<div class="pbar2">')));
  for (const id of ['pspeed', 'peps', 'psub', 'pnext']) assert.ok(bar.includes(`id="${id}"`), id);
  const b = read('android/app/src/main/java/com/anidrive/app/Bridge.java');
  assert.match(b, /case "orient"/);
  assert.match(b, /SCREEN_ORIENTATION_USER_LANDSCAPE/);
});

test('update: tanda tangan dibandingkan isinya (bukan alamat array), versi lama ditawari unduh lewat browser', () => {
  const u = read('android/app/src/main/java/com/anidrive/app/Updater.java');
  assert.ok(!/Arrays\.equals\(sigs/.test(u), 'Arrays.equals pada byte[][] selalu false');
  assert.match(u, /MessageDigest\.getInstance\("SHA-256"\)/);
  assert.match(u, /newer\(tag, BuildConfig\.VERSION_NAME\)/, 'versi yang sama tidak ditawari');
  assert.match(H, /releases\/latest';a\.target='_blank'/);
});

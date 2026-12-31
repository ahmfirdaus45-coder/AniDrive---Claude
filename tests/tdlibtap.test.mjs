// 3.1: ExoPlayer mengambil MKV langsung dari mesin Telegram asli; salinan bytenya dioper ke halaman (natTap) dan dipindai
// pemindai yang sama dengan service worker, supaya subtitel bawaan tetap terbaca. MKV tanpa trek teks: operan dihentikan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { html, read } from './_util.mjs';

const h = html();
const code = h.slice(h.indexOf('const TAPS=new Map()'), h.indexOf('function tapNeed(')) + h.slice(h.indexOf('function tapNeed('), h.indexOf('\n', h.indexOf('function tapNeed(')));
const G = { TextDecoder, Uint8Array, Set, Map, Math };
G.self = G;
new Function('self', read('mkvsub.js'))(G);

function env(MK, mkMeta = {}) {
  const posts = [], msgs = [];
  const w = { MkvSub: G.MkvSub };
  const api = new Function('window', 'MkvSub', 'MK', 'mkMeta', 'natPost', 'mkMsg', 'document', code + ';return {natTap,get bytes(){return tapBytes}}')(
    w, G.MkvSub, MK, mkMeta, o => posts.push(o), d => msgs.push(d), {});
  return { api, posts, msgs };
}
// pesan biner dari aplikasi tanpa kepala 16 byte: 2 byte panjang id, id, isi
const pack = (id, b) => { const ib = Buffer.from(id); const u = new Uint8Array(2 + ib.length + b.length); u[0] = ib.length & 255; u[1] = ib.length >> 8; u.set(ib, 2); u.set(b, 2 + ib.length); return u; };

let mkvSrt = null, mkvBare = null;
try {
  const d = mkdtempSync(join(tmpdir(), 'tap-'));
  writeFileSync(join(d, 's.srt'), '1\n00:00:00,500 --> 00:00:01,500\nHalo dari TDLib\n\n2\n00:00:02,000 --> 00:00:03,000\nBaris kedua\n');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=64x36:d=4', '-i', join(d, 's.srt'), '-c:v', 'mpeg4', '-c:s', 'srt', '-metadata:s:s:0', 'language=ind', join(d, 'a.mkv')]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=64x36:d=2', '-c:v', 'mpeg4', join(d, 'b.mkv')]);
  mkvSrt = new Uint8Array(readFileSync(join(d, 'a.mkv'))); mkvBare = new Uint8Array(readFileSync(join(d, 'b.mkv')));
} catch (e) {}

test('salinan byte dari mesin Telegram asli: trek & baris subtitel bawaan terbaca seperti di service worker', { skip: !mkvSrt && 'ffmpeg tak ada' }, () => {
  const t = env({ id: 'awk_a', meta: null });
  for (let i = 0; i < mkvSrt.length; i += 700) t.api.natTap(5, i, pack('awk_a', mkvSrt.subarray(i, i + 700)));
  const head = t.msgs.find(m => m.type === 'mkvhead');
  assert.ok(head && head.meta.tr.some(x => x.t === 'srt' && x.l === 'ind'));
  const ev = t.msgs.filter(m => m.type === 'mkvsub').flatMap(m => m.ev).map(x => x.x);
  assert.deepEqual(ev, ['Halo dari TDLib', 'Baris kedua']);
  assert.equal(t.api.bytes, mkvSrt.length);
  assert.ok(!t.posts.some(p => p.on === false), 'ada trek teks: tetap dioper');
});

test('aliran yang tidak menyambung / dari tengah tanpa info trek dilewati; video lain minta berhenti dioper', { skip: !mkvSrt && 'ffmpeg tak ada' }, () => {
  const t = env({ id: 'awk_a', meta: null });
  t.api.natTap(6, 5000, pack('awk_a', mkvSrt.subarray(5000, 6000)));
  assert.equal(t.msgs.length, 0);
  t.api.natTap(7, 0, pack('awk_lain', mkvSrt.subarray(0, 100)));
  assert.deepEqual(t.posts, [{ t: 'tg', k: 'tap', id: 'awk_lain', on: false }]);
});

test('MKV tanpa trek teks: aplikasi diminta berhenti mengoper byte', { skip: !mkvBare && 'ffmpeg tak ada' }, () => {
  const t = env({ id: 'awk_b', meta: null });
  t.api.natTap(8, 0, pack('awk_b', mkvBare));
  assert.ok(t.posts.some(p => p.k === 'tap' && p.id === 'awk_b' && p.on === false));
});

test('laporan bug menyebut mesin yang dipakai', () => {
  assert.match(h, /function engText\(\)/);
  assert.match(h, /TDLib langsung \$\{I\.np\?\?'-'\} aliran/);
  assert.match(h, /natOn\(\)\?engText\(\):'Mesin: browser/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Bridge.java'), /case "st": Web\.call\("tgSt", Tg\.info\(\)\.toString\(\)\)/);
});

test('gambar utuh diperkecil di aplikasi: service worker minta img:1, halaman meneruskan ke mesin, cadangan jalur biasa', () => {
  const sw = read('sw.js');
  assert.match(sw, /if \(img && !th\) \{/);
    assert.match(sw, /if \(d\.img && d\.buf && d\.buf\.byteLength\)/);
  assert.match(h, /if\(d\.img\)\{const d0=Date\.now\(\),run=\(\)=>\{if\(vidWait\(\)&&Date\.now\(\)-d0<15000\)\{setTimeout\(run,400\);return\}if\(natTgUse\(d\.id\)&&\(NATV\?\.code\|\|0\)>=19/);
  assert.match(h, /p\.postMessage\(\{ok:true,img:0,buf:new ArrayBuffer\(0\),size:0\}\)/);
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /IMG_MAX = 2048/); assert.match(tg, /else if \(img\) image\(g, w\)/); assert.match(tg, /bm\.hasAlpha\(\)/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Bridge.java'), /m\.optInt\("img"\) == 1/);
  assert.match(h, /function memText\(\)/);
});

test('cache video 3 GB di HP (bisa dikosongkan) dan baca duluan episode berikutnya', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /CACHE_MAX = 3L shl 30/); assert.match(tg, /fun cacheClear\(cb: Int\)/); assert.match(tg, /fun warm\(id: String\)/);
  const br = read('android/app/src/main/java/com/anidrive/app/Bridge.java');
  assert.match(br, /case "warm": Tg\.warm/); assert.match(br, /case "cclear": Tg\.cacheClear/);
  assert.match(h, /id="natcclr">Kosongkan</);
  assert.match(h, /if\(natTg&&!nvWarm&&o\.d>0&&o\.t>o\.d\*\.5\)/);
});

test('gulir lancar: tanpa animasi filter tanpa henti & kilau memuat; kartu aplikasi selalu digambar; cache video terhitung', () => {
  // animasi & efek kembali (Iyos 25 Des: "Semuanya, animasi dan efek"), dijeda hanya selama digulir
  assert.doesNotMatch(h, /\.logo b,\.dots button\.on::before,\.card \.nb,\.pbar i,[^{]*\{animation:none!important\}/);
  assert.match(h, /html\.scr :is\(\.tabs button\.on svg,[^)]*\.kbg i[^)]*\)\{animation-play-state:paused!important\}html\.scr :is\(\.dots button\.on::before,\.logo b::after\)\{animation-play-state:paused!important\}/);
  // yang menggambar ulang tiap frame tetap tanpa animasi: kilau memuat, filter hue-rotate (logo pakai silang-pudar opacity)
  assert.doesNotMatch(h, /animation:shim 1\.2s linear infinite\}\s*\/\* tanpa/);
  assert.match(h, /\.eps \.th:has\(>img:not\(\.ok\)\)\{background:linear-gradient\([^)]*\) 0 0\/300% 100%\}/);
  assert.doesNotMatch(h, /animation:wH|wH 7s/);
  assert.match(h, /\.logo b::after\{content:'Drive';[^}]*opacity:0;will-change:opacity;animation:lgX 7s ease-in-out infinite alternate/);
  assert.match(h, /if\(!t\)H\.classList\.add\('scr'\);clearTimeout\(t\);t=setTimeout\(\(\)=>\{t=0;H\.classList\.remove\('scr'\)\},250\)/);
  assert.match(h, /html\.nat :is\(\.rail>\.card,\.grid>\.card,\.eps>li\)\{content-visibility:visible!important\}/);
  assert.match(h, /Cache video · \$\{tk\?fmtB\(tv\)\+' \(maks 3 GB\)':'maks 3 GB'\}/);
  // file yang diunduh sebagian itu berlubang: yang dihitung blok yang terpakai, bukan ukuran penuh film
  assert.match(readFileSync(new URL('../android/app/src/main/java/com/anidrive/app/Tg.kt', import.meta.url), 'utf8'), /st_blocks \* 512/);
});

test('3.2: pratinjau adegan saat geser bilah waktu & Android TV', () => {
  const pk = read('android/app/src/main/java/com/anidrive/app/Peek.java');
  assert.match(pk, /getScaledFrameAtTime\(us, MediaMetadataRetriever\.OPTION_CLOSEST_SYNC, 320, 320\)/);
  assert.match(pk, /SEQ\.get\(\) != n/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Bridge.java'), /case "peek": Peek\.ask/);
  assert.match(h, /id="pkv" aria-hidden="true"><img id="pkvi"/);
  assert.match(h, /pkvMove\(\);pkvAsk\(\+e\.target\.value\)/);
  assert.match(h, /natAsk\(\{t:'peek',src:location\.origin\+dimg\(ep\),at:t\}/);
  const mf = read('android/app/src/main/AndroidManifest.xml');
  assert.match(mf, /LEANBACK_LAUNCHER/); assert.match(mf, /android:banner="@drawable\/banner"/); assert.match(mf, /touchscreen" android:required="false"/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Web.java'), /AniDriveTV/);
  assert.match(h, /function tvNav\(e\)/);
});

test('sampul kartu diminta seukuran kartu, bilah atas judul tembus pandang, banner Klip tanpa gelap tebal', () => {
  assert.match(h, /function cardImg\(u\)/); assert.match(h, /imgTag\(cardImg\(posterSrc\(s\)\)/);
  const sw = read('sw.js');
  assert.match(sw, /awkAsk\(c, \{ id, img: 1, w \}\)/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Tg.kt'), /if \(w in 64\.\.IMG_MAX\)/);
  assert.match(h, /\.dtop::before\{background:color-mix\(in srgb,var\(--bg\) 62%,transparent\)!important\}/);
  assert.match(h, /\.kp::after\{[^}]*#000000b3 0,#00000073 40%,#0000 70%/);
});

test('mesin Telegram asli yang lambat/gagal dijeda, gambar di 3.1 lewat GramJS, salinan sampul lama tetap dipakai', () => {
  assert.match(h, /function natTgFail\(\)/); assert.match(h, /natTgDown=n\+600000/);
  assert.match(h, /Date\.now\(\)>natTgDown&&/);
  assert.match(h, /q\.th\|\|q\.img\?45000:20000/);
  assert.match(h, /&&!\(\(d\.th\|\|\/\^image\\\/\/\.test\(x\.m\|\|''\)\)&&\(NATV\?\.code\|\|0\)<19\)/);
  assert.match(read('sw.js'), /AWK_IMG_MAX = 2000/);
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /Semaphore\(2\)/); assert.match(tg, /if \(paramsSent === c\) return@withLock/); assert.match(tg, /Failed to read the file/);
});

test('3.6: mesin Telegram sabar seperti Awanku: kemajuan dihitung di posisi baca, diminta ulang kalau diam, menyerah 25 dtk', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /withTimeoutOrNull\(80_000\) \{ read\(g, start, firstEnd, prio, !light\) \}/);
  assert.match(tg, /withTimeoutOrNull\(80_000\) \{ read\(g, pos/);
  assert.match(tg, /private const val KICK = 5_000L/); assert.match(tg, /private const val STALL = 25_000L/);
  // kemajuan = byte di posisi baca (bukan ukuran seluruh file, yang ikut naik saat rentang lain diunduh)
  assert.match(tg, /if \(have != seen\) \{ seen = have; seenAt = now; kickAt = now \}\n\s*else if \(now - seenAt > STALL\) throw IOException\("Telegram berhenti mengirim data"\)/);
  assert.doesNotMatch(tg, /downloadedSize \?: 0L\)/);
  assert.match(tg, /if \(now - kickAt > \(if \(there\) 12_000L else KICK\)\)/);
  assert.match(tg, /if \(e !is Gone && !light\) \{ lastErr = e\.message \?: e\.toString\(\); fail\(src\) \}/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/PumpSource.java'), /pump\.take\(90_000\)/);
});

test('3.6: thumbnail/pratinjau tak memindah rentang unduhan file yang sedang diputar, gambar menunggu potongan pertama video', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /val busy = light && holds\.containsKey\(f\.id\)\n\s*if \(busy\) \{ if \(now - t0 > 3_000\) throw Busy\("file sedang diputar"\) \}/);
  assert.match(tg, /if \(!head && e !is Gone && e !is Busy\)/);
  assert.match(tg, /synchronized\(d\) \{ if \(active && now - d\.at < 900\) return; d\.off = off; d\.lim = want; d\.at = now \}/);
  assert.match(tg, /videoFirstUntil = SystemClock\.elapsedRealtime\(\) \+ 20_000/);
  assert.match(tg, /videoFirstUntil = SystemClock\.elapsedRealtime\(\) \+ 3_000/);
  assert.match(tg, /private suspend fun image\(g: LongArray, w: Int\): Got \{ yieldToVideo\(\); return imgGate\.withPermit/);
  assert.match(tg, /if \(th\) \{ yieldToVideo\(\); thumbGate\.withPermit \{ thumb\(g, tm\) \} \}/);
  assert.match(tg, /\} else yieldToVideo\(\)/);
});

test('3.3: potongan dibaca langsung dari file sementara TDLib, salinan untuk halaman menahan laju', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /direct\(c, f, off, want\)\?\.let \{ return it \}/); assert.match(tg, /RandomAccessFile\(path, "r"\)/);
  assert.match(tg, /tee && Web\.tapPending\(\) > 6/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Web.java'), /static int tapPending\(\)/);
});

test('3.3: isi di depan posisi baca terus ditambah (tidak menunggu pemutar menyentuh ujung); 3.4 penyangga ExoPlayer maks 64 MB', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /if \(win\) ahead\(c, f, off, have, prio\)/); assert.match(tg, /c\.downloadFile\(f\.id, prio, off \+ have, lim, false\)/);
  const nv = read('android/app/src/main/java/com/anidrive/app/Nv.kt');
  assert.match(nv, /setBufferDurationsMs\(40_000, 120_000, 1_000, 2_000\)/); assert.match(nv, /setTargetBufferBytes\(64 shl 20\)/); assert.match(nv, /setBackBuffer\(10_000, true\)/);
});

test('3.3: suara ExoPlayer dikuatkan (5.1 diturunkan ke stereo +9 dB, stereo +3 dB), dilepas saat pemutar dilepas', () => {
  const nv = read('android/app/src/main/java/com/anidrive/app/Nv.kt');
  assert.match(nv, /import android\.media\.audiofx\.LoudnessEnhancer/);
  assert.match(nv, /LOUD_MULTI = 900/); assert.match(nv, /LOUD_STEREO = 300/);
  assert.match(nv, /setTargetGain\(if \(ch > 2\) LOUD_MULTI else LOUD_STEREO\)/);
  assert.match(nv, /if \(sid == C\.AUDIO_SESSION_ID_UNSET \|\| ch <= 0\) return/);
  assert.match(nv, /sendTracks\(t\); boost\(t\)/);
  assert.match(nv, /onAudioSessionIdChanged\(id: Int\) \{ boost\(p\.currentTracks\) \}/);
  assert.match(nv, /try \{ loud\?\.release\(\) \} catch \(e: Exception\) \{\}\n        loud = null/);
});

test('3.4: unduhan TDLib yang tak dipakai lagi dibatalkan, thumbnail/pratinjau hanya rentang kecil, cadangan halaman tak bertanya ke mesin yang sama', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  // pemutar memegang file selama alirannya hidup, lalu dilepas 3 dtk; file lain yang tak dipegang dihentikan saat video baru dibuka
  assert.match(tg, /hold\(ids\)[\s\S]{0,160}if \(warmId in ids\) warmId = 0[\s\S]{0,140}others = activeOther\(ids\.toSet\(\)\)\n\s*sweep\(c, ids\.toSet\(\)\)/);
  assert.match(tg, /finally \{\n\s*if \(ids\.isNotEmpty\(\)\) release\(ids, 3_000\)/);
  assert.match(tg, /c\.cancelDownloadFile\(id, false\)/);
  assert.match(tg, /if \(!holds\.containsKey\(i\) && i != warmId\) stop\(c, i\)/);
  assert.match(tg, /tidySoon\(c\)/);
  assert.match(tg, /try \{ read\(g, start, end, 24\) \} finally \{ release\(ids, 20_000\) \}/);
  // pembaca kecil: prioritas 8, tanpa jendela 48 MB, gagal tidak menjeda video itu
  assert.match(tg, /val prio = if \(light\) 8 else 32/);
  assert.match(tg, /steer\(c, f, off, prio, if \(win\) WINDOW else minOf\(f\.size - off, maxOf\(want, PIECE\)\), win\)/);
  assert.match(tg, /if \(e !is Gone && !light\) \{ lastErr/);
  // catatan waktu potongan pertama di laporan bug
  assert.match(tg, /logFirst\(if \(first == null\) "80000\+\/\$others" else/);
  assert.match(tg, /\.put\("act", activeOther\(emptySet\(\)\)\)\.put\("cx", nCancel\)/);
  const th = read('android/app/src/main/java/com/anidrive/app/Thumb.java');
  assert.match(th, /Pump\.readRange\(src, a, e, 60_000, true\)/); assert.match(th, /Pump\.open\(src, 0, BLK - 1, true\)/);
  const pu = read('android/app/src/main/java/com/anidrive/app/Pump.java');
  assert.match(pu, /Tg\.pump\(p, src, g, start, end, light\)/);
  assert.match(pu, /jsOpen\(p, src, start, end, true\);/);
  assert.match(h, /open\(id,src,a,b,w,bin,nt\)\{if\(nt\)\{const m=\/\\\/drive\\\/\(awk_\[\\w-\]\+\)\/\.exec\(src\);if\(m\)natTgBadSet\(m\[1\]\)\}/);
  assert.match(h, /I\.ft\?/);
});

test('3.4: memori: tanpa setOffscreenPreRaster, sampul kartu maks 2x kepadatan layar', () => {
  const wj = read('android/app/src/main/java/com/anidrive/app/Web.java');
  assert.doesNotMatch(wj, /setOffscreenPreRaster\(true\)/);
  assert.match(h, /u\+'\?w='\+Math\.round\(170\*Math\.min\(2,devicePixelRatio\|\|2\)\)/);
});



test('3.7: halaman judul menyiapkan awal, ujung, dan posisi lanjut tonton episode di cache mesin Telegram asli', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /@JvmStatic fun prewarm\(id: String, frac: Double\)/);
  assert.match(tg, /if \(g == null \|\| g\.isEmpty\(\) \|\| holds\.isNotEmpty\(\)\) return/);
  assert.match(tg, /if \(holds\.isNotEmpty\(\)\) return@launch/);
  assert.match(tg, /c\.downloadFile\(f\.id, 2, a - base, e - a, true\)/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Bridge.java'), /case "pre": Tg\.prewarm\(m\.optString\("id"\), m\.optDouble\("at", 0\)\)/);
  assert.match(h, /if\(natTg&&\(NATV\?\.code\|\|0\)>=24&&natTgUse\(e\.id\)\)\{const p=prog\[e\.id\],d=e\.dur\|\|p\?\.d\|\|0;natPost\(\{t:'tg',k:'pre',id:e\.id,at:p&&!p\.done&&d\?p\.t\/d:0\}\);return\}/);
  assert.match(read('android/app/build.gradle'), /versionCode (2[4-9]|[3-9]\d)/);
});

test('3.7: aliran yang ditutup pemutar langsung dihentikan (tak menarik rentang unduhan kembali), bukaan baru tak menunggu 0,9 dtk', () => {
  const tg = read('android/app/src/main/java/com/anidrive/app/Tg.kt');
  assert.match(tg, /@JvmStatic fun closed\(id: Int\) \{ pumps\.remove\(id\)\?\.cancel\(\) \}/);
  assert.match(tg, /pumps\[p\.id\] = job\n\s*job\.invokeOnCompletion \{ pumps\.remove\(p\.id\) \}/);
  assert.match(tg, /if \(e is kotlinx\.coroutines\.CancellationException\) throw e/);
  assert.match(tg, /if \(!inside && active && now - d\.at < 200\) return/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/Pump.java'), /if \(nat\) Tg\.closed\(id\);\n\s*else Web\.call\("close"/);
});

// 28 Des: file unduhan & jalur cadangan diambil fetch() di halaman (natPump), tidak lewat service worker: subtitel bawaan hilang
const pump = h.slice(h.indexOf('async function natPump('), h.indexOf('\nfunction natThumb('));
async function putar(file, src, MK) {
  const msgs = [], posts = [], sent = [];
  const fetch = async (u, o) => { const a = +/bytes=(\d+)-/.exec(o.headers.Range)[1]; return new Response(file.slice(a), { status: 206, headers: { 'Content-Range': `bytes ${a}-${file.length - 1}/${file.length}` } }); };
  const api = new Function('window', 'MkvSub', 'MK', 'mkMeta', 'natPost', 'mkMsg', 'document', 'fetch', 'NP', 'natSend', code + ';' + pump + ';return natPump')(
    { MkvSub: G.MkvSub }, G.MkvSub, MK, {}, o => posts.push(o), d => msgs.push(d), {}, fetch, new Map(), (id, c) => sent.push(c.length));
  await api(9, src, 0, -1, 99, true);
  return { msgs, posts, n: sent.reduce((x, y) => x + y, 0) };
}
test('file unduhan / jalur cadangan: subtitel bawaan MKV tetap terbaca', { skip: !mkvSrt && 'ffmpeg tak ada' }, async () => {
  for (const q of ['?mkv=1', '?mkv=1&tap=1']) {
    const t = await putar(mkvSrt, 'https://x/drive/awk_a' + q, { id: 'awk_a', meta: null });
    assert.equal(t.n, mkvSrt.length);
    assert.ok(t.msgs.some(m => m.type === 'mkvhead' && m.meta.tr.some(x => x.l === 'ind')));
    assert.deepEqual(t.msgs.filter(m => m.type === 'mkvsub').flatMap(m => m.ev).map(x => x.x), ['Halo dari TDLib', 'Baris kedua']);
  }
  const lain = await putar(mkvSrt, 'https://x/drive/awk_b?mkv=1', { id: 'awk_a', meta: null });
  assert.equal(lain.msgs.length, 0);
});
test('bukan MKV: video tetap terkirim utuh, aplikasi diminta berhenti mengoper', async () => {
  const b = new Uint8Array(5000); b.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]); const t = await putar(b, 'https://x/drive/awk_a?mkv=1&tap=1', { id: 'awk_a', meta: null });
  assert.equal(t.n, 5000); assert.equal(t.msgs.length, 0);
  assert.ok(t.posts.some(p => p.k === 'tap' && p.on === false));
});
test('jenis file kosong/umum tetap dipindai, mp4 tidak', () => {
  assert.match(h, /const mkv=!\/mp4\|m4v\|quicktime\|webm\|msvideo\|mp2t\/i\.test\(AWM\[e\.id\]\?\.m\|\|''\)/);
});

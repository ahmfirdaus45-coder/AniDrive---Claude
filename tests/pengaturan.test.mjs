// Tes halaman Pengaturan Aplikasi. Jalankan: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, read, load, extractConst } from './_util.mjs';

const fnSrc = name => extractConst(html(), name);

test('ukuran byte ditulis gaya Indonesia', () => {
  const { fmtB } = load(['fmtB']);
  assert.equal(fmtB(0), '0 B');
  assert.equal(fmtB(512), '512 B');
  assert.equal(fmtB(1536), '1,5 KB');
  assert.equal(fmtB(4.3 * 1024 ** 3), '4,3 GB');
  assert.equal(fmtB(173 * 1024 ** 3), '173 GB');
  assert.equal(fmtB(-5), '0 B');
  assert.equal(fmtB(undefined), '0 B');
});

test('bilah penyimpanan: bagian-bagiannya pas 100% dan tidak pernah minus', () => {
  const { stoSeg } = load(['stoSeg']);
  const g = stoSeg(2e9, 3e9, 10e9);
  assert.ok(Math.abs(g.dl + g.app + g.free - 100) < 1e-9);
  assert.equal(Math.round(g.dl), 20);
  assert.equal(Math.round(g.app), 10);
  // unduhan tercatat lebih besar dari pemakaian (estimasi browser tertinggal): dipotong, tidak minus
  const h = stoSeg(5e9, 3e9, 10e9);
  assert.ok(h.app >= 0 && h.dl <= 30.0001);
  // pemakaian melebihi kuota: tidak ada sisa minus
  const k = stoSeg(0, 12e9, 10e9);
  assert.equal(k.free, 0);
  // tanpa kuota (browser tidak memberi tahu): tidak membagi nol
  const z = stoSeg(0, 0, 0);
  assert.ok(Number.isFinite(z.free));
});

test('hasil uji kecepatan diterjemahkan ke kualitas yang biasanya lancar', () => {
  const { spdTxt } = load(['spdTxt']);
  assert.match(spdTxt(40), /4K/);
  assert.match(spdTxt(10), /1080p/);
  assert.match(spdTxt(5), /720p/);
  assert.match(spdTxt(2), /kualitas rendah/);
  assert.match(spdTxt(0.5), /Terlalu lambat/);
});

test('nama browser & sistem dari user agent', () => {
  const { uaInfo } = load(['uaInfo']);
  assert.deepEqual(uaInfo('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'), { br: 'Chrome 131', os: 'Android 10' });
  assert.deepEqual(uaInfo('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), { br: 'Edge 131', os: 'Windows 10/11' });
  assert.deepEqual(uaInfo('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'), { br: 'Safari 18', os: 'iOS 18' });
  assert.deepEqual(uaInfo('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'), { br: 'Firefox 133', os: 'Linux' });
  assert.deepEqual(uaInfo('Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36'), { br: 'Samsung Internet 26', os: 'Android 14' });
  assert.deepEqual(uaInfo(''), { br: 'Tidak diketahui', os: 'Tidak diketahui' });
});

test('halaman pengaturan punya semua bagian seperti contoh, dan tiap tombol benar-benar dipasangi aksi', () => {
  const f = fnSrc('openPrefs');
  // 23 Des Iyos "terlalu rame": dikelompokkan ke sub-halaman
  for (const h of ['play', 'sub', 'dl', 'look', 'al', 'not', 'about'])
    assert.ok(f.includes(`grp('${h}',`), 'bagian ' + h);
  for (const t of ['Hanya Wi-Fi', 'Hapus semua unduhan', 'Periksa jaringan', 'Spesifikasi pemutaran', 'Uji kecepatan internet', 'Izinkan notifikasi'])
    assert.ok(f.includes(t), t);
  // sakelar dari pgTg('id',...) dan <button ... id="..."> harus punya onclick (tidak ada tombol hiasan)
  const ids = [...f.matchAll(/pgTg\('(\w+)'/g), ...f.matchAll(/<button class="[^"]*" id="(\w+)"/g)].map(m => m[1]);
  assert.ok(ids.length >= 12, 'jumlah tombol ' + ids.length);
  for (const id of ids) assert.ok(f.includes(`$('${id}').onclick=`), 'aksi untuk #' + id);
  // fitur yang tidak ada di AniDrive tidak ditiru
  assert.doesNotMatch(f, /HDR<\/b>|Keanggotaan|Pembayaran|Download Cerdas|Kualitas Video Download/);
});

test('akun utama tetap membuka halaman pengaturan dan tombol kembali kembali ke akun', () => {
  const h = html();
  assert.match(fnSrc('openAcct'), /tile\('toprefs',/);
  assert.match(fnSrc('openAcct'), /\$\('toprefs'\)\.onclick=openPrefs/);
  assert.match(h, /\$\('av'\)\.onclick=openAcct;/);
  assert.match(fnSrc('undo'), /if\(e\.t==='prefs'\)\{if\(\$\('modal'\)\.classList\.contains\('on'\)\)openAcct\(\);return\}/);
  // tutup (Esc) dari halaman pengaturan menutup akun juga, tidak meninggalkan riwayat yang menggantung
  assert.match(fnSrc('closeModal'), /\(prefs\|pick\)\$\/\.test\(topNav\(\)\?\.t\)&&NS\[NS\.length-2\]\?\.t==='modal'\)history\.go\(-2\)/);
});

test('keluar akun: ditanya dulu, riwayat dikirim, sesi Telegram dicabut, semua kunci login dibuang', () => {
  const f = html().slice(html().indexOf('async function logout(){')).split('\n// Muat ulang paksa')[0];
  assert.match(f, /^async function logout\(\)\{if\(!await tanya\(/);
  assert.ok(f.indexOf('syncPush()') < f.indexOf("tgCall('logout')"));
  assert.ok(f.includes('google.accounts.oauth2.revoke(token'));
  for (const k of ['lk2_tgs', 'lk2_tgc', 'lk2_tok', 'lk2_signed', 'lk2_cache', 'lk2_hint', 'lk2_tglog']) assert.ok(f.includes(`'${k}'`), k);
  assert.doesNotMatch(f, /'lk2_(prog|list|off)'/);
  assert.match(fnSrc('openAcct'), /\$\('logout'\)\.onclick=logout/);
  assert.match(fnSrc('openPrefs'), /\$\('pglogout'\)\.onclick=logout/);
});

test('muat ulang paksa tidak menghapus unduhan offline dan token', () => {
  const f = fnSrc('hardReload');
  assert.match(f, /k!=='layarku-token'&&k!=='ad-offline'/);
});

test('unduhan menghormati "Hanya Wi-Fi" dan mengirim notifikasi kalau diizinkan', () => {
  const f = fnSrc('dlWork');
  assert.match(f, /^function dlWork\(s\)\{if\(dlBusy\)return;if\(wifiOnly&&cellNow\(\)\)\{toast\(/);
  assert.match(f, /if\(wifiOnly&&cellNow\(\)\)\{fail=/);
  assert.match(f, /sysNotify\('Unduhan selesai'/);
  const n = fnSrc('sysNotify');
  assert.match(n, /if\(!notifOn\|\|!document\.hidden/);
  assert.match(n, /Notification\.permission!=='granted'/);
  assert.match(n, /showNotification\(/);
});

test('ketuk notifikasi membuka AniDrive lagi (sw.js)', () => {
  const sw = read('sw.js');
  assert.doesNotThrow(() => new vm.Script(sw));
  assert.match(sw, /addEventListener\('notificationclick'/);
  assert.match(sw, /clients\.openWindow\('\/'\)/);
});

test('uji jaringan & kecepatan hanya memakai alamat yang diizinkan CSP', () => {
  const csp = JSON.parse(read('vercel.json')).headers[0].headers.find(x => x.key === 'Content-Security-Policy').value;
  const conn = /connect-src ([^;]+)/.exec(csp)[1];
  for (const fn of ['pgNet', 'pgSpeed']) {
    const f = fnSrc(fn);
    for (const m of f.matchAll(/fetch\('(https:\/\/[^/']+)/g)) assert.ok(conn.includes(m[1]), m[1] + ' ada di CSP');
  }
  // uji kecepatan lewat service worker ke Drive (sama seperti saat menonton), maksimal 16 MB, dibatasi waktu
  const s = fnSrc('pgSpeed');
  assert.match(s, /fetch\('\/drive\/'\+e\.id/);
  assert.match(s, /bytes=0-'\+\(16\*1048576-1\)/);
  assert.match(s, /setTimeout\(\(\)=>ac\.abort\(\),15000\)/);
  // video yang sudah diunduh tidak dipakai (hasilnya akan palsu cepat)
  assert.match(extractConst(html(), 'pgVid'), /!offl\[e\.id\]/);
});

// Domain AniDrive pindah ke layarku-ani-drive.vercel.app (23 Des 2026). Alamat lama tak boleh tertinggal
// di APK, tautan rilis, atau pesan aplikasi; APK terbaru harus membuka alamat baru.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { ROOT, read } from './_util.mjs';

const NEW = 'layarku-ani-drive.vercel.app', OLD = 'layarku-mocha.vercel.app';

test('alamat lama tidak tersisa di kode, manifest Android, dan workflow rilis', () => {
  for (const f of ['index.html', 'sw.js', 'vercel.json', 'manifest.webmanifest', 'README.md',
    'android/app/src/main/AndroidManifest.xml', 'android/app/src/main/res/values/strings.xml', '.github/workflows/rilis.yml'])
    assert.ok(!read(f).includes(OLD), f + ' masih menyebut ' + OLD);
  const m = read('android/app/src/main/AndroidManifest.xml');
  assert.ok(m.includes(`android:value="https://${NEW}/"`));
  assert.ok(m.includes(`android:host="${NEW}"`));
  assert.ok(read('android/app/src/main/res/values/strings.xml').includes(`https://${NEW}`));
});

test('pesan batasan API key YouTube menyebut domain yang sedang dipakai', () => {
  assert.match(read('index.html'), /Tambahkan '\+location\.host\+'\/\* di pembatasan key/);
});

// baca satu entri dari APK (zip) tanpa dependensi
function unzipEntry(buf, name) {
  const e = buf.lastIndexOf(Buffer.from('PK\x05\x06', 'binary'));
  let p = buf.readUInt32LE(e + 16);
  const n = buf.readUInt16LE(e + 10);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const fl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42), fname = buf.toString('utf8', p + 46, p + 46 + fl);
    if (fname === name) {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const data = buf.subarray(start, start + csize);
      return method === 8 ? inflateRawSync(data) : data;
    }
    p += 46 + fl + xl + cl;
  }
  throw new Error(name + ' tidak ada');
}
const has = (b, s) => b.includes(Buffer.from(s, 'utf8')) || b.includes(Buffer.from(s, 'utf16le'));

test('APK terbaru membuka domain baru, versi naik, dan bertanda tangan v2', () => {
  const apks = readdirSync(join(ROOT, 'rilis')).filter(f => /^AniDrive-[\d.]+\.apk$/.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const latest = apks.at(-1);
  assert.equal(latest, 'AniDrive-1.5.apk');
  const buf = readFileSync(join(ROOT, 'rilis', latest));
  const man = unzipEntry(buf, 'AndroidManifest.xml'), arsc = unzipEntry(buf, 'resources.arsc');
  assert.ok(has(man, NEW) && !has(man, 'mocha'), 'manifest APK');
  assert.ok(has(arsc, NEW) && !has(arsc, 'mocha'), 'asset_statements APK');
  assert.ok(has(man, '1.5'));
  assert.ok(buf.includes(Buffer.from('APK Sig Block 42')), 'blok tanda tangan v2');
  // resources.arsc harus STORED dan rata 4 byte (wajib untuk targetSdk 30+)
  const i = buf.indexOf(Buffer.from('resources.arsc')) - 30;
  assert.equal(buf.readUInt32LE(i), 0x04034b50);
  assert.equal(buf.readUInt16LE(i + 8), 0);
  assert.equal((i + 30 + buf.readUInt16LE(i + 26) + buf.readUInt16LE(i + 28)) % 4, 0);
  const rd = read('rilis/README.md');
  assert.ok(rd.includes('1.5 (terbaru)') && rd.includes(`https://${NEW}`));
  assert.match(read('android/app/build.gradle'), /versionCode 6[\s\S]*versionName '1\.5'/);
});

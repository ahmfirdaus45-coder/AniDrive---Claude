import {test} from 'node:test';
import assert from 'node:assert/strict';
import {html, read, extractConst} from './_util.mjs';
const h = html();

test('potongan video dikirim sebagai byte langsung, base64 hanya cadangan', () => {
  const src = h.slice(h.indexOf('let natBinNo'), h.indexOf('async function natPump('));
  const out = [], post = [];
  const f = new Function('window', 'natPost', 'natB64', src + ';return natSend')({AniNative: {postMessage: m => out.push(m)}}, m => post.push(m), () => 'B64');
  f(258, new Uint8Array([9, 8, 7]), 1);
  assert.deepEqual([...new Uint8Array(out[0])], [2, 1, 0, 0, 9, 8, 7]);
  f(3, new Uint8Array([1]), 0);
  assert.deepEqual(post, [{t: 'pd', id: 3, d: 'B64'}]);
  const g = new Function('window', 'natPost', 'natB64', src + ';return natSend')({AniNative: {postMessage: () => { throw new Error('x'); }}}, m => post.push(m), () => 'B64');
  g(4, new Uint8Array([1]), 1);
  assert.equal(post[1].id, 4);
  g(5, new Uint8Array([1]), 1);
  assert.equal(post[2].id, 5);
});

test('aplikasi: utas UI tidak membongkar base64, layar cepat, R8 nyala', () => {
  const p = read('android/app/src/main/java/com/anidrive/app/Pump.java');
  const onData = p.slice(p.indexOf('static void onData('), p.indexOf('static void onBytes('));
  assert.doesNotMatch(onData, /Base64\.decode/);
  assert.match(read('android/app/src/main/java/com/anidrive/app/MainActivity.java'), /preferredDisplayModeId = want/);
  assert.match(read('android/app/build.gradle'), /minifyEnabled true/);
});

test('mode ringan hanya kalau benar-benar tersendat', () => {
  const f = new Function(extractConst(h, 'rgOver') + 'return rgOver')();
  assert.equal(f(10, 90), false);
  assert.equal(f(30, 90), true);
  assert.equal(f(30, 40), false);
});

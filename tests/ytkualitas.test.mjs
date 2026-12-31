// Iyos 31 Des: YouTube tersangkut di kualitas rendah sesudah internet sempat lambat; harus kembali ke 1080p atau lebih sendiri.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts } from './_util.mjs';
const src = inlineScripts(html()).join('\n'), cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const due = new Function(cut('function ytQDue(', 'function ytMax(') + 'return ytQDue')();
const jalan = (q, m, detik, st = { lo: 0, n: 0, at: 0 }) => { const o = []; for (let t = 0; t <= detik; t += 5) if (due(st, q, m, 1e6 + t * 1000)) o.push(t); return o; };
test('360p padahal ada 1080p: dimuat ulang paling banyak 3x, makin jarang', () => {
  const o = jalan(2, 5, 1200); assert.equal(o.length, 3); assert.equal(o[0], 15); assert.ok(o[1] - o[0] >= 60 && o[2] - o[1] >= 180);
});
test('1080p padahal ada 4K: tidak dipaksa, YouTube naik sendiri', () => assert.deepEqual(jalan(5, 7, 1200), []));
test('sudah tertinggi, atau kualitasnya tidak diketahui: dibiarkan', () => { for (const [q, m] of [[5, 5], [4, 4], [7, 7], [7, 9], [-1, 5], [3, -1]]) assert.deepEqual(jalan(q, m, 600), []); });
test('turun sebentar lalu naik lagi sendiri: tidak dimuat ulang', () => { const st = { lo: 0, n: 0, at: 0 }; for (let t = 0; t < 100; t += 5) assert.equal(due(st, t % 15 ? 2 : 5, 5, 1e6 + t * 1000), false); });
test('dimuat di detik yang sama, tidak saat hemat data, dijeda, atau hampir habis', () => {
  const run = o => { const c = []; new Function('YP', 'YE', 'saver', 'navigator', 'document', 'ytSave', 'c', `let ytCcN=3,ytQl={lo:1,n:0,at:0};${cut('const YQ=', 'let ytQl')}${cut('const ytQNow=', 'const ytQTxt')}ytMax()`)({ getPlayerState: () => o.st ?? 1, getCurrentTime: () => o.t ?? 100, getDuration: () => 1400, getPlaybackQuality: () => 'medium', getAvailableQualityLevels: () => ['hd1080', 'medium', 'auto'], loadVideoById: x => c.push(x) }, { yt: 'v' }, !!o.saver, {}, { hidden: !!o.hid }, () => {}, c); return c; };
  assert.deepEqual(run({}), [{ videoId: 'v', startSeconds: 100 }]);
  for (const o of [{ st: 2 }, { t: 1380 }, { saver: 1 }, { hid: 1 }]) assert.equal(run(o).length, 0);
});

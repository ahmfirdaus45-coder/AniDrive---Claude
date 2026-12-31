// Iyos 1 Jan: Ani-One Indonesia ditambahkan di samping Ani-One Asia, tanpa judul dobel dan tanpa playlist khusus member.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts } from './_util.mjs';
const src = inlineScripts(html()).join('\n');
const L = src.split('\n').filter(l => /^(const|function) (YT_CAT|YT_SKIP|CJK|ytClean|ytDub|ytRaw|ytTitle|ytTitle0|alNorm|SSR|ROMR|CNN|ytSn|ytBase|ytGKey|ytPick|best|ytTwin|EXS)\b|^const best=/.test(l));
const f = new Function('ld', 'alOf', L.join('\n').replace(/let ytPend=.*$/m, '') + ';return{ytTitle,ytGKey,ytPick,ytTwin,YT_SKIP,YT_SRC}')((k, d) => d, s => s.al);
test('judul playlist Ani-One Indonesia dibersihkan', () => {
  for (const [a, b] of [['【 OSHI NO KO 2 】', 'OSHI NO KO 2'], ['【 OSHI NO KO 】- Sub ID | Dub JP', 'OSHI NO KO'], ['【OSHI NO KO】Season 3', 'OSHI NO KO Season 3'], ['Kurumi si Pejuang Forex  | Sub Indo【 Ani-One Indonesia 】', 'Kurumi si Pejuang Forex'],
    ['Dub ID - Kaiju No. 8', 'Kaiju No. 8 (Dub Indonesia)'], ['HOTEL INHUMANS (ID DUB)', 'HOTEL INHUMANS (Dub Indonesia)'], ['Backflip!! - Sub Indo', 'Backflip!!'], ['Oshi no Ko Season 3 Sub ID - Dub JP', 'Oshi no Ko Season 3'], ['Reincarnated as a Sword Season 2 - Ani-One Indonesia', 'Reincarnated as a Sword Season 2'], ['👨‍🍳✨ Fermat Kitchen (ID Dub)', 'Fermat Kitchen (Dub Indonesia)'], ['《Egumi Legacy》|《哎咕島消失的舔甜歌姬》', 'Egumi Legacy']]) assert.equal(f.ytTitle(a), b);
});
test('playlist khusus member (ULTRA) dilewati', () => { for (const x of ['OVERLORD【Ani-One Asia ULTRA】', '#UltraEarlyBird JUJUTSU KAISEN', 'AOASHI S1 (ULTRA)']) assert.ok(f.YT_SKIP.test(x)); assert.ok(!f.YT_SKIP.test('ULTRAMAN Season 2')); });
test('judul sama di dua channel: yang paling lengkap, seri = channel pertama; dub tidak ikut terbuang', () => {
  const [A, I] = f.YT_SRC.map(x => x.lab), mk = (id, title, src, n, al) => ({ id, yt: 1, title, src, al, eps: Array.from({ length: n }, () => ({})) });
  assert.deepEqual(f.ytPick([mk('a', 'X', A, 12), mk('b', 'X', I, 12), mk('c', 'Y', A, 5), mk('d', 'Y', I, 12), mk('e', 'X (Dub Indonesia)', I, 12)]).map(s => s.id), ['a', 'd', 'e']);
  assert.deepEqual([...f.ytTwin([mk('a', 'Forex', A, 13, { id: 1 }), mk('b', 'Kurumi', I, 13, { id: 1 }), mk('c', 'Kurumi (Dub Indonesia)', I, 13, { id: 1 }), mk('d', 'Lain', I, 3, null)])], ['b']);
});

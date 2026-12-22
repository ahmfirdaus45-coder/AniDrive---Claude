// Iyos lapor subtitel bertabrakan: lirik karaoke romaji ditimpa terjemahannya, dan baris berbeda gaya (margin beda)
// di perataan yang sama saling menimpa. Kini lirik lagu tidak diterjemahkan, dan baris tanpa \pos dengan
// perataan sama ditumpuk dalam satu kotak seperti libass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
const mkSong = new Function(extractConst(src, 'mkSong') + '\nreturn mkSong;')();

test('mkSong: karaoke \\k dan gaya romaji/kanji tidak diterjemahkan', () => {
  assert.equal(mkSong({ st: 'default', tx: '{\\k20}ko{\\k30}ko{\\k25}ro' }), true);
  assert.equal(mkSong({ st: 'op romaji', tx: 'kokoro no naka' }), true);
  assert.equal(mkSong({ st: 'ed-kanji', tx: '心の中' }), true);
  assert.equal(mkSong({ st: 'op-eng', tx: 'Inside my heart' }), false); // terjemahan lagu tetap diterjemahkan
  assert.equal(mkSong({ st: 'default', tx: 'Where are you going?' }), false);
});

test('antrean terjemahan melewati baris lagu', () => {
  const MK = { meta: { tr: [{ n: 1, t: 'ass' }, { n: 2, t: 'srt' }] } };
  const env = { MK, srtAss: x => 'S:' + x, mkSong };
  const code = extractConst(src, 'mkAssEv') + '\n' + extractConst(src, 'mkTrSrc') + '\nreturn mkTrSrc;';
  const f = new Function(...Object.keys(env), code)(...Object.values(env));
  assert.equal(f({ n: 1, x: '0,0,OP Romaji,,0,0,0,,{\\k20}ko' }), '');
  assert.equal(f({ n: 1, x: '0,0,Default,,0,0,0,,Hello, there' }), 'Hello, there');
  assert.equal(f({ n: 2, x: 'hi' }), 'S:hi');
});

test('baris berbeda margin di perataan sama masuk satu kotak', () => {
  const assBox = new Function(extractConst(src, 'assBox') + '\nreturn assBox;')();
  assert.equal(assBox(8), assBox(8));
  assert.notEqual(assBox(8), assBox(2));
  assert.match(src, /bk=assBox\(ln\.an\)/);
  assert.match(src, /el\.style\.marginLeft=ml\+'px'/);
});

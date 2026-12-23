// Jenis file Awanku Drive yang tak punya mime ditebak dari akhiran nama saja.
// Dulu ".mp4" di mana pun di nama dianggap video, jadi subtitel "Ep 01.mp4.srt" ikut tampil sebagai episode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
const { awkMime } = new Function(extractConst(src, 'AWK_MIME') + '\n' + extractConst(src, 'awkMime') + '\nreturn {awkMime};')();

test('akhiran ganda: yang dipakai akhiran terakhir', () => {
  assert.equal(awkMime('Ep 01.mp4.srt'), 'application/x-subrip');
  assert.equal(awkMime('Ep 01.mp4.ass'), 'text/x-ssa');
  assert.equal(awkMime('Ep 01.mp4.part'), 'application/octet-stream');
  assert.ok(!awkMime('Film.mp4.vtt').startsWith('video/'));
});

test('video, audio, gambar dikenali, huruf besar & spasi di ujung tak masalah', () => {
  assert.equal(awkMime('a.MP4'), 'video/mp4');
  assert.equal(awkMime('a.m4v'), 'video/mp4');
  assert.equal(awkMime('a.mkv '), 'video/x-matroska');
  assert.equal(awkMime('a.mov'), 'application/octet-stream', 'jenis video lain tetap seperti dulu (jalur putar tak diubah)');
  assert.equal(awkMime('a.flac'), 'audio/flac');
  assert.equal(awkMime('a.opus'), 'audio/ogg');
  assert.equal(awkMime('cover.JPEG'), 'image/jpeg');
  assert.equal(awkMime('info.txt'), 'text/plain');
  assert.equal(awkMime('tanpa akhiran'), 'application/octet-stream');
  assert.equal(awkMime(''), 'application/octet-stream');
});

// Nomor episode dari nama file: huruf e di akhir kata tidak lagi terbaca sebagai penanda episode,
// dan angka season/resolusi/tahun tidak lagi dipakai sebagai nomor episode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './_util.mjs';

const { epNum } = load(['VIDEXT', 'AUDEXT', 'epNum']);

test('huruf e di akhir kata bukan penanda episode', () => {
  assert.equal(epNum('Steins Gate 0 - 05.mkv'), 5);
  assert.equal(epNum('Movie 2 - 03.mp4'), 3);
  assert.equal(epNum('One Piece 1080p - 07.mkv'), 7);
});

test('angka season dan resolusi dilewati', () => {
  assert.equal(epNum('Love Live S2 03.mp4'), 3);
  assert.equal(epNum('Judul Season 2 - 04.mkv'), 4);
  assert.equal(epNum('[Grup] Judul - 05 [1080p][x265].mkv'), 5);
  assert.equal(epNum('Judul (2019) 03.mp4'), 3);
  assert.equal(epNum('Judul 03 1080p.mkv'), 3);
});

test('penanda Ep/Episode/E tetap dipakai seperti dulu', () => {
  assert.equal(epNum('Episode 12.mp4'), 12);
  assert.equal(epNum('Judul Ep.4.mkv'), 4);
  assert.equal(epNum('Judul E09.mkv'), 9);
  assert.equal(epNum('Judul_EP05.mkv'), 5);
  assert.equal(epNum('S1E05.mkv'), 5);
});

test('nama yang dulu sudah benar tetap sama', () => {
  assert.equal(epNum('01 - Awal Cerita 2.mkv'), 1);
  assert.equal(epNum('[Grup] Judul - 02 [1080p].mkv'), 2);
  assert.equal(epNum('Judul_05.eng'), 5);
  assert.equal(epNum('[01].mkv'), 1);
  assert.equal(epNum('Trek 3.mp3'), 3);
  assert.equal(epNum('Tanpa nomor.mp4'), 9999);
});

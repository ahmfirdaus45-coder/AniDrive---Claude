// Cari: dulu norm() hanya menyisakan a-z, angka, kana dan kanji. Hangul (setelah NFD jadi jamo) dan Kiril ikut terbuang,
// jadi judul Korea/Rusia tidak pernah ketemu dan kata kunci Korea dianggap kosong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './_util.mjs';

const { norm, fscore } = load(['norm', 'lev', 'fscore']);

test('Hangul dan Kiril dipertahankan', () => {
  assert.equal(norm('사랑의 불시착'), '사랑의 불시착');
  assert.equal(norm('Ночной Дозор'), 'ночнои дозор', 'tanda di atas huruf dibuang seperti aksen Latin, sama untuk kata kunci dan judul');
  assert.ok(fscore(norm('ночной'), 'Ночной Дозор') >= 3);
  assert.ok(fscore(norm('불시착'), '사랑의 불시착 (Crash Landing on You)') >= 3);
  assert.ok(fscore(norm('дозор'), 'Ночной Дозор') >= 3);
});

test('perilaku lama tetap: aksen Latin dibuang, kana/kanji tetap, tanda baca jadi spasi', () => {
  assert.equal(norm('Pokémon: Mewtwo Strikes Back!'), 'pokemon mewtwo strikes back');
  assert.equal(norm('鬼滅の刃'), '鬼滅の刃');
  assert.equal(norm('ガンダム'), 'ガンダム');
  assert.ok(fscore(norm('ガンダム'), 'ガンダム SEED') >= 3);
  assert.equal(norm('  Re:Zero_S2  '), 're zero s2');
  assert.equal(norm(null), '');
});

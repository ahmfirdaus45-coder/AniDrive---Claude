// Subtitel yang namanya tidak sama dengan video mana pun dipasangkan lewat nomor episodenya.
// Dulu yang dipakai angka pertama di nama file, jadi "Show.S01E05.srt" masuk ke episode 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './_util.mjs';

const { loneEp, epNum, seOf } = load(['VIDEXT', 'AUDEXT', 'SUBEXT', 'SEN', 'SEO', 'SEW', 'SER', 'SEP', 'SEF', 'SEV', 'seOf', 'epNum', 'seMark', 'loneEp']);
const eps = names => names.map((nm, i) => ({ id: 'v' + i, name: nm, n: epNum(nm), ...seOf(nm) }));

test('S01E05 masuk ke episode 5, bukan episode 1', () => {
  const E = eps(['Episode 01.mp4', 'Episode 05.mp4']);
  assert.equal(loneEp(E, 'Show.S01E05.Indonesian.srt')?.id, 'v1');
});

test('season ikut dicocokkan kalau video punya season', () => {
  const E = eps(['Show S01E03.mkv', 'Show S02E03.mkv']);
  assert.equal(loneEp(E, 'sub S02E03 indo.ass')?.id, 'v1');
  assert.equal(loneEp(E, 'sub S01E03.ass')?.id, 'v0');
});

test('nama biasa "- 05" dan "Ep 2" tetap cocok seperti dulu', () => {
  const E = eps(['[Grup] Judul - 02 [1080p].mkv', '[Grup] Judul - 05 [1080p].mkv']);
  assert.equal(loneEp(E, 'Judul_05.eng.srt')?.id, 'v1');
  assert.equal(loneEp(E, 'Ep 2.vtt')?.id, 'v0');
});

test('tanpa nomor atau nomor tidak ada: tidak dipasang ke mana pun', () => {
  const E = eps(['Episode 01.mp4', 'Episode 02.mp4']);
  assert.equal(loneEp(E, 'eng.ass'), null);
  assert.equal(loneEp(E, 'Episode 09.srt'), null);
});

// Perkiraan "Lewati Intro" (tanpa data AniSkip/tanda sendiri) hanya untuk episode, tidak untuk film.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { introGuess } = load(['MOVIE_CATS', 'introGuess']);
const S = (cat, n) => ({ cat, eps: Array.from({ length: n }, (_, i) => ({ id: 'e' + i })) });

test('episode anime 24 menit tetap dapat perkiraan intro', () => {
  assert.equal(introGuess(S('Anime', 12), 1440), true);
  assert.equal(introGuess(S('', 1), 1440), true);
});

test('film tidak dapat perkiraan intro', () => {
  assert.equal(introGuess(S('Movie', 1), 6000), false);
  assert.equal(introGuess(S(' film ', 2), 2000), false);
  assert.equal(introGuess(S('Anime', 1), 5400), false);
});

test('video pendek tetap tanpa perkiraan', () => {
  assert.equal(introGuess(S('Anime', 12), 300), false);
});

test('skipNow memakai introGuess', () => {
  assert.match(html(), /introGuess\(curS,V\.duration\)&&t>=5&&t<180/);
});

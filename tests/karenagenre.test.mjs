// Rak "Karena kamu nonton…": judul mirip lewat genre AniList, bukan cuma kategori yang sama.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { becausePick } = load(['becausePick']);
const t = (id, cat, g) => ({ id, cat, g });
const alg = s => s.g;

test('genre sama didahulukan, termasuk dari kategori lain', () => {
  const seed = t('s', 'Anime', ['Action', 'Fantasy', 'Adventure']);
  const pool = [seed, t('a', 'Anime', ['Romance']), t('b', 'Movie', ['Action', 'Fantasy']), t('c', 'Anime', ['Action', 'Fantasy', 'Adventure']), t('d', 'Movie', ['Action']), t('e', 'Anime', null)];
  const r = becausePick(seed, pool, alg).map(x => x.id);
  assert.deepEqual(r.slice(0, 2), ['c', 'b']);
  assert.ok(!r.includes('a'), 'kategori sama tapi genre beda: tidak masuk');
  assert.ok(!r.includes('d'), 'kategori lain dengan satu genre sama: tidak masuk');
  assert.ok(r.includes('e'), 'kategori sama tanpa data genre tetap masuk');
  assert.ok(!r.includes('s'));
});

test('judul sumber tanpa genre: perilaku lama (kategori sama)', () => {
  const seed = t('s', 'Donghua', null);
  const r = becausePick(seed, [t('a', 'Donghua', ['Action']), t('b', 'Anime', ['Action'])], alg).map(x => x.id);
  assert.deepEqual(r, ['a']);
});

test('becauseRow memakai becausePick', () => assert.match(html(), /const r=becausePick\(seed,S\.filter/));

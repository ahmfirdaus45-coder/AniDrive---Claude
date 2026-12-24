// Klip memakai YouTube Shorts yang memang tentang animenya; kalau tidak ada, trailer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html(), a = h.indexOf('const shNorm='), b = h.indexOf('let SHX=');
const { shPick, shKeys } = new Function(h.slice(a, b) + ';return{shPick,shKeys}')();
const v = (id, title, o = {}) => ({ id, snippet: { title, channelTitle: o.ch || 'x', tags: o.tags }, contentDetails: { duration: o.d || 'PT40S' }, status: { embeddable: o.e !== false }, player: { embedWidth: o.w || 562, embedHeight: o.h || 1000 }, statistics: { viewCount: o.n || 10 } });

test('hanya video berdiri, pendek, boleh ditanam, dan menyebut judulnya', () => {
  const l = [v('ok', 'Sousou no Frieren clip'), v('rebah', 'Sousou no Frieren', { w: 1000, h: 562 }), v('lama', 'Sousou no Frieren', { d: 'PT4M' }), v('kunci', 'Sousou no Frieren', { e: false }), v('lain', 'One Piece moment')];
  assert.deepEqual(shPick(l, ['Sousou no Frieren Season 2']), ['ok']);
});
test('kanal resmi didahulukan, editan penggemar dibuang', () => {
  const l = [v('ramai', 'Frieren best moment', { n: 9e6 }), v('resmi', 'Frieren | Official', { ch: 'Crunchyroll', n: 100 }), v('amv', 'Frieren AMV edit', { n: 9e8 })];
  assert.deepEqual(shPick(l, ['Frieren: Beyond Journey']), ['resmi', 'ramai']);
});
test('kata kunci judul tanpa season dan anak judul', () => {
  assert.deepEqual(shKeys(['Mushoku Tensei: Jobless Reincarnation (TV) Season 3']), ['mushoku tensei jobless reincarnation', 'mushoku tensei']);
  assert.deepEqual(shKeys(['K']), []);
});

test('"Bukan anime ini": digabung dari perangkat lain dan tidak dipakai lagi', () => {
  const src = /function shxMerge\(R\)\{.*\}/.exec(h)[0], ok = /const shOk=.*;/.exec(h)[0];
  const x = new Function('sv', `let SHX={a:['AAAAAAAAAAA']};${ok}${src};return{shxMerge,shOk,get:()=>SHX}`)(() => {});
  assert.equal(x.shxMerge({ a: ['BBBBBBBBBBB', '<b>'] }), true);
  assert.deepEqual(x.get(), { a: ['AAAAAAAAAAA', 'BBBBBBBBBBB'] });
  assert.equal(x.shxMerge({ a: ['AAAAAAAAAAA', 'BBBBBBBBBBB'] }), false);
  assert.deepEqual(x.shOk('a', ['AAAAAAAAAAA', 'CCCCCCCCCCC']), ['CCCCCCCCCCC']);
});

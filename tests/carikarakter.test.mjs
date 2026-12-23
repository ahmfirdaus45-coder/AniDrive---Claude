// Cari lewat karakter / pengisi suara: hasil AniList dicocokkan ke judul di koleksi lewat ID MyAnimeList.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { ppMatch } = load(['ppMatch']);

test('karakter & seiyuu dipetakan ke judul koleksi, yang sudah tampil dilewati', () => {
  const mine = new Map([[1, { id: 'a', title: 'A' }], [2, { id: 'b', title: 'B' }], [3, { id: 'c', title: 'C' }]]);
  const d = {
    c: { characters: [{ name: { full: 'Frieren' }, media: { nodes: [{ idMal: 1 }, { idMal: 99 }] } }, { name: { full: 'Tanpa Koleksi' }, media: { nodes: [{ idMal: 50 }] } }] },
    v: { staff: [{ name: { full: 'Atsumi Tanezaki' }, characterMedia: { nodes: [{ idMal: 2, type: 'ANIME' }, { idMal: 3, type: 'MANGA' }, { idMal: 1, type: 'ANIME' }, { idMal: 2, type: 'ANIME' }] } }] },
  };
  const g = ppMatch(d, mine, new Set(['b']));
  assert.deepEqual(g.map(x => [x.k, x.n, x.l.map(s => s.id)]), [['Karakter', 'Frieren', ['a']], ['Pengisi suara', 'Atsumi Tanezaki', ['a']]]);
  assert.deepEqual(ppMatch(null, mine), []);
});

test('Cari memanggil ppAsk mulai 3 huruf', () => assert.match(html(), /if\(raw\.length>=3\)ppAsk\(raw,tk,new Set\(ss\.map\(x=>x\.id\)\)\);/));

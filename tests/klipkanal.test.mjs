// Iyos 1 Jan: Shorts kanal Venimee & Rizky Anime ikut di Klip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html(), a = h.indexOf('const YCH='), b = h.indexOf('function clipList(){');
const mk = (st = {}, yget) => new Function('ld', 'sv', 'ytHas', 'navigator', 'yget', 'SHX', h.match(/const isoSec=.*/)[0] + h.slice(a, b) + ';return{YCH,ychPick,ychLoad,ychTake,ychMix,ychSeen,ychCard,get:()=>ychC}')((k, d) => st[k] ?? d, (k, v) => { st[k] = v; }, () => true, {}, yget, st.shx || {});
const vid = (id, d = 'PT40S', o = {}) => ({ id, snippet: { title: 'Judul #anime #fyp' }, contentDetails: { duration: d, ...o.c }, status: { embeddable: o.e !== false } });
const isi = m => Object.fromEntries(m.map(id => [id, { at: Date.now(), l: Array.from({ length: 20 }, (_, i) => ({ id: id.slice(2, 8) + String(i).padStart(5, '0'), t: 'x' })) }]));
const ID = ['UCBNzC3X1JYHHcDuM36T9FLg', 'UCgPe-blL18_Lc8LWrF94WOA'];
test('hanya video yang boleh ditanam; tagar dibuang dari judul', () => {
  assert.deepEqual(mk().ychPick([vid('a'), vid('b', 'PT9M'), vid('c', 'PT40S', { e: false }), vid('d', 'PT40S', { c: { contentRating: { ytRating: 'ytAgeRestricted' } } })]), [{ id: 'a', t: 'Judul' }]);
});
test('daftar Shorts kanal diambil tanpa pencarian, sekali per 6 jam', async () => {
  const log = [], x = mk({}, async (p, q) => { log.push(p + ':' + (q.playlistId || '')); return { items: p === 'videos' ? [vid('v')] : [{ contentDetails: { videoId: 'v' } }] }; });
  assert.equal(await x.ychLoad(), 2); assert.equal(await x.ychLoad(), 0);
  assert.deepEqual(log.filter(l => l.startsWith('playlistItems')), ID.map(i => 'playlistItems:UUSH' + i.slice(2)));
  assert.equal(log.length, 4);
});
test('diselipkan tiap 2 klip, dua kanal bergantian, klip sendiri tetap di atas', () => {
  const x = mk({ lk2_ych: isi(ID) }), L = x.ychMix([{ mine: 1 }, ...Array.from({ length: 12 }, () => ({ s: {} }))], 1);
  assert.deepEqual(L.slice(0, 7).map(y => y.mine ? 'M' : y.ch ? 'K' : 'a').join(''), 'MaaKaaK');
  const c = L.filter(y => y.ch); assert.equal(c.length, 6); assert.notEqual(c[0].ch.id, c[1].ch.id);
});
test('yang sudah lewat belakangan, yang ditolak tidak muncul', () => {
  const l = isi([ID[0]]), ids = l[ID[0]].l.map(v => v.id), x = mk({ lk2_ych: l, lk2_ychs: ids.slice(0, 15), shx: { ych: [ids[19]] } }), got = x.ychTake(4).map(y => y.tr);
  assert.deepEqual([...got].sort(), ids.slice(15, 19));
});
test('tanpa data kanal, klip lama tidak berubah', () => { const L = [{ s: 1 }, { s: 2 }]; assert.deepEqual(mk().ychMix(L, 0), L); });

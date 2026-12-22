// Folder "AniDrive Data" (riwayat & thumbnail) dipindah ke dalam folder sumber AniDrive (Aplikasi > AniDrive), dan folder
// data kembar di Drive Saya disatukan. Dulu riwayat dan thumbnail pertama bisa sama-sama membuat folder baru di Drive Saya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, dataPlan, dataOf, subtree, withMeta, parseMeta } from '../tgsrc/awkindex.mjs';
import { read } from './_util.mjs';

const cap = (meta) => `${meta.k === 'd' ? '📁 ' : ''}${meta.n}\n\n#awkdrive ${JSON.stringify(meta)}`;
let mid = 900;
const msg = (meta, doc) => ({ msgId: mid--, text: cap(meta), ...(doc || {}) });
function channel() {
  return [
    msg({ id: 'st2', k: 'f', n: 'anidrive-state.json', p: 'd2', e: 9 }, { size: 20 }),
    msg({ id: 'th2', k: 'f', n: 'thumb-awk_e1.jpg', p: 'd2', e: 8 }, { size: 3 }),
    msg({ id: 'th1', k: 'f', n: 'thumb-awk_e2.jpg', p: 'd1', e: 7 }, { size: 3 }),
    msg({ id: 'st1', k: 'f', n: 'anidrive-state.json', p: 'd1', e: 5 }, { size: 10 }),
    msg({ id: 'th0', k: 'f', n: 'thumb-awk_e3.jpg', p: 'd1', e: 4 }, { size: 3 }),
    msg({ id: 'd2', k: 'd', n: 'AniDrive Data', p: 'root', cr: 2 }),
    msg({ id: 'd1', k: 'd', n: 'AniDrive Data', p: 'root', cr: 1 }),
    msg({ id: 'ep', k: 'f', n: 'Ep 01.mkv', p: 'show' }, { size: 9 }),
    msg({ id: 'show', k: 'd', n: 'Frieren', p: 'cat' }),
    msg({ id: 'cat', k: 'd', n: 'Anime', p: 'ani' }),
    msg({ id: 'ani', k: 'd', n: 'AniDrive', p: 'apl' }),
    msg({ id: 'apl', k: 'd', n: 'Aplikasi', p: 'root' }),
  ];
}

test('dataPlan: folder data dengan isi terbanyak dipindah ke folder sumber, isi kembarannya disatukan', () => {
  const plan = dataPlan(buildIndex(channel()), 'ani');
  assert.equal(plan.target, 'd1');
  assert.deepEqual(plan.moves.map((m) => `${m.id}>${m.to}`).sort(), ['d1>ani', 'st2>d1', 'th2>d1'].sort());
});

test('dataPlan: sudah di tempatnya dan tidak ada kembaran -> tidak ada yang dipindah', () => {
  const ch = channel().filter((r) => !/"p":"d2"|"id":"d2"/.test(r.text)).map((r) => (/"id":"d1"/.test(r.text) ? { ...r, text: r.text.replace('"p":"root"', '"p":"ani"') } : r));
  assert.deepEqual(dataPlan(buildIndex(ch), 'ani'), { target: 'd1', moves: [] });
  assert.equal(dataPlan(buildIndex(ch.filter((r) => !/AniDrive Data/.test(r.text))), 'ani'), null);
});

test('dataPlan: folder data yang sudah di dalam folder sumber didahulukan walau isinya lebih sedikit', () => {
  const ch = channel().map((r) => (/"id":"d2"/.test(r.text) ? { ...r, text: r.text.replace('"p":"root"', '"p":"ani"') } : r));
  const plan = dataPlan(buildIndex(ch), 'ani');
  assert.equal(plan.target, 'd2');
  assert.deepEqual(plan.moves.map((m) => m.id).sort(), ['st1', 'th0', 'th1']);
});

test('dataOf memakai folder pilihan, dan folder data tidak tampil sebagai kategori', () => {
  const ch = channel().map((r) => (/"id":"d1"/.test(r.text) ? { ...r, text: r.text.replace('"p":"root"', '"p":"ani"') } : r));
  const items = buildIndex(ch);
  const d = dataOf(items, 'ani');
  assert.equal(d.f, 'd1');
  assert.equal(d.st.id, 'st1');
  const ids = subtree(items, 'ani', d.f).map((x) => x.id).sort();
  assert.deepEqual(ids, ['cat', 'ep', 'show']);
});

test('withMeta: hanya JSON sesudah tanda #awkdrive yang berubah', () => {
  const t = cap({ id: 'd1', k: 'd', n: 'AniDrive Data', p: 'root' });
  const u = withMeta(t, { id: 'd1', k: 'd', n: 'AniDrive Data', p: 'ani', e: 5 });
  assert.ok(u.startsWith('📁 AniDrive Data\n\n#awkdrive '));
  assert.deepEqual(parseMeta(u), { id: 'd1', k: 'd', n: 'AniDrive Data', p: 'ani', e: 5 });
});

test('worker: folder data dibuat sekali, dicari dulu, dibuat di folder sumber; scan memindahkan & melewati folder data', () => {
  const w = read('tgsrc/worker.js');
  assert.match(w, /if \(!dataFP\) dataFP = \(async \(\) => \{/);
  assert.match(w, /getMessages\(peer, \{ search: DATA_NAME/);
  assert.match(w, /p: rootF \|\| 'root'/);
  assert.match(w, /await placeData\(items, root\.id, texts\)/);
  assert.match(w, /subtree\(items, root\.id, data\?\.f \|\| ''\)/);
  const h = read('index.html');
  assert.match(h, /tgCall\('statePut',\{text:body,f:D\.f\|\|'',st:D\.st\|\|null,root:awRoot\|\|''\}\)/);
  assert.match(h, /const mv=!ld\('lk2_awdmv',0\),upd=await refreshLib\(mv\)/);
  assert.match(h, /new Worker\('\/tg-worker\.js\?v=\d+'\)/);
});

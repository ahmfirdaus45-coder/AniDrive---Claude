// Sambungan Telegram yang mati diam-diam disambung ulang saat app dibuka lagi; asisten & tulisan sesuai sumber Awanku.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSender } from '../tgsrc/span.mjs';
import { html, read } from './_util.mjs';

const S = (o = {}) => ({ n: 0, isReconnecting: false, isConnected: () => true, reconnect() { this.n++; }, ...o });
const mati = () => new Promise(() => {});

test('menjawab (walau galat): dibiarkan', async () => {
  const s = S();
  assert.equal(await checkSender(s, async () => 1, () => 0, 30), 'hidup');
  assert.equal(await checkSender(s, async () => { throw new Error('x'); }, () => 0, 30), 'hidup');
  assert.equal(s.n, 0);
});
test('tak menjawab: disambung ulang sekali', async () => {
  const s = S();
  assert.equal(await checkSender(s, mati, () => 0, 30), 'ulang');
  assert.equal(s.n, 1);
});
test('jaringan lambat tapi data masih masuk: tidak diputus', async () => {
  const s = S();
  assert.equal(await checkSender(s, mati, () => Date.now(), 30), 'hidup');
  assert.equal(s.n, 0);
});
test('sedang menyambung atau sudah putus: dilewati', async () => {
  assert.equal(await checkSender(S({ isReconnecting: true }), mati, () => 0, 30), 'lewati');
  assert.equal(await checkSender(S({ isConnected: () => false }), mati, () => 0, 30), 'lewati');
  assert.equal(await checkSender(null, mati, () => 0, 30), 'lewati');
});
test('halaman memanggil wake dan worker terbangun memuatnya', () => {
  assert.match(html(), /tgCall\('wake'\)/);
  assert.match(read('tg-worker.js'), /wake:/);
});
test('asisten tampil tanpa login Google di mode Awanku', () => {
  assert.match(html(), /aiOk=!!j\.ai\|\|!t&&!!j\.siap/);
  assert.match(read('api/asisten.js'), /siap: !!ai\(\)/);
});

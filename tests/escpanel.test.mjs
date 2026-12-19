// Panel pemutar (kecepatan, episode, subtitel) yang terbuka: Esc cukup menutup panelnya, dan menutup pemutar
// dengan panel masih terbuka tidak meninggalkan riwayat "kembali" yang basi. Dulu pemutar ditutup langsung,
// sehingga tombol kembali berikutnya harus ditekan berkali-kali dan bisa membuka ulang halaman detail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

function harness(stack) {
  const NS = [...stack], log = [];
  const topNav = () => NS[NS.length - 1];
  let afterPop = null;
  const undo = e => log.push('undo:' + e.t);
  const closeP = () => log.push('closeP');
  // history.back tiruan: buang satu entri, jalankan undo, lalu afterPop (seperti penangan popstate di index.html)
  const pend = [];
  const history = { back: () => pend.push(() => { undo(NS.pop()); if (afterPop) { const f = afterPop; afterPop = null; f(); } }) };
  const src = extractConst(html(), 'closePlayer');
  const api = new Function('topNav', 'history', 'closeP', 'set', `
    ${src.replace(/afterPop=/g, 'set(').replace(/set\(\(\)=>closePlayer\(\);/, 'set(()=>closePlayer());')}
    return closePlayer;`);
  const closePlayer = api(topNav, history, closeP, f => { afterPop = f; });
  const flush = () => { while (pend.length) pend.shift()(); };
  return { closePlayer, flush, NS, log };
}

test('menutup pemutar saat panel terbuka: panel lalu pemutar dibuang dari riwayat', () => {
  const h = harness([{ t: 'player' }, { t: 'panel' }]);
  h.closePlayer();
  h.flush();
  assert.deepEqual(h.NS, [], 'tidak ada entri riwayat yang tertinggal');
  assert.deepEqual(h.log, ['undo:panel', 'undo:player']);
});

test('tanpa panel: perilaku lama tetap (satu langkah kembali)', () => {
  const h = harness([{ t: 'player' }]);
  h.closePlayer();
  h.flush();
  assert.deepEqual(h.NS, []);
  assert.deepEqual(h.log, ['undo:player']);
});

test('Esc menutup panel lebih dulu, bukan seluruh pemutar', () => {
  assert.match(html(), /if\(e\.key==='Escape'\)\{if\(\$\('ppanel'\)\.classList\.contains\('on'\)\)closePanel\(\);else if/);
});

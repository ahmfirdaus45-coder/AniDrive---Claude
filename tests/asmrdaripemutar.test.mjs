// Trek audio diputar saat pemutar video masih terbuka (mis. dari daftar episode di panel):
// pemutar mini baru dibuka sesudah pemutar video benar-benar tertutup. Dulu pemutar mini dibuka sebelum
// history.back selesai, lalu popstate itu ikut menutupnya lagi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

function harness(stack) {
  const NS = [...stack], log = [], pend = [];
  const topNav = () => NS[NS.length - 1];
  let take = () => null;
  const history = { back: () => pend.push(() => { log.push('undo:' + NS.pop().t); const f = take(); if (f) f(); }) };
  const o = new Function('topNav', 'history', 'closeP', `let afterPop=null;
    ${extractConst(html(), 'closePlayer')}
    return {closePlayer,take:()=>{const f=afterPop;afterPop=null;return f}};`)(topNav, history, () => log.push('closeP'));
  take = o.take;
  return { closePlayer: o.closePlayer, flush: () => { while (pend.length) pend.shift()(); }, NS, log };
}

for (const stack of [[{ t: 'player' }], [{ t: 'player' }, { t: 'panel' }], [{ t: 'player' }, { t: 'land' }, { t: 'panel' }]]) {
  test(`callback jalan sesudah semua entri ditutup (${stack.map(x => x.t).join(' > ')})`, () => {
    const h = harness(stack);
    let at = null;
    h.closePlayer(() => { at = h.NS.length; h.log.push('lanjut'); });
    assert.equal(at, null, 'belum jalan sebelum history.back selesai');
    h.flush();
    assert.equal(at, 0);
    assert.equal(h.log.at(-1), 'lanjut');
  });
}

test('tanpa entri riwayat: pemutar ditutup langsung lalu callback jalan', () => {
  const h = harness([]);
  let ran = 0;
  h.closePlayer(() => ran++);
  assert.deepEqual(h.log, ['closeP']);
  assert.equal(ran, 1);
});

test('playA menunggu pemutar video tertutup sebelum membuka pemutar mini', () => {
  const src = extractConst(html(), 'playA');
  assert.match(src, /closePlayer\(\(\)=>playA\(s,e,at,quiet,1\)\);return\}/);
});

// Mode Awanku Drive: sinkron yang gagal diulang, uji kecepatan tanpa Google, dan pesan pemutar menyebut Telegram.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, read, extractConst } from './_util.mjs';

const src = html();

function drv(res) {
  const saved = {};
  const f = new Function('res', 'saved', `let awPts=10,awBn='',cFD=[],SA=[],BN=[],AWM={},cTok='';const isAwk=()=>true,isAwkId=()=>true,ld=()=>({}),sv=(k,v)=>{saved[k]=v},tgStart=async()=>'ok',tgCall=async()=>res;
async ${extractConst(src, 'drvChanged')}
return drvChanged().then(r=>({r,awPts}));`);
  return f(res, saved).then(x => ({ ...x, saved }));
}
test('ada perubahan: penanda lama dipertahankan sampai daftar berhasil dibaca', async () => {
  const x = await drv({ changed: true, pts: 11 });
  assert.equal(x.r, true);
  assert.equal(x.awPts, 10);
  assert.deepEqual(x.saved, {});
});
test('tanpa perubahan: penanda maju', async () => {
  const x = await drv({ changed: false, pts: 11 });
  assert.equal(x.r, false);
  assert.equal(x.saved.lk2_awpts, 11);
});
test('uji kecepatan video Awanku tidak meminta login Google', () => {
  assert.match(extractConst(src, 'pgSpeed'), /if\(!isAwkId\(e\.id\)\)\{await ensureToken\(\)/);
});

function fail(st, wait, onLine = true) {
  const out = [];
  const f = new Function('out', 'fetch', 'navigator', `const dimg=x=>x,isAwkId=id=>/^awk_/.test(id);const e={id:'awk_1'};let curE=e;const cdMsg=(t,b)=>out.push(t+' '+b),netMsg=(e,at,tg)=>out.push(tg?'TG':'NET');
async ${extractConst(src, 'cdFail')}
return cdFail(e,0,4);`);
  return f(out, async () => ({ status: st, headers: { get: () => wait || null }, json: async () => ({}) }), { onLine }).then(() => out[0]);
}
test('Telegram membatasi (429): pesan menyebut Telegram dan lama tunggu, bukan Google Drive', async () => {
  const m = await fail(429, '300');
  assert.match(m, /Telegram lagi membatasi/);
  assert.match(m, /5 menit/);
  assert.doesNotMatch(m, /Google/);
  assert.match(await fail(429), /beberapa menit/);
});
test('Telegram tak menjawab dibedakan dari internet putus', async () => {
  assert.equal(await fail(502), 'TG');
  assert.equal(await fail(504, null, false), 'NET');
  assert.match(read('sw.js'), /X-Awk-Wait/);
});
test('keterangan menunggu berisi lama tunggu', () => {
  const { awkWaitTxt: f } = new Function(extractConst(src, 'awkWaitTxt') + 'return {awkWaitTxt}')();
  assert.match(f(5, false), /Menyambung.*5 detik$/);
  assert.match(f(25, true), /Mengambil.*25 detik\. Lebih lama/);
});

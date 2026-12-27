// File yang dipindah di Awanku Drive ikut pindah di AniDrive, juga sesudah pembacaan daftar pernah gagal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const src = html();

const refresh = (cS, ch, aw = false) => {
  const o = { scan: 0 };
  return new Function('o', 'cS', 'ch', 'aw', `const isAwk=()=>aw;let libBusy=null,SA=[1],SCANV=2,cSV=2,tgOn=()=>true,cT=Date.now(),STALE=24*36e5;const drvChanged=async()=>ch,saveCache=()=>true,renderSyncNote=()=>{},scan=async()=>{o.scan++};
${extractConst(src, 'refreshLib')}
return refreshLib();`)(o, cS, ch, aw).then(r => ({ r, ...o }));
};
test('dibaca ulang seluruhnya sesudah 24 jam walau tiap hari dicek "tidak ada perubahan"', async () => {
  assert.equal((await refresh(Date.now() - 25 * 36e5, false)).scan, 1);
  assert.equal((await refresh(Date.now() - 2 * 36e5, false)).scan, 0);
  assert.equal((await refresh(0, false)).scan, 1, 'daftar dari versi lama dibaca ulang sekali');
});
test('Awanku: dibaca ulang seluruhnya paling lambat tiap 3 jam (jaring pengaman kalau penanda perubahan terlewat)', async () => {
  assert.equal((await refresh(Date.now() - 2 * 36e5, false, true)).scan, 0);
  assert.equal((await refresh(Date.now() - 4 * 36e5, false, true)).scan, 1);
  assert.equal((await refresh(Date.now() - 4 * 36e5, false, false)).scan, 0);
});
test('penanda maju hanya sesudah daftar baru tersimpan', () => {
  assert.doesNotMatch(extractConst(src, 'awkLoad'), /sv\('lk2_awpts'/);
  assert.match(src, /if\(saveCache\(\)&&aw&&awNew!=null\)\{awPts=awNew;sv\('lk2_awpts',awPts\)\}/);
  const f = new Function('localStorage', `const rootId=()=>'r',SCANV=2;let cT=1,cS=1,SA=[],BN=[],CA=[],cFD=[],cTok='';${extractConst(src, 'saveCache')};return saveCache()`);
  assert.equal(f({ setItem() {} }), true);
  assert.equal(f({ setItem() { throw new Error('quota'); } }), false);
});
test('bgBack: Awanku dicek lagi sesudah 1 menit', () => {
  const { bgBack } = new Function(extractConst(src, 'bgBack') + ';return{bgBack}')();
  assert.equal(bgBack(61e3, 0, true), true);
  assert.equal(bgBack(61e3, 0, false), false);
});

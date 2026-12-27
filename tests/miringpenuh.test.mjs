import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const H = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const J = fs.readFileSync(new URL('../android/app/src/main/java/com/anidrive/app/MainActivity.java', import.meta.url), 'utf8');

// 27 Des Iyos: HP dimiringkan saat pemutar video terbuka -> layar penuh otomatis; ditegakkan lagi -> kembali normal.
const blok = H.slice(H.indexOf('let tiltL=null'), H.indexOf('// browser menolak layar penuh tanpa ketukan'));

function sim({ aud = false, asmr = false, locked = false, on = true, phone = true } = {}) {
  const cls = new Set(on ? ['on'] : []);
  if (locked) cls.add('locked');
  const log = [];
  const P = { classList: { contains: c => cls.has(c) }, _d: c => cls.delete(c) };
  const env = {
    $: () => P, natOn: () => false, NATV: null, document: { hidden: false },
    matchMedia: () => ({ matches: phone }), screen: { width: 400, height: 860 },
    curE: { aud }, curS: {}, isAsmr: () => asmr, log,
    goFull: () => { log.push('full'); cls.add('land'); },
  };
  // awal exitFull yang asli (penanda tiltHold/tiltSeen), lalu land dilepas
  const ex = H.match(/function exitFull\(\)\{setTimeout\(applySubSt,50\);(if\(\$\('player'\)[^;]*;tiltSeen=false;)/)[1];
  const fn = new Function(...Object.keys(env),
    `${blok};function exitFull(){${ex}P._d('land')}function leaveFull(){log.push('normal');exitFull()}const P=$();return {tiltSet,tiltOpen,exitFull,st:()=>({tiltHold,tiltGo})}`);
  return { api: fn(...Object.values(env)), log, cls };
}

test('miring -> layar penuh, tegak lagi -> normal', () => {
  const { api, log, cls } = sim();
  api.tiltSet(false);
  api.tiltSet(true);
  assert.deepEqual(log, ['full']);
  assert.equal(api.st().tiltGo, true); // layar penuh dari miring tidak mengunci orientasi browser
  api.tiltSet(false);
  assert.deepEqual(log, ['full', 'normal']);
  assert.equal(cls.has('land'), false);
});

test('layar penuh dari tombol saat HP tegak tidak langsung ditutup', () => {
  const { api, log, cls } = sim();
  api.tiltSet(false);
  cls.add('land');
  api.tiltSet(false);
  api.tiltSet(null); // datar
  api.tiltSet(false);
  assert.deepEqual(log, []);
  api.tiltSet(true); api.tiltSet(false); // dimiringkan lalu ditegakkan: baru keluar
  assert.deepEqual(log, ['normal']);
});

test('keluar sendiri saat masih miring: tidak masuk lagi sampai HP tegak dulu', () => {
  const { api, log, cls } = sim();
  api.tiltSet(true);
  assert.deepEqual(log, ['full']);
  api.exitFull(); // ditutup lewat tombol saat HP masih miring
  assert.equal(api.st().tiltHold, true);
  api.tiltSet(null); api.tiltSet(true); // goyang/datar lalu miring lagi: tetap normal
  assert.deepEqual(log, ['full']);
  api.tiltSet(false); api.tiltSet(true); // tegak dulu, baru miring: layar penuh lagi
  assert.deepEqual(log, ['full', 'full']);
  assert.equal(cls.has('land'), true);
});

test('bukan untuk audio/ASMR, pemutar terkunci, pemutar tertutup, atau bukan HP', () => {
  for (const o of [{ aud: true }, { asmr: true }, { locked: true }, { on: false }, { phone: false }]) {
    const { api, log } = sim(o);
    api.tiltSet(false); api.tiltSet(true);
    assert.deepEqual(log, [], JSON.stringify(o));
  }
});

test('video dibuka saat HP sudah miring langsung layar penuh', () => {
  const { api, log, cls } = sim({ on: false });
  api.tiltSet(true);
  assert.deepEqual(log, []);
  cls.add('on');
  api.tiltOpen();
  assert.deepEqual(log, ['full']);
  assert.match(H, /\$\('player'\)\.classList\.add\('on'\);renderPrate\(\);msVidMeta\(\);tiltOpen\(\);/);
});

test('tidak ada muat ulang dan layar penuh browser dari miring tanpa kunci orientasi', () => {
  assert.doesNotMatch(blok, /reload/);
  assert.match(H, /\.then\(\(\)=>tg\?0:window\.screen\.orientation\?\.lock\?\.\('landscape'\)\)\.catch\(\(\)=>\{if\(tg\)tiltArm\(\)\}\)/);
  // NATV dideklarasikan jauh di bawah: bacaan awal harus ditunda supaya tidak kena TDZ
  assert.match(H, /so\?\.addEventListener\?\.\('change',rd\);setTimeout\(rd,0\)\}/);
});

test('aplikasi mengirim kemiringan dan menghormati kunci rotasi', () => {
  assert.match(J, /Settings\.System\.ACCELEROMETER_ROTATION/);
  assert.match(J, /String v = autoRotate\(\) \? tiltRaw : "f";/);
  assert.match(J, /Web\.call\("tilt"/);
  assert.match(H, /tilt\(m\)\{if\(tiltNat\(\)\)tiltSet\(m==='l'\?true:m==='p'\?false:null\)\},/);
  assert.match(H, /const tiltNat=\(\)=>natOn\(\)&&\(NATV\?\.code\|\|0\)>=25/);
  const g = fs.readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
  assert.match(g, /versionCode (\d+)/);
  assert.ok(+g.match(/versionCode (\d+)/)[1] >= 25);
});

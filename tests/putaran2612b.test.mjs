import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// cdArm dijalankan tiap episode mulai diputar. Episode yang ditinggal sebelum sempat main dulu meninggalkan satu
// pendengar 'playing' di <video> (diukur di Chromium: +1 pendengar tiap buka-tutup pemutar, tak pernah hilang).
function load() {
  const i = html.indexOf('let cdT=0,cdPl=null;');
  assert.ok(i > 0, 'deklarasi cdT/cdPl ada');
  const j = html.indexOf('\nasync function cdCheck(', i);
  const code = html.slice(i, j);
  const V = new EventTarget();
  const add = V.addEventListener.bind(V), rem = V.removeEventListener.bind(V);
  const live = new Set();
  V.addEventListener = (t, f, o) => { if (t === 'playing') live.add(f); add(t, f, o); };
  V.removeEventListener = (t, f, o) => { if (t === 'playing') live.delete(f); rem(t, f, o); };
  const checked = [];
  const env = { V, CD: {}, CDV: 3, curE: null, cdCheck: e => checked.push(e.id) };
  const f = new Function('env', `let {V,CD,CDV}=env;const cdCheck=e=>env.cdCheck(e);Object.defineProperty(globalThis,'curE',{get:()=>env.curE,configurable:true});${code};return {cdArm}`);
  const api = f(env);
  return { ...api, env, live, checked, V };
}

test('cdArm: ganti episode sebelum main tidak menumpuk pendengar di video', () => {
  const { cdArm, env, live } = load();
  for (let k = 0; k < 6; k++) { env.curE = { id: 'e' + k }; cdArm(env.curE); }
  assert.equal(live.size, 1, 'hanya penunggu episode terakhir yang tersisa');
});

test('cdArm: episode yang sudah dicek (tersimpan) membuang penunggu episode sebelumnya', () => {
  const { cdArm, env, live, checked } = load();
  env.curE = { id: 'a' }; cdArm(env.curE);
  env.CD.b = { v: env.CDV }; env.curE = { id: 'b' }; cdArm(env.curE);
  assert.equal(live.size, 0);
  assert.deepEqual(checked, ['b']);
});

test('cdArm: saat video main, cek codec episode yang sedang diputar tetap jalan', async () => {
  const { cdArm, env, live, checked, V } = load();
  const st = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => st(fn, ms === 1500 ? 5 : ms === 15000 ? 1e6 : ms);
  try {
    env.curE = { id: 'x' }; cdArm(env.curE);
    env.curE = { id: 'y' }; cdArm(env.curE);
    V.dispatchEvent(new Event('playing'));
    for (let k = 0; k < 100 && !checked.length; k++) await new Promise(r => st(r, 10));
    assert.deepEqual(checked, ['y']);
    assert.equal(live.size, 0);
  } finally { globalThis.setTimeout = st; }
});

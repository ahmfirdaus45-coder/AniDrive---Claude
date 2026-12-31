// Subtitel bawaan MKV (biasanya Inggris) diterjemahkan otomatis ke Indonesia. Dulu terjemahan otomatis hanya ada untuk
// file subtitel terpisah, jadi video MKV hanya menawarkan "Bawaan: en" dan pengaturan "Bahasa terjemahan otomatis" tidak berpengaruh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const src = html();
const names = ['mkIsId', 'isIdLab', 'mkPlain', 'mkTrText', 'casualTxt', 'CASUAL', 'CASW', 'CASRE', 'casualW'];
function env(over = {}) {
  const queued = [];
  const ctx = { MKT: { map: new Map(), q: new Set() }, subSt: { lang: 'santai' }, mkTrQ: (p) => queued.push(p), ...over };
  const code = names.map((n) => extractConst(src, n)).join('\n') + `\nreturn {${names.join(',')}};`;
  return { f: new Function(...Object.keys(ctx), code)(...Object.values(ctx)), ctx, queued };
}

test('trek Indonesia dikenali dan tidak diterjemahkan', () => {
  const { f } = env();
  assert.equal(f.mkIsId({ l: 'ind' }), true);
  assert.equal(f.mkIsId({ l: 'und', nm: 'Sub Indo' }), true);
  assert.equal(f.mkIsId({ l: 'eng', nm: 'SakuraCircle - Translated by Tennouji' }), false);
  assert.equal(f.isIdLab('ID'), true);
  assert.equal(f.isIdLab('EN'), false);
});

test('teks yang diterjemahkan: tanpa tag ASS, baris baru jadi penanda', () => {
  const { f } = env();
  assert.equal(f.mkPlain('{\\an8}{\\i1}Hmm, is that...{\\i0}'), 'Hmm, is that...');
  assert.equal(f.mkPlain('Oh, you mean this?\\NIt\'s the real deal!'), "Oh, you mean this? ⏎ It's the real deal!");
  assert.equal(f.mkPlain('{\\p1}m 0 0 l 10 10{\\p0}'), 'm 0 0 l 10 10');
});

test('baris yang sudah diterjemahkan tampil dalam bahasa Indonesia santai, tag awal tetap', () => {
  const { f, ctx, queued } = env();
  ctx.MKT.map.set('Do you not know? ⏎ I will go.', 'Apakah kamu tidak tahu? ⏎ Saya akan pergi.');
  assert.equal(f.mkTrText('{\\an8\\i1}Do you not know?\\NI will go.'), '{\\an8\\i1}Kamu nggak tahu?\\NAku akan pergi.');
  assert.deepEqual(queued, []);
  // belum diterjemahkan: teks asli tampil dulu, baris masuk antrean
  assert.equal(f.mkTrText('{\\i1}New line'), '{\\i1}New line');
  assert.deepEqual(queued, ['New line']);
});

test('gaya formal memakai hasil terjemahan apa adanya', () => {
  const { f, ctx } = env({ subSt: { lang: 'formal' } });
  ctx.MKT.map.set('Hi', 'Saya tidak tahu');
  assert.equal(f.mkTrText('Hi'), 'Saya tidak tahu');
});

test('panel menawarkan "→ Indonesia" untuk trek bawaan, dan pilihan otomatis memakai terjemahan', () => {
  assert.match(src, /data-msubtr="\$\{t\.n\}">Bawaan: \$\{esc\(mkLab\(t\)\)\} → Indonesia \(terjemahan otomatis\)/);
  assert.match(src, /function mkAuto\(\)\{[^}]*mkUse\(n,subTrPref\)\}/);
  assert.match(src, /MK\.trOn=tr&&!mkIsId\(t\)\?1:0/);
  assert.match(src, /subTrPref=ld\('lk2_trauto',1\)/);
  assert.match(src, /ln=assLine\(MK\.trOn&&!mkSong\(ev\)\?mkTrText\(ev\.tx\):ev\.tx,st,hd\.wr\)/);
});

test('antrean: baris dikirim berkelompok, hasil disimpan dan subtitel digambar ulang', async () => {
  const sent = [];
  let draws = 0;
  const MKT = { id: 'v1', v: 0, map: new Map(), q: new Set(), busy: 0, t: 0, st: 0, fail: 0 };
  const ctx = {
    MKT, MK: { trOn: 1, key: 'x' }, asubDraw: () => { draws++; }, toast: () => {}, mkTrSave: () => {},
    trLines: async (arr) => { sent.push([...arr]); return arr.map((p) => 'ID:' + p); },
    setTimeout: (f) => { f(); return 0; }, clearTimeout: () => {},
  };
  const code = extractConst(src, 'mkTrQ') + '\nasync ' + extractConst(src, 'mkTrRun') + '\nreturn {mkTrQ,mkTrRun};';
  const { mkTrQ, mkTrRun } = new Function(...Object.keys(ctx), code)(...Object.values(ctx));
  MKT.busy = 1; // tahan dulu supaya tiga baris masuk satu kelompok
  mkTrQ('a'); mkTrQ('b'); mkTrQ('a'); mkTrQ('');
  MKT.busy = 0;
  await mkTrRun();
  assert.deepEqual(sent, [['a', 'b']]);
  assert.equal(MKT.map.get('b'), 'ID:b');
  assert.ok(draws >= 1);
  mkTrQ('a'); // sudah diterjemahkan: tidak dikirim lagi
  await mkTrRun();
  assert.equal(sent.length, 1);
});

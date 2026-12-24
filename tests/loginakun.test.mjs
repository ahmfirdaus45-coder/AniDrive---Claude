// Login Telegram bisa dilanjutkan, kunci login tidak ikut cadangan, sampul AniList diutamakan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, read, extractConst } from './_util.mjs';
const h = html();

test('nomor HP: format Indonesia tanpa +62 diterima', () => {
  const telNo = new Function('return ' + /const telNo=(.*);$/m.exec(h)[1])();
  for (const v of ['0812 3456-7890', '6281234567890', '81234567890', '+62 812-3456-7890', '006281234567890']) assert.equal(telNo(v), '+6281234567890', v);
  assert.equal(telNo('+81 90 1234 5678'), '+819012345678');
});

test('langkah kode disimpan 10 menit dan dilanjutkan dengan sesi yang sama', () => {
  assert.match(h, /Date\.now\(\)-p\.t<10\*60000/);
  assert.match(h, /tgReady=\(async\(\)=>tgCall\('init',\{\.\.\.await tgCfg\(\),session:p\.session\}\)\)\(\)/);
  assert.match(h, /if\(tgReady\)await tgLim\(tgReady\);/);
  assert.match(read('tgsrc/worker.js'), /session: client\.session\.save\(\) \}/);
  assert.match(h, /localStorage\.removeItem\(TGP\);localStorage\.removeItem\('lk2_tgme'\);await tgDone\(\)/);
});

test('file cadangan tidak memuat kunci login, dan memulihkan cadangan lama tidak menimpanya', () => {
  const re = new Function('return ' + /BK_SKIP=(\/.*?\/);/.exec(h)[1])();
  for (const k of ['tgs', 'tgc', 'tgcfg', 'tglog', 'tok', 'altok', 'ytkey']) assert.ok(re.test('lk2_' + k), k);
  for (const k of ['prog', 'list', 'rate', 'notes', 'stats', 'alcov']) assert.ok(!re.test('lk2_' + k), k);
});

test('sampul: gambar folder dulu, AniList untuk yang tidak punya, bisa dibalik', () => {
  const mk = on => new Function('AL', 'ld2F', 'alCov', 'isAsmr', 'tmCat', 'alOf', 'thumbOr', 'artOf', `const alCv=${/const alCv=(.*);$/m.exec(h)[1]};const posterSrc=${/^const posterSrc=(.*);$/m.exec(h)[1]};const posterFb=${/const posterFb=(.*);$/m.exec(h)[1]};return{posterSrc,posterFb}`)(
    { pilih: { fix: 1 } }, {}, on, s => !!s.aud, () => false, s => s.al, (c, w) => `t:${c}:${w}`, () => '');
  const s = { cover: 'C', al: { p: 'https://al/x.jpg' }, eps: [] };
  assert.equal(mk(true).posterSrc(s), 'https://al/x.jpg'); assert.equal(mk(true).posterFb(s), 't:C:500');
  assert.equal(mk(false).posterSrc(s), 't:C:500'); assert.equal(mk(false).posterFb(s), 'https://al/x.jpg');
  assert.equal(mk(true).posterSrc({ cover: 'C', eps: [] }), 't:C:500');
  assert.match(h, /alCov=ld\('lk2_alcov2',false\)/); // bawaan: folder dulu
  assert.equal(mk(false).posterSrc({ ...s, cover: '' }), 'https://al/x.jpg'); // folder tanpa gambar: AniList
  assert.equal(mk(false).posterSrc({ ...s, id: 'pilih' }), 'https://al/x.jpg'); // dipilih sendiri lewat Ganti poster
  assert.equal(mk(true).posterSrc({ ...s, wide: true }), 't:C:500');
  assert.equal(mk(true).posterSrc({ ...s, aud: true }), 't:C:500');
});

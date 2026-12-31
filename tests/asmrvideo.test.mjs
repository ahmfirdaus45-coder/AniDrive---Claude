// Iyos 31 Des: video ASMR diputar di pemutar ASMR (gambarnya tetap jalan), dan sampul tidak berkedip saat pemutar dibuka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, inlineScripts, extractConst } from './_util.mjs';
const h = html(), src = inlineScripts(h).join('\n'), pick = n => extractConst(src, n);

test('asVid menandai semua versi; trek audio dan YouTube tidak berubah', () => {
  const asVid = new Function(pick('asVid') + '\nreturn asVid')();
  const v = [{ id: 'v', aud: 0 }], a = [{ id: 'a', aud: 1 }];
  const s = asVid({ eps: a, vers: [{ n: 'MP3', aud: 1, eps: a }, { n: 'Video', aud: 0, eps: v }] });
  assert.deepEqual(a, [{ id: 'a', aud: 1 }]);
  assert.deepEqual(v, [{ id: 'v', aud: 1, vid: 1 }]);
  assert.equal(s.vers[1].aud, 1);
  assert.equal(asVid({ eps: [{ id: 'y', aud: 0, yt: 1 }] }).eps[0].aud, 0);
});
test('subtitel berawalan nama video dipakai sebagai teks, Indonesia didahulukan', () => {
  const asSub = new Function(pick('asSub') + '\nreturn asSub')();
  const e = [{ vid: 1, subs: [{ id: 'en', label: 'ENG' }, { id: 'ind', label: 'IND' }] }, { vid: 1, lrc: 'x', subs: [{ id: 'z' }] }, { aud: 1, subs: [{ id: 'q' }] }];
  asSub(e);
  assert.deepEqual(e.map(x => x.lrc), ['ind', 'x', undefined]);
});
test('video ASMR masuk pemutar ASMR; pemutar video hanya lewat layar penuh atau kalau sudah terbuka di sana', () => {
  assert.match(src, /if\(e\.aud&&!\(e\.vid&&\(vp\|\|curE\?\.id===e\.id&&\$\('player'\)\.classList\.contains\('on'\)\)\)\)\{playA\(s,e,at\);return\}/);
  assert.match(pick('aFull'), /A\.pause\(\);aBk=e\.id;play\(e\.id,at,1\)/);
  assert.match(pick('mvOk'), /^const mvOk=\(\)=>!!\(AE&&\(AE\.vid\|\|/);
});
test('sampul ASMR tidak ikut animasi muncul milik kotak Pengaturan (kelas acf dipakai dua tempat)', () => {
  const css = h.slice(0, h.indexOf('<body'));
  for (const m of css.matchAll(/([^{}]*)\{[^{}]*animation:[^{}]*\}/g)) for (const sel of m[1].split(',')) {
    assert.ok(!/(^|\s)\.acf$/.test(sel.trim()), sel);
    assert.ok(!/\.mpart img$/.test(sel.trim()), sel);
  }
});
test('video berlabel audio tetap dikenali: akhiran video menang atas jenis file, .m4a diperiksa isinya', () => {
  const isAudF = new Function(src.match(/const VIDEXT=[\s\S]*?isMedF=[^;]*;/)[0] + 'return isAudF')();
  assert.equal(isAudF({ name: 'a.mp4', mimeType: 'audio/mp4' }), false);
  assert.equal(isAudF({ name: 'a.m4a', mimeType: 'video/mp4' }), true);
  assert.equal(isAudF({ name: 'tanpa akhiran', mimeType: 'audio/mp4' }), true);
  assert.match(src, /mp3\|wav\|flac\|ogg\|oga\|opus\|aac\)\\s\*\$\/i\.test\(x\.name\)\?\{vq:1\}/);
  assert.match(pick('mvOk'), /AE\.vid\|\|AE\.vq&&!isMus\(AS\)/);
});
test('teks Indonesia ASMR ditampilkan luwes, bukan baku; teks asli tidak disentuh', () => {
  const i = src.indexOf('const CASUAL='), f = new Function(src.slice(i, src.indexOf('function casualVtt')) + ';return t=>casualTxt(casualW(t))')();
  assert.equal(f('Apakah Anda sudah siap? saya akan mulai sekarang.'), 'Kamu udah siap? Aku bakal mulai sekarang.');
  assert.equal(f('Terima kasih telah datang ke sini.'), 'Makasih udah datang ke sini.');
  assert.equal(f('Aku sedang membuat sebuah kue.'), 'Aku lagi bikin kue.');
  assert.equal(f('Begitu hujan turun, dia pulang.'), 'Gitu hujan turun, dia pulang.'.replace('Gitu', f('Begitu')));
  assert.match(src, /if\(e\.lri&&!ori&&!isMus\(s\)&&subSt\.lang!=='formal'\)p\.l\.forEach\(z=>\{z\.x=casualTxt\(casualW\(z\.x\)\)\}\)/);
});
test('suara video ASMR lanjut di latar kalau yang menjeda mesin Chrome, bukan pengguna', () => {
  const f = new Function(pick('aBgOk') + '\nreturn aBgOk')(), b = { hid: true, vid: 1, end: false, usr: 0, x: 0, hidAt: 1e6, metaAt: 0 };
  assert.ok(f(b, 1e6 + 300), 'baru ditutup');
  assert.ok(f({ ...b, hidAt: 1, metaAt: 1e6 }, 1e6 + 500), 'trek berikutnya di latar');
  assert.ok(!f({ ...b, usr: 1e6 + 200 }, 1e6 + 300), 'dijeda pengguna');
  assert.ok(!f(b, 1e6 + 60000), 'telepon masuk / aplikasi lain');
  assert.ok(!f({ ...b, hid: false }, 1e6 + 300)); assert.ok(!f({ ...b, vid: 0 }, 1e6 + 300)); assert.ok(!f({ ...b, end: true }, 1e6 + 300)); assert.ok(!f({ ...b, x: 4 }, 1e6 + 300));
});
test('ExoPlayer lanjut di latar; menutup jendela kecil tetap menjeda', () => {
  const vBg = new Function(pick('vBg') + '\nreturn vBg')();
  assert.equal(vBg.pip(1000), false);
  vBg.vis(true, 5000); assert.equal(vBg.pip(5200), false, 'ditutup biasa');
  assert.equal(vBg.pip(9000), true, 'jendela kecil lalu ditutup');
  vBg.vis(false, 9000); assert.equal(vBg.pip(9300), true); assert.equal(vBg.pip(20000), false);
  assert.match(src, /hidden\(\)\{const was=vBg\.pip\(Date\.now\(\)\);vBg\.stop=1;if\([^;]*\(was\|\|!vAuOk\(\)\)\)V\.pause\(\)\}/);
});

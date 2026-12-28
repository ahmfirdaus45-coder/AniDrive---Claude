// Putaran cek 28 Des 07.21 WIB: Cari & Lanjutkan Menonton dengan koleksi Music (lagu lepas, satu lagu = satu judul).
// Dulu: (1) Rekomendasi Cari penuh lagu baru, judul video hilang; (2) film/lagu lepas muncul dua kali di hasil Cari
// (kartu judul + kartu episodenya); (3) lagu tidak bisa dicari lewat artisnya kalau nama file tanpa artis;
// (4) kaki kartu Lanjutkan Menonton untuk film/lagu lepas berbunyi "Ep 1", "Trek 0", atau nama file.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts, extractConst } from './_util.mjs';

const src = inlineScripts(html()).join('\n');
const pick = n => extractConst(src, n);

function ctxSearch() {
  const ctx = { GL: {}, gLab: g => g };
  vm.runInNewContext(['norm', 'lev', 'fscore', 'sScore'].map(pick).join('\n') + '\nthis.sScore=sScore;this.norm=norm;', ctx);
  return ctx;
}

test('lagu bisa dicari lewat nama artisnya', () => {
  const c = ctxSearch();
  const song = { title: 'Idol', art: 'Yoasobi', cat: 'Music' };
  assert.ok(c.sScore(c.norm('yoasobi'), song, null) > 0);
  assert.equal(c.sScore(c.norm('yoasobi'), { title: 'Idol', cat: 'Music' }, null), 0);
});

test('artis tidak mengalahkan judul yang cocok persis', () => {
  const c = ctxSearch();
  const q = c.norm('idol');
  assert.ok(c.sScore(q, { title: 'Idol', art: 'Yoasobi' }, null) > c.sScore(q, { title: 'Lain', art: 'Idol Band' }, null));
});

test('Rekomendasi Cari: audio paling banyak 4, judul video tetap muncul', () => {
  const S = [];
  for (let i = 0; i < 30; i++) S.push({ id: 'l' + i, aud: 1, cat: 'Music', added: '2026-12-27T0' + (i % 10) });
  for (let i = 0; i < 10; i++) S.push({ id: 'v' + i, cat: 'Anime', added: '2026-12-01' });
  const ctx = { S, rates: {}, AUD_CATS: ['asmr', 'music'] };
  vm.runInNewContext(pick('isAsmr') + '\n' + pick('srRec') + '\nthis.srRec=srRec;', ctx);
  const r = ctx.srRec();
  assert.equal(r.filter(s => s.aud).length, 4);
  assert.equal(r.filter(s => !s.aud).length, 10);
  assert.ok(r.length <= 24);
});

test('renderSearch tidak mengulang judul satu episode sebagai kartu episode', () => {
  const f = pick('renderSearch');
  assert.match(f, /one=new Set\(ss\.filter\(s=>s\.eps\.length===1\)\.map\(s=>s\.id\)\)/);
  assert.match(f, /!one\.has\(s\.id\)/);
  assert.match(f, /srRec\(\)\.map\(sRow\)/);
});

test('Lanjutkan Menonton: film & lagu lepas memakai judul di kaki kartu', () => {
  const f = pick('cCard');
  const ctx = { prog: {}, posterSrc: () => '', isAsmr: () => false, acImg: () => '', imgTag: () => '', phTag: () => '', PLAY: '', INFO: '',
    esc: x => String(x), short: e => 'Ep ' + e.n };
  vm.runInNewContext(f + '\nthis.cCard=cCard;', ctx);
  const film = { id: 'm', title: 'Film Satu', eps: [{ id: 'e', n: 1 }] };
  assert.match(ctx.cCard(film, film.eps[0]), /<small>Film Satu<\/small>/);
  const ser = { id: 's', title: 'Seri', eps: [{ id: 'a', n: 1 }, { id: 'b', n: 2 }] };
  assert.match(ctx.cCard(ser, ser.eps[1]), /<small>Ep 2<\/small>/);
});

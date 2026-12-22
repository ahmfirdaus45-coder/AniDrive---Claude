// Pesan error pemutar: muat di kotak video HP tegak, tidak tertimpa kontrol, dan panduan HandBrake hanya untuk masalah codec.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, extractConst } from './_util.mjs';

const css = () => [...html().matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

test('kotak pesan tidak lebih tinggi dari kotak video dan bisa digulir', () => {
  const r = /\n\.msg\{([^}]*)\}/.exec(css());
  assert.ok(r, 'aturan .msg hilang');
  assert.match(r[1], /max-height:calc\(100% - \d+px\)/);
  assert.match(r[1], /overflow-y:auto/);
  // left:50% + translate membuat lebar maksimal cuma separuh kotak (teks jadi sempit dan tinggi)
  assert.doesNotMatch(r[1], /translate\(-50%/);
});

test('kotak pesan di atas kontrol pemutar (.ov z-index 4)', () => {
  const r = /\n\.msg\{([^}]*)\}/.exec(css());
  const z = +(/z-index:(\d+)/.exec(r[1]) || [])[1];
  assert.ok(z > 4, 'tombol putar/seek menimpa tulisan pesan');
});

function run(args) {
  const src = html();
  const el = { innerHTML: '', classList: { add() {}, remove() {}, contains() { return false } }, querySelector() { return null } };
  const ctx = { CDHB: '<div class="cdhb">HANDBRAKE</div>', esc: s => s, $: id => el, isAwkId: id => /^awk_/.test(id) };
  vm.createContext(ctx);
  vm.runInContext(extractConst(src, 'cdMsg').replace(/^const cdMsg=/, 'var cdMsg=') , ctx);
  ctx.cdMsg(...args);
  return el.innerHTML;
}

test('file hilang/akses ditolak: tanpa panduan HandBrake', () => {
  const h = run(['File ini nggak ketemu di Drive.', 'Mungkin dihapus.', 'abc']);
  assert.doesNotMatch(h, /HANDBRAKE|Cara memperbaiki/);
  assert.match(h, /Buka di Drive/);
});

test('masalah codec: panduan dilipat dulu jadi tombol', () => {
  const h = run(['Codec file ini nggak didukung.', 'HEVC', 'abc', 1]);
  assert.match(h, /<button class="lnk">Cara memperbaiki<\/button>/);
  assert.doesNotMatch(h, /HANDBRAKE/);
});

test('hanya pesan codec yang memakai panduan', () => {
  const src = html();
  const calls = [...src.matchAll(/cdMsg\('([^']+)'/g)].map(m => m[1]);
  for (const t of calls) {
    const i = src.indexOf(`cdMsg('${t}'`), line = src.slice(i, src.indexOf('\n', i));
    const call = line.slice(0, line.indexOf('e.id') + 8);
    if (/[Cc]odec|nggak bisa diputar di browser/.test(t)) assert.match(call, /e\.id,1\)/, t);
    else assert.doesNotMatch(call, /e\.id,1\)/, t);
  }
});

test('teks 404 menyebut tombol yang benar-benar ada', () => {
  const src = html();
  assert.match(src, /"Sinkron ulang dari Drive"/);
  // label tombol mengikuti sumber konten: "Sinkron ulang dari Drive" atau "Sinkron ulang dari Awanku Drive"
  assert.ok(src.includes(">Sinkron ulang dari ${isAwk()?'Awanku Drive':'Drive'}<"));
  assert.match(src, /"Sinkron ulang dari Awanku Drive"/);
  assert.ok(!src.includes('Sinkronkan ulang di menu'));
});

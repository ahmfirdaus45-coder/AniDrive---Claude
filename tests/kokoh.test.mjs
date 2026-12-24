// Daya tahan & kelancaran: data tersimpan rusak, app gagal jalan, daftar panjang, kerja latar yang tidak mengganggu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts } from './_util.mjs';
const h = html();

test('data tersimpan yang bentuknya salah dianggap tidak ada', () => {
  const data = {};
  const ctx = vm.createContext({ localStorage: { getItem: k => data[k] ?? null } });
  vm.runInContext(`${/^const ldOk=.*$/m.exec(h)[0]}\n${/^const ld=.*?(?=,sv=)/ms.exec(h)[0]};globalThis.ld=ld`, ctx);
  const ld = (v, f) => { data.k = v; return JSON.parse(JSON.stringify(ctx.ld('k', f))); };
  assert.deepEqual(ld('{"a":1}', []), []);
  assert.deepEqual(ld('[1]', {}), {});
  assert.deepEqual(ld('"x"', []), []);
  assert.equal(ld('{"a":1}', ''), '');
  assert.deepEqual(ld('{rusak', { a: 1 }), { a: 1 });
  assert.deepEqual(ld('null', []), []);
  // yang benar tetap terbaca, termasuk angka/boolean dan nilai bawaan null
  assert.deepEqual(ld('[1,2]', []), [1, 2]);
  assert.equal(ld('1', false), 1);
  assert.deepEqual(ld('{"t":1}', null), { t: 1 });
});

const pulih = inlineScripts(h).find(s => s.includes('lk2_pulih'));
function jalan({ siap, n, ls }) {
  const ses = new Map(n ? [['lk2_pulih', String(n)]] : []), out = { reload: 0, panel: 0, btn: [] };
  const store = { ...ls };
  Object.defineProperty(store, 'removeItem', { value: k => { delete store[k]; }, enumerable: false });
  const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {} });
  vm.runInNewContext(pulih, {
    window: { __siap: siap }, navigator: {}, localStorage: store,
    sessionStorage: { getItem: k => ses.get(k) ?? null, setItem: (k, v) => ses.set(k, String(v)), removeItem: k => ses.delete(k) },
    location: { reload() { out.reload++; } },
    document: { getElementById: () => null, createElement: t => { const e = el(); if (t === 'button') out.btn.push(e); return e; }, body: { appendChild() { out.panel++; } } },
  });
  return { ...out, ls: Object.keys(store).sort(), ses };
}
const LS = { lk2_cache: 'x', lk2_awm: 'x', lk2_prog: 'x', lk2_list: 'x', lk2_tgs: 'x', lk2_theme: 'x', lain: 'x' };

test('app gagal jalan: sekali memperbaiki diri, lalu pesan dengan tombol; riwayat dan login tidak dihapus', () => {
  let r = jalan({ siap: 1, n: 1, ls: LS });
  assert.equal(r.reload + r.panel, 0); assert.equal(r.ses.size, 0); assert.equal(r.ls.length, 7);
  r = jalan({ ls: LS });
  assert.equal(r.reload, 1); assert.equal(r.panel, 0);
  assert.deepEqual(r.ls, ['lain', 'lk2_list', 'lk2_prog', 'lk2_tgs', 'lk2_theme']);
  r = jalan({ n: 1, ls: LS });
  assert.equal(r.reload, 0); assert.equal(r.panel, 1); assert.equal(r.btn.length, 2);
  assert.match(h, /window\.__siap=1;\n<\/script>/);
});

test('episode panjang digambar bertahap, thumbnail latar menunggu layar diam dan tidak menahan layar menyala', () => {
  assert.match(h, /return l\.slice\(0,n\)\.map\(row\)\.join\(''\)/);
  assert.match(h, /thSibuk=\(\)=>!thForce&&!document\.hidden&&Date\.now\(\)-useAt<TH_DIAM/);
  assert.match(h, /if\(on&&thForce&&!thLock/);
});

test('data yang menunggu ditulis tidak muncul lagi sesudah keluar akun', () => {
  assert.match(h, /forEach\(k=>\{svQ\.delete\(k\);localStorage\.removeItem\(k\)\}\);TG\.st=null/);
});

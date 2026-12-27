// Putaran cek 28 Des 03.21 WIB: episode yang diputar dari Pengaturan > Unduhan (4.0, #325).
// Dulu tombol kembali dari pemutar membuka halaman judul episode itu, bukan Unduhan lagi.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { html, inlineScripts, extractConst } from './_util.mjs';

const src = inlineScripts(html()).join('\n');
const pick = n => extractConst(src, n);

function ctxUndo() {
  const cls = new Set();
  const modal = { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } };
  const log = [];
  const ctx = {
    log, cls, curView: 'home', curS: { id: 's1' },
    $: id => (id === 'modal' ? modal : { classList: { contains: () => false } }),
    closeP: () => log.push('closeP'), openSeries: (id, k) => log.push('series:' + id + ':' + k),
    dlsPaint: () => log.push('dls'), clPlayVisible: () => log.push('clip'),
  };
  vm.runInNewContext(pick('undo') + '\nthis.undo=undo;', ctx);
  return ctx;
}

test('play() mencatat lembar yang sedang terbuka di riwayat navigasi', () => {
  const f = pick('play');
  assert.match(f, /navPush\(\{t:'player',sheet:\$\('modal'\)\.classList\.contains\('on'\),sk:sheetKind\}\)/);
});

test('kembali dari pemutar yang dibuka dari Unduhan = Pengaturan > Unduhan lagi', () => {
  const c = ctxUndo();
  c.undo({ t: 'player', sheet: true, sk: 'prefs' });
  assert.deepEqual([...c.log], ['closeP', 'dls']);
  assert.ok(c.cls.has('on'), 'lembar Pengaturan ditampilkan lagi');
});

test('kembali dari pemutar yang dibuka dari halaman judul tetap ke halaman judul', () => {
  const c = ctxUndo();
  c.undo({ t: 'player', sheet: true, sk: 'series' });
  assert.deepEqual([...c.log], ['closeP', 'series:s1:1']);
  const d = ctxUndo();
  d.undo({ t: 'player', sheet: true }); // catatan lama tanpa sk
  assert.deepEqual([...d.log], ['closeP', 'series:s1:1']);
  const e = ctxUndo();
  e.undo({ t: 'player', sheet: false, sk: 'prefs' });
  assert.deepEqual([...e.log], ['closeP']);
  assert.ok(!e.cls.has('on'));
});

test('muat ulang saat memutar dari Unduhan tidak membuka halaman judul', () => {
  const f = pick('saveNav');
  assert.match(f, /NS\.some\(e=>e\.t==='player'&&e\.sheet&&e\.sk!=='prefs'\)\?curS\?\.id:null/);
});

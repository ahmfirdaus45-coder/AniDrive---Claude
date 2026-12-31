// Unduhan yang file aslinya sudah dihapus dari Drive: dulu membuat Pengaturan dan Unduhan tidak bisa dibuka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';
const h = html();
const ver = ['epVer', 'asAll'].map(n => extractConst(h, n)).join('\n');
const src = h.slice(h.indexOf('function dlsHtml(){'), h.indexOf('// Antrean dan yang tersimpan'));
const run = (offl, S) => new Function('ld', 'offl', 'S', 'dcur', 'DQ', 'esc', 'fmtB', 'ring', 'epLb', 'DLOK', 'PI', 'posterSrc', 'isAsmr', 'isMus', 'acImg', 'imgTag',
  'const SA=S,epById=id=>{for(const s of S){const e=s.eps.find(x=>x.id===id);if(e)return[s,e]}return[]},epByIdA=epById;' + ver + src + 'return dlsHtml()')(() => ({}), offl, S, null, [], String, n => n + ' B', () => '', () => '', '', {}, () => '', () => false, () => false, () => '', () => '');
test('tetap terbuka dan bisa dihapus', () => {
  const o = run({ ada: 5, hilang: 7, hilang2: 3 }, [{ id: 's1', title: 'Judul', eps: [{ id: 'ada' }] }]);
  assert.match(o, /Judul[\s\S]*<small>5 B/);
  assert.match(o, /Sudah tidak ada di Drive[\s\S]*2 episode · 10 B[\s\S]*data-dlrm="_hilang"/);
});
test('hasil epById tidak pernah dianggap kosong lewat !r', () => assert.doesNotMatch(h, /r=epById\([^)]*\);if\(!r\)/));
test('halaman Unduhan: satu episode langsung diputar, banyak episode dibuka jadi daftar, hapus lewat ikon', () => {
  const o = run({ a: 5, b: 1, c: 2 }, [{ id: 's1', title: 'Satu', eps: [{ id: 'a' }] }, { id: 's2', title: 'Banyak', eps: [{ id: 'b' }, { id: 'c' }] }]);
  assert.match(o, /data-dlp="a" aria-label="Putar Satu"/);
  assert.match(o, /data-dlo="s2" aria-expanded="false"/);
  assert.match(o, /aria-label="Hapus unduhan Banyak"/);
});

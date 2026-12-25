// Unduhan yang file aslinya sudah dihapus dari Drive: dulu membuat Pengaturan dan Unduhan tidak bisa dibuka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
const src = h.slice(h.indexOf('function dlsHtml(){'), h.indexOf('function dlsPaint(){'));
const run = (offl, S) => new Function('ld', 'offl', 'S', 'dcur', 'DQ', 'esc', 'fmtB', 'ring', 'epLb', 'DLOK',
  'const SA=S,epById=id=>{for(const s of S){const e=s.eps.find(x=>x.id===id);if(e)return[s,e]}return[]},epByIdA=epById;' + src + 'return dlsHtml()')(() => ({}), offl, S, null, [], String, n => n + ' B', () => '', () => '', '');
test('tetap terbuka dan bisa dihapus', () => {
  const o = run({ ada: 5, hilang: 7, hilang2: 3 }, [{ id: 's1', title: 'Judul', eps: [{ id: 'ada' }] }]);
  assert.match(o, /Judul[\s\S]*1 episode · 5 B/);
  assert.match(o, /Sudah tidak ada di Drive[\s\S]*2 episode · 10 B[\s\S]*data-dlrm="_hilang"/);
});
test('hasil epById tidak pernah dianggap kosong lewat !r', () => assert.doesNotMatch(h, /r=epById\([^)]*\);if\(!r\)/));

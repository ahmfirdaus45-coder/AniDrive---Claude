// Putaran cek 26 Des 11.21 WIB: Pengaturan > Tentang & bantuan > "Spesifikasi pemutaran" terbuka sebagai kotak kosong.
// Barisnya (pgKv) memakai kelas .pkv, padahal gelembung pratinjau adegan di bilah posisi (#pkv, 3.2) juga .pkv dengan
// position:absolute dan display:none (tampil hanya .pkv.on). Baris kunci-nilai kini .pgkv, gelembung pratinjau tetap .pkv.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const H = html();
const css = [...H.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');

// aturan tingkat atas (di luar @media) yang pemilihnya persis satu kelas: nama -> daftar isi aturan
function baseRules() {
  const out = new Map();
  let depth = 0, start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') {
      const sel = css.slice(start, i).trim();
      if (sel.startsWith('@')) { depth++; start = i + 1; continue; }
      const j = css.indexOf('}', i), body = css.slice(i + 1, j);
      if (depth === 0) for (const p of sel.split(',').map(x => x.trim())) if (/^\.[\w-]+$/.test(p)) out.set(p, [...(out.get(p) || []), body]);
      i = j; start = j + 1; continue;
    }
    if (c === '}') { depth--; start = i + 1; }
  }
  return out;
}

test('baris Spesifikasi pemutaran tidak memakai kelas gelembung pratinjau adegan', () => {
  const pgKv = new Function(extractConst(H, 'esc') + extractConst(H, 'pgKv') + 'return pgKv')();
  const out = pgKv([['Video AV1', 'Didukung']]);
  const cls = /class="([\w-]+)"/.exec(out)[1];
  assert.notEqual(cls, 'pkv');
  assert.match(H, /<div class="pkv" id="pkv" aria-hidden="true">/, 'gelembung pratinjau adegan tetap .pkv');
  const R = baseRules().get('.' + cls) || [];
  assert.equal(R.length, 1, 'kelas baris hanya punya satu aturan dasar');
  assert.match(R[0], /display:flex/);
  assert.doesNotMatch(R[0], /display:none|position:absolute/);
});

test('tak ada kelas tingkat atas yang sekaligus disembunyikan dan ditampilkan oleh dua aturan dasar terpisah', () => {
  // pola bentrok seperti .pkv: satu komponen "display:none" + komponen lain "display:flex/grid/block" bernama sama
  const bad = [];
  for (const [k, v] of baseRules()) {
    const none = v.some(b => /(^|;)display:none(?!!important)/.test(b) && /position:(absolute|fixed)/.test(b));
    const shown = v.some(b => /(^|;)display:(flex|grid|block)/.test(b) && !/position:(absolute|fixed)/.test(b));
    if (none && shown) bad.push(k);
  }
  assert.deepEqual(bad, []);
});

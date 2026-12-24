import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('tombol suara dan Daftarku di Klip tidak tertutup kotak judul', () => {
  const z = +css.match(/\.cl \.cside\{z-index:(\d+)\}/)[1];
  const info = +css.match(/\.cinfo\{position:absolute;[^}]*z-index:(\d+)/)[1];
  assert.ok(z > info);
  assert.match(css, /\.cl \.cinfo\{pointer-events:none\}/);
  assert.match(css, /\.cl \.cinfo :is\(button,a\)\{pointer-events:auto\}/);
});

test('HP dimiringkan: tombol Klip berada di samping video, bukan di bawah layar', () => {
  const m = css.match(/@media \(max-height:520px\) and \(orientation:landscape\)\{\.cl\.ctr[\s\S]*?\}\}/)[0];
  assert.match(m, /\.cside\{right:16px;top:calc\(var\(--lt\)/);
});

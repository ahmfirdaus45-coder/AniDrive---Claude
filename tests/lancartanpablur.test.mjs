// Bilah yang menempel saat menggulir (header, tab bawah, kotak Cari) dan tombol di atas video yang diputar
// (Lewati Intro, Episode berikutnya, tombol Klip) tanpa backdrop-filter: blur di situ dihitung ulang tiap frame di HP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const css = html().replace(/\/\*[\s\S]*?\*\//g, '');
const rule = sel => { const m = new RegExp('(?:^|[}\\n])' + sel.replace(/[.()]/g, '\\$&') + '\\{', 'm').exec(css); assert.ok(m, sel); return css.slice(m.index, css.indexOf('}', m.index + 1)); };

test('tanpa blur di bilah menempel & di atas video', () => {
  for (const sel of ['body.scrolled header', '.sbar', '.tabs', '.nxc', '.skipi', '.cbtn']) assert.doesNotMatch(rule(sel), /backdrop-filter/, sel);
});

test('latar pengganti cukup pekat', () => {
  assert.match(rule('body.scrolled header'), /background:linear-gradient/);
  assert.match(rule('.tabs'), /background:#0b1d21f2/);
  assert.match(rule('.skipi'), /background:#0f0c14d1/);
});

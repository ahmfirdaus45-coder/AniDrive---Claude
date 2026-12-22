// Iyos minta sampul ASMR dipaksa penuh ke bingkai (diperbesar), bukan utuh dengan pita buram di sisinya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const src = html();
test('sampul ASMR memakai object-fit:cover', () => {
  assert.match(src, /img\.acf\{[^}]*object-fit:cover/);
  assert.doesNotMatch(src, /img\.acf\{[^}]*object-fit:contain/);
});
test('acImg tidak lagi menambah gambar latar buram', () => {
  const m = src.match(/const acImg=([^;]*);/);
  assert.ok(m);
  assert.doesNotMatch(m[1], /lsb/);
  assert.match(m[1], /'acf'/);
});

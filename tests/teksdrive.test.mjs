// Subtitel dan info .txt dari Drive dibaca sesuai encoding berkasnya, bukan selalu UTF-8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { txtDec } = load(['txtDec']);
const SRT = '1\n00:00:01,000 --> 00:00:02,000\nCafé “aku” – ñ\n';
const le = (s, bom) => { const b = Buffer.from(s, 'utf16le'); return bom ? Buffer.concat([Buffer.from([0xFF, 0xFE]), b]) : b; };
const be = (s, bom) => { const b = le(s).swap16(); return bom ? Buffer.concat([Buffer.from([0xFE, 0xFF]), b]) : b; };
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);

test('UTF-8 biasa dan UTF-8 dengan BOM', () => {
  assert.equal(txtDec(ab(Buffer.from(SRT))), SRT);
  assert.equal(txtDec(ab(Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(SRT)]))), SRT);
});

test('UTF-16 dengan BOM (LE dan BE)', () => {
  assert.equal(txtDec(ab(le(SRT, 1))), SRT);
  assert.equal(txtDec(ab(be(SRT, 1))), SRT);
});

test('UTF-16 tanpa BOM dikenali dari pola byte nol', () => {
  assert.equal(txtDec(ab(le(SRT))), SRT);
  assert.equal(txtDec(ab(be(SRT))), SRT);
});

test('ANSI Windows-1252 (SRT lama) tidak jadi tanda tanya', () => {
  const w = Buffer.from([0x43, 0x61, 0x66, 0xE9, 0x20, 0x93, 0x61, 0x6B, 0x75, 0x94, 0x20, 0x96]);
  assert.equal(txtDec(ab(w)), 'Café “aku” –');
});

test('berkas kosong tidak error', () => {
  assert.equal(txtDec(new ArrayBuffer(0)), '');
});

test('subtitel dan info .txt memakai txtDec', () => {
  const h = html();
  assert.match(h, /async function loadSub[^\n]*txtDec\(await offSub\(x\.id\)\|\|await\(await api\([^\n]*?\)\)\.arrayBuffer\(\)\)/);
  assert.match(h, /async function loadInfo[^\n]*txtDec\(await r\.arrayBuffer\(\)\)/);
});

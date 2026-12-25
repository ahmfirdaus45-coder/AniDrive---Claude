// Warna bergerak hanya menyala kalau HP tidak meminta "kurangi gerakan", dan efek tekan tidak mengganggu pemutar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html();
test('animasi warna ada di dalam prefers-reduced-motion:no-preference', () => {
  const i = h.indexOf('@media(prefers-reduced-motion:no-preference){\n/* hue-rotate');
  assert.ok(i > 0); assert.ok(h.indexOf('.logo b{position:relative;background:linear-gradient(90deg,#ff5a4e') > i && h.indexOf('@keyframes lgX') > i);
});
test('efek tekan melewati bilah geser dan area ketuk Klip', () => assert.match(h, /NOP='\.ctap,\.seek,input/));

// Bilah posisi (video & ASMR) yang digeser lalu dilepas di nilai awalnya tidak mengirim 'change'.
// Dulu tanda geser tertinggal dan bilah berhenti mengikuti video sampai digeser lagi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { seekLoose } = load(['seekLoose']);

test('dilepas tanpa change: tanda geser dibereskan, posisi sama tidak memicu lompat', () => {
  const sk = { _drag: 1, value: '120' };
  const seeks = [];
  assert.equal(seekLoose(sk, 120.2, v => seeks.push(v)), true);
  assert.equal(sk._drag, 0);
  assert.deepEqual(seeks, []);
});

test('gerakan dibatalkan di posisi lain: posisi yang dipilih tetap dipakai', () => {
  const sk = { _drag: 1, value: '300' };
  const seeks = [];
  seekLoose(sk, 120, v => seeks.push(v));
  assert.deepEqual(seeks, [300]);
});

test('change sudah jalan duluan: tidak ada yang dilakukan lagi', () => {
  const sk = { _drag: 0, value: '300' };
  const seeks = [];
  assert.equal(seekLoose(sk, 120, v => seeks.push(v)), false);
  assert.deepEqual(seeks, []);
});

test('dipasang untuk bilah video dan bilah ASMR saat jari/kursor dilepas', () => {
  const h = html();
  assert.match(h, /\['pointerup','pointercancel'\]\.forEach\(t=>document\.addEventListener\(t,\(\)=>setTimeout\(\(\)=>\{if\(seekLoose\(\$\('pseek'\)/);
  assert.match(h, /seekLoose\(\$\('mpseek'\)/);
});

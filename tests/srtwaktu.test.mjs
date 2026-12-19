// SRT diubah ke WebVTT dengan baris waktu yang selalu lengkap (hh:mm:ss.mmm).
// Dulu "0:00:01,000" atau milidetik 2 digit tidak diubah, pemutar menolak baris itu dan subtitelnya tidak muncul.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './_util.mjs';

const { srt2vtt } = load(['srt2vtt']);
const cues = v => v.trimEnd().split(/\n\n+/).slice(1).filter(Boolean);

test('SRT biasa tetap benar, nomor subtitel dibuang', () => {
  const v = srt2vtt('\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nHalo\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n<i>Dunia</i>\r\n');
  assert.equal(v, 'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHalo\n\n00:00:03.000 --> 00:00:04.000\n<i>Dunia</i>\n');
});

test('jam 1 digit, milidetik 2 digit, titik, tanpa milidetik: semua jadi hh:mm:ss.mmm', () => {
  const v = srt2vtt('1\n0:00:01,5 --> 0:00:02,50\nA\n\n2\n1:02:03.123 --> 1:02:04\nB\n');
  assert.deepEqual(cues(v).map(c => c.split('\n')[0]), ['00:00:01.500 --> 00:00:02.500', '01:02:03.123 --> 01:02:04.000']);
  for (const c of cues(v)) assert.match(c.split('\n')[0], /^\d\d:\d\d:\d\d\.\d{3} --> \d\d:\d\d:\d\d\.\d{3}$/);
});

test('tag ASS dibuang, {\\an8} menaruh subtitel di atas', () => {
  const v = srt2vtt('1\n00:00:01,000 --> 00:00:02,000\n{\\an8}Judul lagu\n\n2\n00:00:03,000 --> 00:00:04,000\n{\\i1}miring{\\i0}\n');
  const c = cues(v);
  assert.equal(c[0], '00:00:01.000 --> 00:00:02.000 line:8%\nJudul lagu');
  assert.equal(c[1], '00:00:03.000 --> 00:00:04.000\nmiring');
});

test('baris kosong di tengah teks tidak memotong subtitel', () => {
  const v = srt2vtt('1\n00:00:01,000 --> 00:00:02,000\nbaris satu\n\nbaris dua\n\n2\n00:00:03,000 --> 00:00:04,000\nlain\n');
  assert.deepEqual(cues(v), ['00:00:01.000 --> 00:00:02.000\nbaris satu\nbaris dua', '00:00:03.000 --> 00:00:04.000\nlain']);
});

test('teks dengan "<" atau "-->" tidak merusak berkas, subtitel kosong dilewati', () => {
  const v = srt2vtt('1\n00:00:01,000 --> 00:00:02,000\n3 < 5 --> benar\n\n2\n00:00:03,000 --> 00:00:04,000\n\n3\nrusak --> rusak\nX\n');
  assert.deepEqual(cues(v), ['00:00:01.000 --> 00:00:02.000\n3 &lt; 5 -> benar']);
});

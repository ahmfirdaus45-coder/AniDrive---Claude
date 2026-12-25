// Subtitel .ass terpisah yang sudah terpilih tapi tidak tampil (25 Des, Iyos: "di streaming tidak dimuat subtitle
// yg baru ini", contoh Charlotte, Mato Seihei).
// - Format dibaca dari isi berkas: .ass berisi SRT (atau .srt berisi ASS) dulu menghasilkan nol baris.
// - Berkas ASS tanpa bagian [Events] atau tanpa baris Format tetap terbaca.
// - Di pemutar ExoPlayer 3.0, file .ass terpisah digambar halaman (#asub, lapisan paling atas), bukan libass yang ada
//   di bawah WebView.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, load } from './_util.mjs';

const L = load(['subFmt', 'ass2vtt', 'assT', 'ASS_DEF', 'assCol', 'assStyle', 'ssaAn', 'assHead', 'assFile']);

const ASS = '\uFEFF[Script Info]\r\nScriptType: v4.00+\r\nPlayResX: 1920\r\nPlayResY: 1080\r\n\r\n[V4+ Styles]\r\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Italic, Alignment, MarginL, MarginR, MarginV\r\nStyle: Default,Arial,60,&H00FFFFFF,&H00000000,&H80000000,0,0,2,10,10,40\r\n\r\n[Events]\r\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\r\nDialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,Halo, apa kabar?\r\nDialogue: 0,0:00:04.00,0:00:06.00,Default,,0,0,0,,{\\i1}Baik{\\i0}\\Nterima kasih\r\n';
const SRT = '\uFEFF1\r\n00:00:01,000 --> 00:00:03,500\r\nHalo, apa kabar?\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\nBaik\r\n';

test('format subtitel dibaca dari isinya', () => {
  assert.equal(L.subFmt(ASS, 'srt'), 'ass');
  assert.equal(L.subFmt(SRT, 'ass'), 'srt');
  assert.equal(L.subFmt('WEBVTT\n\n00:01.000 --> 00:02.000\nx', 'srt'), 'vtt');
  assert.equal(L.subFmt('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Halo', 'srt'), 'ass');
  assert.equal(L.subFmt('teks aneh', 'ass'), 'ass');
});

test('ASS lengkap tetap terbaca seperti biasa', () => {
  const f = L.assFile(ASS);
  assert.equal(f.ev.length, 2);
  assert.equal(f.ev[0].s, 1000); assert.equal(f.ev[0].tx, 'Halo, apa kabar?');
  assert.equal(f.hd.x, 1920);
  const v = L.ass2vtt(ASS);
  assert.match(v, /00:00:01\.000 --> 00:00:03\.500\nHalo, apa kabar\?/);
  assert.match(v, /<i>Baik<\/i>\nterima kasih/);
});

test('ASS tanpa [Events] atau tanpa baris Format tetap terbaca', () => {
  const noEv = '[Script Info]\nScriptType: v4.00+\n\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Satu\nDialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,Dua\n';
  assert.equal(L.assFile(noEv).ev.length, 2);
  assert.match(L.ass2vtt(noEv), /Satu[\s\S]*Dua/);
  const noFmt = '[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Tanpa format\n';
  assert.equal(L.assFile(noFmt).ev.length, 1);
  assert.match(L.ass2vtt(noFmt), /Tanpa format/);
});

test('loadSub memakai format dari isi, file .ass terpisah tidak ke libass', () => {
  const src = html();
  assert.match(src, /const fm=subFmt\(t,x\.fmt\);if\(fm==='ass'&&!trans&&/);
  assert.match(src, /if\(fm==='srt'\)t=srt2vtt\(t\);else if\(fm==='ass'\)t=ass2vtt\(t\);/);
  assert.match(src, /function nvAssWant\(\)\{if\(!nvA\|\|!MK\?\.tr\|\|MK\.trOn\|\|MK\.tr===-1\)return null;/);
  assert.match(src, /\next:\[\]\}\);nvFilter\(\)/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { rapikanDiff, urutModel, saring, komentar, tanya, TANDA } from '../.github/scripts/gemini-periksa.mjs';
const D = `diff --git a/index.html b/index.html\n--- a/index.html\n+++ b/index.html\n@@ -1 +1 @@\n-lama\n+const x=hitung(a,b);\ndiff --git a/rilis/A.apk b/rilis/A.apk\nBinary files differ\n`;
test('file biner dilewati, diff besar dipotong', () => {
  assert.doesNotMatch(rapikanDiff(D).teks, /apk/);
  assert.equal(rapikanDiff(D, 50).potong, true);
});
test('model: Flash terbaru dulu, atau Flash-Lite dulu', () => {
  const n = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.8-flash-image', 'gemini-3.1-pro', 'gemini-4-hydrogen'];
  assert.deepEqual(urutModel(n), ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  assert.equal(urutModel(n, true)[0], 'gemini-3.5-flash-lite');
});
test('temuan karangan dibuang, sebutan @ dan HTML dijinakkan', () => {
  const T = saring([{ masalah: 'salah @orang <img>', kutipan: 'const x=hitung(a,b);', file: 'index.html', tingkat: 'penting' }, { masalah: 'karangan', kutipan: 'tidakAdaDiSini()' }], D);
  assert.equal(T.length, 1);
  const k = komentar(T, { model: 'm', buang: 1 });
  assert.ok(k.startsWith(TANDA)); assert.doesNotMatch(k, /@orang|<img>/);
});
test('jatah habis: pindah model, dan galat jelas kalau semua habis', async () => {
  const mk = habis => async u => u.includes('/models?') ? Response.json({ models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) })
    : habis || u.includes('3.8') ? Response.json({ error: { message: 'quota' } }, { status: 429 }) : Response.json({ candidates: [{ content: { parts: [{ text: '{"temuan":[]}' }] } }] });
  assert.equal((await tanya({ kunci: 'k', isi: 'x', ambil: mk(false) })).model, 'gemini-3.5-flash-lite');
  await assert.rejects(tanya({ kunci: 'k', isi: 'x', ambil: mk(true) }), /quota/);
});

test('pustaka pdf.js di pdf/ tidak ikut diperiksa, kode sendiri tetap', () => {
  const d = n => `diff --git a/${n} b/${n}\n--- /dev/null\n+++ b/${n}\n@@ -0,0 +1 @@\n+x\n`;
  const r = rapikanDiff(d('pdf/pdf.min.mjs') + d('index.html'));
  assert.ok(!r.teks.includes('pdf.min.mjs') && r.teks.includes('index.html'));
});

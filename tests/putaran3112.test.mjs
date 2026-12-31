// Putaran cek 28 Des 15.21 WIB (dilanjutkan 31 Des): kartu Music di rak & grid.
// Aturan umum `.rail>.card:not(.sq):not(.tp),.grid>.card:not(.sq){aspect-ratio:2/3}` ikut mengenai kartu lagu (.card.mu)
// yang sampulnya kotak. Tombol kartunya jadi setinggi poster 2:3 (175 px di HP 390 px), sampul kotak 117 px melayang di
// tengahnya, judul (yang ditempel di bawah kartu) menimpa tepi bawah sampul, dan baris di halaman Music berjarak lebar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';

const h = html();
const css = (h.match(/<style>[\s\S]*?<\/style>/g) || []).join('\n');

test('kartu Music di rak & grid kotak, bukan 2:3', () => {
  const gen = css.indexOf('.rail>.card:not(.sq):not(.tp),.grid>.card:not(.sq){content-visibility:auto;aspect-ratio:2/3}');
  const mu = css.indexOf('.rail>.card.mu:not(.sq):not(.tp),.grid>.card.mu:not(.sq){aspect-ratio:1}');
  const w = css.indexOf('.rail>.card.w:not(.sq):not(.tp),.grid>.card.w:not(.sq){aspect-ratio:16/9}');
  assert.ok(gen >= 0 && mu >= 0 && w >= 0);
  assert.ok(mu > gen && mu > w, 'aturan kotak harus sesudah aturan 2:3 dan 16:9');
});

test('sampul kartu Music tetap kotak', () => {
  assert.match(css, /\.card\.mu \.im,\.card\.sq\.mu \.im\{aspect-ratio:1!important\}/);
});

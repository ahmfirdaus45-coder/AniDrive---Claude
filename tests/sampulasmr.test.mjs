import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const line = re => { const m = h.match(re); assert.ok(m, String(re)); return m[0]; };
const barBox = new Function(line(/function barBox\(px,w,h\)\{[\s\S]*?return\{x:p\(l\)\/w,y:p\(t\)\/h,w:\(w-p\(l\)-p\(r\)\)\/w,h:\(h-p\(t\)-p\(b\)\)\/h\}\}/) + '\nreturn barBox;')();
const img = (w, h, inside) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = inside(x, y) ? 200 : 0; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; } return a; };

test('sampul ASMR dengan pita hitam di dalam gambar dipotong ke isinya (lalu cover penuh bingkai)', () => {
  // pita atas & bawah 20 px dari 100
  const b = barBox(img(100, 100, (x, y) => y >= 20 && y < 80), 100, 100);
  assert.ok(b && b.y > 0.2 && b.y < 0.23 && b.h > 0.55 && b.h < 0.6, JSON.stringify(b));
  // pita kiri & kanan (gambar 16:9 berisi sampul persegi)
  const c = barBox(img(160, 90, (x) => x >= 35 && x < 125), 160, 90);
  assert.ok(c && c.x > 0.2 && c.w < 0.58, JSON.stringify(c));
  // tanpa pita: tidak dipotong
  assert.equal(barBox(img(80, 80, () => true), 80, 80), null);
  // hampir seluruhnya gelap: tidak dipotong (bukan pita)
  assert.equal(barBox(img(80, 80, (x, y) => y > 38 && y < 42), 80, 80), null);
});

test('berlaku untuk semua tempat sampul ASMR & dipasang di imgOk', () => {
  assert.match(h, /const BAR_SEL='img\.acf,\.art\.aud>img:not\(\.blur\),\.mart img,\.mpart img,\.ac img/);
  assert.match(h, /if\(im\.matches\(BAR_SEL\)\)barFix\(im\)\}window\.imgOk=imgOk;/);
  // bingkai tetap object-fit:cover
  assert.match(h, /img\.acf\{position:absolute;inset:0;width:100%;height:100%;object-fit:cover/);
});

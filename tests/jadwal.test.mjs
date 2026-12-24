// Jadwal tayang: dikelompokkan per hari WIB (Hari ini / Besok / nama hari), jam dalam WIB, judul di koleksi ditandai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, html } from './_util.mjs';

const { jdGroup, jdTime } = load(['jdGroup', 'jdTime']);

test('dikelompokkan per hari WIB & judul koleksi ditandai', () => {
  const now = Date.UTC(2026, 11, 23, 10); // 17.00 WIB
  const items = [
    { t: Date.UTC(2026, 11, 23, 16, 30), e: 12, mal: 1, tt: 'Malam ini' }, // 23.30 WIB, masih hari ini
    { t: Date.UTC(2026, 11, 23, 17, 30), e: 5, mal: 2, tt: 'Lewat tengah malam' }, // 00.30 WIB besok
    { t: Date.UTC(2026, 11, 23, 11), e: 3, mal: 3, tt: 'Sore' },
    { t: Date.UTC(2026, 11, 22, 1), e: 1, mal: 4, tt: 'Kemarin' }, // > 3 jam lalu: dibuang
  ];
  const mine = new Map([[2, { id: 'awk_x', title: 'Punyaku' }]]);
  const g = jdGroup(items, mine, now);
  assert.deepEqual(g.map(x => x.lab), ['Hari ini', 'Besok']);
  assert.deepEqual(g[0].l.map(x => x.tt), ['Sore', 'Malam ini'], 'urut jam');
  assert.equal(g[1].l[0].s.id, 'awk_x');
  assert.equal(g[0].l[0].s, null);
  assert.equal(jdTime(Date.UTC(2026, 11, 23, 16, 30)), '23:30');
});

test('tombol Jadwal tayang di Akun, AniList tanpa judul dewasa', () => {
  const h = html();
  assert.match(h, /tile\('tojadwal',/);
  assert.match(h, /\$\('tojadwal'\)\.onclick=openJadwal/);
  assert.match(h, /if\(m\.isAdult\)continue;/);
});

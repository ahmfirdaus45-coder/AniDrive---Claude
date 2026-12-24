// API key YouTube ikut akun: diisi sekali, dipakai di semua perangkat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html } from './_util.mjs';
const h = html(), src = /function ytkTake\(d\)\{.*\}/.exec(h)[0];
const mk = (k, at) => new Function('sv', 'setTimeout', 'ytBg', `let ytKey=${JSON.stringify(k)},ytkAt=${at},ytErr='',shDay={},curView='home',CL=[1];${src};return{take:ytkTake,get:()=>[ytKey,ytkAt]}`)(() => {}, () => {}, () => {});
test('HP baru menerima key dari akun', () => { const x = mk('', 0); assert.equal(x.take({ ytk: 'AIzaA', ytkAt: 5 }), false); assert.deepEqual(x.get(), ['AIzaA', 5]); });
test('key lama di HP dikirim ke akun yang belum punya', () => { const x = mk('AIzaL', 1); assert.equal(x.take({}), true); assert.deepEqual(x.get(), ['AIzaL', 1]); });
test('yang lebih baru menang, termasuk saat dihapus', () => { const x = mk('AIzaL', 3); x.take({ ytk: '', ytkAt: 9 }); assert.deepEqual(x.get(), ['', 9]); });
test('riwayat yang dikirim membawa key', () => assert.match(h, /notes:NOTES,t:Date\.now\(\),ytk:ytKey,ytkAt,shx:SHX\}/));
test('laporan bug tidak memuat key', () => assert.doesNotMatch(/function bugText\(\)\{[\s\S]*?\n(?=async function|function|const|\/\/)/.exec(h)[0], /ytKey[^?]|lk2_ytkey/));

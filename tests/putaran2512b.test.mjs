// Putaran cek 25 Des 11.21 WIB: unduhan yang dihentikan benar-benar berhenti, pesan galat pemutar tak menimpa tombol,
// nama akun di Pengaturan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, extractConst } from './_util.mjs';

const H = html();

// antrean unduhan dijalankan dengan cache & fetch tiruan; sumbernya mengalir pelan supaya bisa dihentikan di tengah
function rig() {
  const code = 'let DQ=[],dcur=null,dlBusy=false,natSdNow=null;\n' +
    ['dlAbort', 'dqHas', 'dqCancel', 'dqPump'].map(n => extractConst(H, n)).join('\n').replace(/(^|\n)function dqPump/, '$1async function dqPump') +
    '\nreturn {add:(it)=>DQ.push(it),pump:dqPump,cancel:dqCancel,get dcur(){return dcur},get DQ(){return DQ}};';
  const store = new Map(), st = { pulls: 0, aborted: 0, toasts: [] };
  const cache = {
    put: async (k, r) => { const b = await r.arrayBuffer(); store.set(k, b.byteLength); },
    delete: async k => { store.delete(k); },
    match: async k => store.get(k),
  };
  const fetchF = async (u, o) => {
    const sig = o?.signal; sig?.addEventListener('abort', () => st.aborted++);
    const body = new ReadableStream({
      async pull(c) {
        await new Promise(r => setTimeout(r, 2));
        if (sig?.aborted) { c.error(new DOMException('abort', 'AbortError')); return; }
        if (++st.pulls > 300) c.close(); else c.enqueue(new Uint8Array(100));
      }
    }, { highWaterMark: 0 });
    return new Response(body, { headers: { 'Content-Length': '30000' } });
  };
  const doc = { querySelectorAll: () => [] };
  const f = new Function('offl', 'wifiOnly', 'cellNow', 'epdlPaint', 'dqPaintAll', 'sendTok', 'caches', 'fetch', 'sv', 'offSubs', 'navigator',
    'document', 'S', 'sdlPaint', 'dlsPaint', 'toast', 'sysNotify', 'sdNo', 'performance', code);
  const offl = {};
  const api = f(offl, false, () => false, () => {}, () => {}, () => {}, { open: async () => cache }, fetchF, () => {}, async () => {},
    {}, doc, [], () => {}, () => {}, t => st.toasts.push(t), () => {}, () => {}, performance);
  return { api, st, store, offl };
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test('unduhan dihentikan di tengah: fetch diputus, tidak terus mengunduh di latar, tidak tertinggal di cache', async () => {
  const { api, st, store, offl } = rig();
  api.add({ sid: 's', e: { id: 'e1', name: 'Ep 1' }, title: 'J' });
  const run = api.pump();
  await wait(60);
  assert.ok(api.dcur && st.pulls > 0, 'unduhan sudah berjalan (dasar tes)');
  api.cancel('e1');
  await run;
  const p = st.pulls;
  await wait(120);
  assert.equal(st.aborted, 1, 'fetch diputus');
  assert.ok(st.pulls - p <= 1, 'sesudah dihentikan sumber tidak dibaca lagi (dulu cabang tee yang ke cache terus mengunduh)');
  assert.ok(st.pulls < 300, 'tidak diunduh sampai habis');
  assert.equal(store.size, 0, 'tidak ada file utuh yang tersimpan diam-diam');
  assert.equal(offl.e1, undefined);
  assert.equal(api.dcur, null);
});

test('dihentikan saat masih menyambung (sebelum ada pembaca) juga berhenti', async () => {
  const { api, st, store } = rig();
  api.add({ sid: 's', e: { id: 'e2', name: 'Ep 2' }, title: 'J' });
  const run = api.pump();
  api.cancel('e2');
  await run; await wait(80);
  assert.ok(st.pulls < 5, 'dulu baru berhenti sesudah seluruh file terunduh');
  assert.equal(store.size, 0);
});

test('unduhan yang tidak dihentikan tetap tersimpan utuh', async () => {
  const { api, store, offl } = rig();
  api.add({ sid: 's', e: { id: 'e3', name: 'Ep 3' }, title: 'J' });
  await api.pump();
  assert.equal(offl.e3, 30000);
  assert.equal(store.get('/drive/e3'), 30000);
});

test('semua jalur henti memakai dlAbort (antrean, satu judul, Unduhan Pintar, hapus unduhan)', () => {
  assert.doesNotMatch(H, /\.stop=true;[a-zA-Z.]*\.rd\?\.cancel\(\)/, 'tidak ada lagi henti yang hanya membatalkan pembaca');
  assert.match(H, /natSdNow=\{id:e\.id,rd:null,stop:false,got:0,tot:\+e\.size\|\|0,ac:new AbortController\(\)\}/);
  assert.match(H, /fetch\('\/drive\/'\+e\.id,\{signal:job\.ac\.signal\}\)/);
  assert.match(H, /\{job\.ac\.abort\(\);rd\.cancel\(\)\.catch\(\(\)=>\{\}\);throw new Error\('menonton'\)\}/, 'Unduhan Pintar yang berhenti karena menonton tidak menyaingi video');
});

test('pesan galat pemutar tidak menimpa bilah posisi & tombol', () => {
  assert.match(H, /\.msg\{bottom:84px;max-height:calc\(100% - 136px\)\}\.vbox:has\(>\.msg\.on\)>\.ov \.mid\{visibility:hidden\}/);
  assert.match(H, /@media \(orientation:portrait\)\{\.player:not\(\.land\) \.msg\{bottom:8px;max-height:calc\(100% - 60px\)\}\.player:not\(\.land\) \.vbox:has\(>\.msg\.on\)>\.ov \.pbot\{visibility:hidden\}\}/);
});

test('Pengaturan > Tentang: nama akun sesuai sumber (Telegram di Awanku), bukan selalu "Akun Google"', () => {
  assert.match(H, /<b>Akun<\/b><small>\$\{esc\(acWho\(\)\)\}<\/small><\/span><button class="b pgout" id="pglogout">/);
  assert.doesNotMatch(H, /'Akun Google'/);
});

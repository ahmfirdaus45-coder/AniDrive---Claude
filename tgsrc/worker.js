// Web Worker AniDrive untuk Awanku Drive: login Telegram milik AniDrive sendiri, membaca folder "AniDrive" di
// channel "Awanku Drive", dan mengambil potongan byte file untuk service worker (streaming dengan Range).
// Sesi login hanya dikirim ke halaman (disimpan di perangkat), tidak pernah ke server mana pun.
import './shim.js';
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { computeCheck } from 'telegram/Password';
import bigInt from 'big-integer';
import { CustomFile } from 'telegram/client/uploads';
import { generateRandomLong } from 'telegram/Helpers';
import { buildIndex, findRoot, subtree, parseMeta, dataOf, bannerOf, relChange, latestState, latestFile, dataPlan, withMeta, pickDataFolder, DATA_NAME, STATE_NAME } from './awkindex.mjs';
import { readSpan, floodDelay, checkSender, smallPiece, ramp } from './span.mjs';

const CH_TITLE = 'Awanku Drive';
const CHUNK = 1024 * 1024; // batas upload.getFile Telegram
const LOST = /^(AUTH_KEY_UNREGISTERED|AUTH_KEY_INVALID|AUTH_KEY_DUPLICATED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED|USER_DEACTIVATED_BAN)$/;
const isLost = (e) => LOST.test(e?.errorMessage || '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let client = null, api = null, peer = null, inputChannel = null, dataF = '', rootF = '';
const post = (m, t) => self.postMessage(m, t || []);
const emit = (name, data) => post({ t: 'ev', name, data });

// ---------- login ----------
async function init({ apiId, apiHash, session }) {
  if (!apiId || !apiHash) throw new Error('API Telegram belum diatur');
  if (client) { try { await client.disconnect(); } catch {} }
  api = { apiId: Number(apiId), apiHash: String(apiHash) };
  client = new TelegramClient(new StringSession(session || ''), api.apiId, api.apiHash, {
    connectionRetries: Infinity, retryDelay: 2000, autoReconnect: true, useWSS: true,
    deviceModel: 'AniDrive', appVersion: '1.0', systemVersion: 'Web',
  });
  client.setLogLevel('error');
  await client.connect();
  if (!session) return 'none';
  let last = null;
  for (let i = 0; i < 3; i++) {
    try { await client.invoke(new Api.updates.GetState()); return 'ok'; } catch (e) {
      last = e;
      if (isLost(e)) return 'lost';
      await sleep(1500 * (i + 1));
    }
  }
  return last ? 'offline' : 'ok';
}
const saveSession = () => emit('session', client.session.save());
async function sendCode(phone) {
  const r = await client.sendCode(api, String(phone).replace(/[^\d+]/g, ''));
  return { hash: r.phoneCodeHash, app: !!r.isCodeViaApp, session: client.session.save() }; // sesi sementara, supaya langkah kode bisa dilanjutkan
}
async function signIn(phone, hash, code) {
  try {
    await client.invoke(new Api.auth.SignIn({ phoneNumber: String(phone).replace(/[^\d+]/g, ''), phoneCodeHash: hash, phoneCode: String(code).replace(/\D/g, '') }));
  } catch (e) {
    if (e.errorMessage === 'SESSION_PASSWORD_NEEDED') return 'password';
    throw e;
  }
  saveSession();
  return 'ok';
}
async function signInPassword(pw) {
  const info = await client.invoke(new Api.account.GetPassword());
  await client.invoke(new Api.auth.CheckPassword({ password: await computeCheck(info, pw) }));
  saveSession();
  return 'ok';
}
async function me() {
  const u = await client.getMe();
  return { name: [u?.firstName, u?.lastName].filter(Boolean).join(' '), user: u?.username || '' };
}
// Mesin Telegram asli di aplikasi Android AniDrive (3.0+) meminta login lewat tautan tg://login?token=... (seperti scan QR).
// Halaman meneruskan tokennya ke sini dan sesi AniDrive ini menyetujuinya: tidak ada kode SMS, sesi ini sendiri tidak berubah.
async function acceptLogin(token) {
  const b64 = String(token || '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/=]{8,}$/.test(b64)) throw new Error('token login tidak sah');
  const r = await client.invoke(new Api.auth.AcceptLoginToken({ token: Buffer.from(b64, 'base64') }));
  return { ok: true, dev: r?.deviceModel || '' };
}
async function logout() { try { await client.invoke(new Api.auth.LogOut()); } catch {} }

// ---------- channel Awanku Drive ----------
function usePeer(id, hash) {
  peer = new Api.InputPeerChannel({ channelId: bigInt(id), accessHash: bigInt(hash) });
  inputChannel = new Api.InputChannel({ channelId: bigInt(id), accessHash: bigInt(hash) });
  return `${id}:${hash}`;
}
async function open(saved) {
  if (saved) {
    const [id, hash] = String(saved).split(':');
    usePeer(id, hash);
    try { await client.invoke(new Api.channels.GetChannels({ id: [inputChannel] })); return saved; } catch (e) {
      if (isLost(e)) throw e;
      if (!/^(CHANNEL_|CHAT_|PEER_ID_INVALID)/.test(e?.errorMessage || '')) return saved; // cuma jaringan: pakai yang tersimpan
    }
  }
  for await (const d of client.iterDialogs({})) {
    const c = d.entity;
    if (c instanceof Api.Channel && c.broadcast && c.creator && c.title === CH_TITLE) return usePeer(c.id.toString(), c.accessHash.toString());
  }
  const e = new Error('Channel Awanku Drive tidak ditemukan di akun Telegram ini');
  e.errorMessage = 'NO_AWK_CHANNEL';
  throw e;
}

// ---------- daftar file ----------
const docs = new Map(); // id pesan -> { doc, msg }
const known = new Set(); // id pesan yang termasuk daftar AniDrive terakhir
async function pts() {
  try { const f = await client.invoke(new Api.channels.GetFullChannel({ channel: inputChannel })); return f.fullChat.pts || 0; } catch { return 0; }
}
function docInfo(m) {
  const d = m.media?.document;
  if (!d) return {};
  const th = (d.thumbs || []).some((t) => !(t instanceof Api.PhotoStrippedSize) && !(t instanceof Api.PhotoPathSize));
  const v = (d.attributes || []).find((a) => a instanceof Api.DocumentAttributeVideo || a instanceof Api.DocumentAttributeAudio);
  return { size: Number(d.size), mime: d.mimeType || '', th, dur: v?.duration ? Math.round(Number(v.duration)) : 0 };
}
async function scan(rootName) {
  const p = await pts();
  const raw = [];
  const texts = new Map();
  let n = 0;
  for await (const m of client.iterMessages(peer, {})) {
    if (++n % 500 === 0) emit('progress', n);
    const text = m.message || '';
    if (!text.includes('#awkdrive')) continue;
    raw.push({ msgId: m.id, text, ...docInfo(m) });
    texts.set(m.id, text);
    if (m.media?.document) docs.set(m.id, { doc: m.media.document, msg: m });
  }
  const items = buildIndex(raw);
  const root = findRoot(items, rootName || 'AniDrive');
  if (root) { rootF = root.id; await placeData(items, root.id, texts); }
  const data = dataOf(items, root?.id || '');
  if (data) dataF = data.f;
  // gambar banner (folder BANNER di Awanku Drive) untuk spanduk Klip & sorotan beranda
  const banner = bannerOf(items, root?.id || '');
  if (!root) return { root: null, n, data };
  const list = subtree(items, root.id, data?.f || '');
  known.clear();
  known.add(root.msgId);
  for (const it of list) for (const g of it.g || []) known.add(g);
  const ids = new Set(list.map((x) => x.id));
  for (const it of items.values()) if (ids.has(it.id) && it.msgId) known.add(it.msgId);
  if (banner) for (const it of banner.items) for (const g of it.g) known.add(g);
  return { root: { id: root.id, n: root.meta.n }, items: list, pts: p, n, data, banner };
}

// ---------- data AniDrive di Awanku Drive (folder "AniDrive Data") ----------
// Riwayat/progres (anidrive-state.json) dan thumbnail episode (thumb-<id episode>.jpg) disimpan sebagai file biasa
// Awanku Drive (format keterangan yang sama), jadi tampil dan bisa dibuka di aplikasi Awanku Drive.
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const short = (n, max) => (n.length > max ? n.slice(0, max - 1) + '…' : n);
const caption = (meta) => `${meta.k === 'd' ? '📁 ' : ''}${short(meta.n || '', 80)}\n\n#awkdrive ${JSON.stringify(meta)}`;
// Folder data dibuat sekali saja: riwayat dan thumbnail pertama dulu bisa sama-sama membuat folder baru (dua folder
// "AniDrive Data" kembar). Sekarang pembuatan diantrekan, folder yang sudah ada dicari dulu, dan folder baru dibuat
// di dalam folder sumber AniDrive (bukan di Drive Saya).
let dataFP = null;
function dataFolder(f, root) {
  if (root) rootF = root;
  if (dataF) return Promise.resolve(dataF);
  // Belum membaca daftar di sesi ini: f dari halaman bisa folder kembar lama di Drive Saya, jadi cari dulu dan utamakan
  // folder data di dalam folder sumber AniDrive. Folder baru hanya dibuat di dalam folder sumber, tidak pernah di root.
  if (!dataFP) dataFP = (async () => {
    let metas = [];
    try {
      const ms = await client.getMessages(peer, { search: DATA_NAME, limit: 30 });
      metas = ms.map((m) => parseMeta(m?.message));
    } catch (e) { if (isLost(e)) throw e; if (f) return (dataF = f); throw e; }
    const pick = pickDataFolder(metas, rootF, f);
    if (!pick) throw new Error('Folder sumber AniDrive belum terbaca, data disimpan nanti');
    if (pick.id) return (dataF = pick.id);
    const now = Date.now();
    const meta = { id: rid(), k: 'd', n: DATA_NAME, p: pick.create, st: false, t: false, cr: now, e: now };
    await client.invoke(new Api.messages.SendMessage({ peer, message: caption(meta), randomId: generateRandomLong() }));
    return (dataF = meta.id);
  })().finally(() => { dataFP = null; });
  return dataFP;
}
/**
 * Pindahkan folder "AniDrive Data" ke dalam folder sumber AniDrive dan satukan folder data kembar, dengan mengubah
 * induk (p) di keterangan pesannya, cara yang sama dengan Pindahkan di Awanku Drive. Tidak ada yang dihapus;
 * folder kembar yang sudah kosong dibiarkan. Gagal sebagian tidak menghentikan pembacaan daftar.
 */
async function placeData(items, rootId, texts) {
  const plan = dataPlan(items, rootId);
  if (!plan || !plan.moves.length) return;
  const now = Date.now();
  for (const mv of plan.moves) {
    const it = items.get(mv.id);
    if (!it) continue;
    const ids = it.k === 'folder' ? [it.msgId] : it.parts.map((x) => x.msgId);
    try {
      for (const mid of ids) {
        const text = texts.get(mid);
        const meta = parseMeta(text);
        if (!meta || meta.id !== it.id) throw new Error('keterangan tidak cocok');
        await client.editMessage(peer, { message: mid, text: withMeta(text, { ...meta, p: mv.to, e: now }), parseMode: false });
      }
      it.meta = { ...it.meta, p: mv.to, e: now };
    } catch (e) {
      if (isLost(e)) throw e;
      console.warn('pindah folder data', mv.id, e?.errorMessage || e?.message);
    }
  }
}
/** Unggah file kecil ke folder data. old = file lama yang diganti isinya (pesan yang sama diedit). */
async function upload(name, bytes, mime, parent, old) {
  const now = Date.now();
  const meta = { id: old?.id || rid(), k: 'f', i: 0, c: 1, n: name, p: parent, m: mime, s: bytes.length, st: false, t: false, cr: old?.cr || now, e: now };
  const file = () => new CustomFile(name, bytes.length, '', Buffer.from(bytes));
  let msg = null;
  const mid = old?.g?.[0];
  if (mid) {
    try { msg = await client.editMessage(peer, { message: mid, text: caption(meta), file: file(), forceDocument: true, parseMode: false }); } catch (e) {
      if (isLost(e)) throw e;
      msg = null; // pesan lama sudah tidak ada/tidak bisa diedit: kirim baru
    }
  }
  if (!msg?.media?.document) msg = await client.sendFile(peer, { file: file(), caption: caption(meta), forceDocument: true, parseMode: false, workers: 1 });
  if (msg?.media?.document) docs.set(msg.id, { doc: msg.media.document, msg });
  return { id: meta.id, g: [msg.id], s: bytes.length, cr: meta.cr, e: now };
}
async function readAll(g) {
  const parts = await ensureDocs(g);
  const size = parts.reduce((a, p) => a + p.size, 0);
  return readSpan(parts, 0, size - 1, (pi, off) => chunk(parts[pi].msgId, off), { prefetch: 2, chunk: CHUNK });
}
async function stateGet({ st }) { return new TextDecoder().decode(await readAll(st.g)); }
/**
 * Riwayat terbaru untuk sinkron saat app sedang terbuka. Dulu isi dibaca dari file yang dicatat halaman, dengan dokumen
 * yang tersimpan di worker sejak daftar terakhir dibaca: setelah HP/PC lain menyimpan riwayat (pesan yang sama diedit),
 * perangkat ini tetap membaca isi lama sampai app ditutup, dan file riwayat kembar tidak pernah ketemu.
 * Sekarang pesan dicari dan dibaca segar dari Telegram. Hasil { st, text } atau null kalau belum ada riwayat.
 */
async function stateLatest({ st, f }) {
  if (f) dataF = f;
  if (!dataF) return null;
  const got = new Map();
  const keep = (m) => { if (m?.id && !got.has(m.id)) got.set(m.id, m); };
  try { for (const m of await client.getMessages(peer, { search: STATE_NAME, limit: 30 })) keep(m); } catch (e) { if (isLost(e)) throw e; }
  const mid = st?.g?.[0];
  if (mid && !got.has(mid)) { try { const [m] = await client.getMessages(peer, { ids: [mid] }); keep(m); } catch (e) { if (isLost(e)) throw e; } }
  const raw = [...got.values()].map((m) => ({ msgId: m.id, text: m.message || '', ...docInfo(m) }));
  const best = latestState(raw, dataF);
  if (!best) return null;
  const m = got.get(best.g[0]);
  docs.set(m.id, { doc: m.media.document, msg: m });
  return { st: best, text: new TextDecoder().decode(await readAll(best.g)) };
}
async function statePut({ text, f, st, root }) {
  const folder = await dataFolder(f, root);
  return { f: folder, st: await upload(STATE_NAME, new TextEncoder().encode(text), 'application/json', folder, st) };
}
async function thumbPut({ key, bytes, f, root }) {
  const folder = await dataFolder(f, root);
  const name = `thumb-${key}.jpg`;
  // HP/PC lain mungkin sudah membuat thumbnail episode ini sejak daftar terakhir dibaca: pakai itu, jangan unggah kembaran
  try {
    const ms = (await client.getMessages(peer, { search: name, limit: 10 })).filter((m) => m?.media?.document);
    const have = latestFile(ms.map((m) => ({ msgId: m.id, text: m.message || '', ...docInfo(m) })), folder, name);
    if (have) {
      const m = ms.find((x) => x.id === have.g[0]);
      docs.set(m.id, { doc: m.media.document, msg: m });
      return { f: folder, th: have };
    }
  } catch (e) { if (isLost(e)) throw e; }
  return { f: folder, th: await upload(name, new Uint8Array(bytes), 'image/jpeg', folder, null) };
}

// File kecil lain di folder data (hasil terjemahan subtitel). ref = catatan file dari halaman (hasil baca daftar atau
// simpanan sebelumnya); kalau tidak ada atau sudah tidak cocok, file dicari lewat nama di folder data. Satu nama = satu
// file: simpanan berikutnya mengedit file yang sama, jadi tidak ada file kembar.
async function findData(name, ref) {
  const mid = ref?.g?.[0];
  if (mid) {
    try {
      const [m] = await client.getMessages(peer, { ids: [mid] });
      const meta = parseMeta(m?.message);
      if (m?.media?.document && meta && meta.n === name && !meta.t && !meta.vh) {
        docs.set(m.id, { doc: m.media.document, msg: m });
        return { id: meta.id, g: [m.id], s: Number(m.media.document.size), cr: meta.cr || 0, e: meta.e || 0 };
      }
    } catch (e) { if (isLost(e)) throw e; }
  }
  if (!dataF) return null;
  try {
    const ms = (await client.getMessages(peer, { search: name, limit: 10 })).filter((m) => m?.media?.document);
    const have = latestFile(ms.map((m) => ({ msgId: m.id, text: m.message || '', ...docInfo(m) })), dataF, name);
    if (have) {
      const m = ms.find((x) => x.id === have.g[0]);
      docs.set(m.id, { doc: m.media.document, msg: m });
      return have;
    }
  } catch (e) { if (isLost(e)) throw e; }
  return null;
}
async function dataGet({ name, ref, f }) {
  if (f) dataF = f;
  const x = await findData(name, ref);
  if (!x) return null;
  return { ref: x, text: new TextDecoder().decode(await readAll(x.g)) };
}
async function dataPut({ name, text, mime, ref, f, root }) {
  const folder = await dataFolder(f, root);
  const old = await findData(name, ref);
  return { f: folder, ref: await upload(name, new TextEncoder().encode(text), mime || 'application/json', folder, old) };
}

/**
 * Ada perubahan sejak pts? Pesan catatan lain (antrean pindahan, dsb.) tidak dihitung.
 * ids = id item yang dikenal halaman (tanpa awk_), mids = id pesan file-file itu (dipakai kalau worker baru mulai
 * dan belum pernah membaca daftar, supaya penghapusan pesan lain di Awanku Drive tidak dihitung).
 */
async function changed(since, f, ids, mids) {
  if (f) dataF = f;
  const kid = Array.isArray(ids) && ids.length ? new Set(ids.map(String)) : null;
  if (!known.size && Array.isArray(mids)) for (const x of mids) known.add(Number(x));
  if (!since) return { changed: true, pts: await pts() };
  let cur = since;
  for (let i = 0; i < 20; i++) {
    const r = await client.invoke(new Api.updates.GetChannelDifference({ channel: inputChannel, filter: new Api.ChannelMessagesFilterEmpty(), pts: cur, limit: 100, force: true }));
    if (r instanceof Api.updates.ChannelDifferenceEmpty) return { changed: false, pts: r.pts };
    if (r instanceof Api.updates.ChannelDifferenceTooLong) return { changed: true, pts: await pts() };
    const msgs = [...(r.newMessages || []), ...(r.otherUpdates || []).map((u) => u.message).filter(Boolean)];
    const del = (r.otherUpdates || []).filter((u) => u instanceof Api.UpdateDeleteChannelMessages).flatMap((u) => u.messages || []);
    // perubahan di folder data AniDrive sendiri (riwayat, thumbnail) tidak perlu membaca ulang daftar judul
    const rel = (m) => relChange(parseMeta(m.message), { dataF, ids: kid });
    if (msgs.some(rel) || del.some((id) => !known.size || known.has(id))) return { changed: true, pts: await pts() };
    cur = r.pts;
    if (r.final) return { changed: false, pts: cur };
  }
  return { changed: true, pts: await pts() };
}

// ---------- isi file ----------
async function ensureDocs(g, force) {
  const miss = force ? g : g.filter((id) => !docs.has(id));
  if (miss.length) {
    const ms = await client.getMessages(peer, { ids: miss });
    for (const m of ms) if (m?.media?.document) docs.set(m.id, { doc: m.media.document, msg: m });
  }
  return g.map((id) => {
    const x = docs.get(id);
    if (!x) { const e = new Error('File sudah tidak ada di Awanku Drive'); e.status = 404; throw e; }
    return { msgId: id, size: Number(x.doc.size) };
  });
}
const cache = new Map();
const rx = new Map(); // dc -> kapan potongan file terakhir diterima
// Dipanggil halaman saat AniDrive dibuka lagi dari aplikasi lain atau internet HP kembali: sambungan yang mati diam-diam
// langsung disambung ulang, bukan ditunggu sampai permintaan video habis waktu. Tidak dipanggil saat menonton biasa.
let wakeP = null;
function wake() {
  if (!client) return Promise.resolve([]);
  if (!wakeP) wakeP = (async () => {
    const one = (s, dc) => checkSender(s, () => client.invokeWithSender(new Api.help.GetNearestDc(), s), () => rx.get(dc) || 0);
    return Promise.all([
      one(client._sender, 'utama'),
      ...[...(client._exportedSenderPromises || new Map())].map(([dc, p]) => Promise.resolve(p).then((s) => one(s, dc), () => 'lewati')),
    ]);
  })().finally(() => { wakeP = null; });
  return wakeP;
}
async function fetchChunk(msgId, offset, limit = CHUNK) {
  for (let a = 0; ; a++) {
    const d = docs.get(msgId).doc;
    try {
      const sender = await client.getSender(d.dcId);
      const r = await client.invokeWithSender(new Api.upload.GetFile({
        location: new Api.InputDocumentFileLocation({ id: d.id, accessHash: d.accessHash, fileReference: d.fileReference, thumbSize: '' }),
        offset: bigInt(offset), limit, precise: false,
      }), sender);
      rx.set(d.dcId, Date.now());
      return new Uint8Array(r.bytes);
    } catch (e) {
      if (e.errorMessage === 'FILE_REFERENCE_EXPIRED' && a < 2) { await ensureDocs([msgId], true); continue; }
      if (e.seconds) {
        const ms = floodDelay(e, a);
        if (ms < 0) { e.status = 429; e.message = `Telegram meminta menunggu ${e.seconds} detik. Coba putar lagi nanti.`; throw e; }
        await sleep(ms);
        continue;
      }
      if (isLost(e) || a >= 5) throw e;
      await sleep(700 * (a + 1));
    }
  }
}
function chunk(msgId, offset, limit = CHUNK) {
  // id dokumen ikut jadi kunci: pesan yang diedit (riwayat dari HP/PC lain) berisi dokumen baru, potongan lama tidak dipakai lagi
  const key = `${msgId}:${docs.get(msgId)?.doc?.id}:${offset}${limit === CHUNK ? '' : ':' + limit}`;
  if (cache.has(key)) { const p = cache.get(key); cache.delete(key); cache.set(key, p); return p; }
  const p = fetchChunk(msgId, offset, limit);
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  while (cache.size > 24) cache.delete(cache.keys().next().value);
  return p;
}
const runs = new Map();
const hasChunk = (msgId, offset) => cache.has(`${msgId}:${docs.get(msgId)?.doc?.id}:${offset}`);
async function readRange({ g, start, end }) {
  const parts = await ensureDocs(g);
  const size = parts.reduce((a, p) => a + p.size, 0);
  if (start >= size) return { buf: new Uint8Array(0), size };
  const last = Math.min(end, size - 1);
  const run = ramp(runs, g[0], start, last);
  const sp = smallPiece(parts, start, last);
  if (sp && !hasChunk(parts[sp.pi].msgId, sp.off - (sp.off % CHUNK))) {
    // potongan kecil gagal: jatuh ke jalur biasa (1 MB) di bawah
    const b = await chunk(parts[sp.pi].msgId, sp.off, sp.len).catch((e) => { if (isLost(e) || e.status === 429) throw e; return null; });
    if (b) return { buf: b.slice(sp.from, Math.min(sp.to, b.length)), size };
  }
  const buf = await readSpan(parts, start, last, (pi, off) => chunk(parts[pi].msgId, off), { prefetch: run, chunk: CHUNK });
  return { buf, size };
}
/**
 * Pemanasan sebelum tombol putar ditekan (halaman judul dibuka): data file, sambungan ke server file, 1 MB pertama, dan
 * ujung file (daftar posisi MKV/MP4) disiapkan, jadi pemutar tidak mulai dari nol. Maks. 3 potongan; galat diabaikan.
 */
async function warm({ g }) {
  const parts = await ensureDocs(g);
  const z = parts[parts.length - 1];
  const end = (z.size - 1) - ((z.size - 1) % CHUNK), jobs = [chunk(parts[0].msgId, 0)];
  if (parts.length > 1 || z.size > CHUNK) jobs.push(chunk(z.msgId, end));
  // Potongan terakhir cuma sisa kecil: daftar isi MP4 (sampai ~1 MB) mulai di potongan sebelumnya, jadi itu disiapkan juga
  if (z.size - end < CHUNK / 2 && end >= CHUNK * (parts.length > 1 ? 1 : 2)) jobs.push(chunk(z.msgId, end - CHUNK));
  await Promise.all(jobs);
  return true;
}
async function thumb({ g, tm }) {
  if (tm) {
    const [m] = await client.getMessages(peer, { ids: [tm] });
    if (m?.media?.photo) { const b = await client.downloadMedia(m, {}); if (b?.length) return new Uint8Array(b); }
  }
  await ensureDocs(g.slice(0, 1));
  const x = docs.get(g[0]);
  const sizes = (x.doc.thumbs || []).filter((t) => !(t instanceof Api.PhotoStrippedSize) && !(t instanceof Api.PhotoPathSize));
  if (!sizes.length) { const e = new Error('Tidak ada gambar kecil'); e.status = 404; throw e; }
  const b = await client.downloadMedia(x.msg, { thumb: sizes[sizes.length - 1] });
  if (!b?.length) { const e = new Error('Tidak ada gambar kecil'); e.status = 404; throw e; }
  return new Uint8Array(b);
}

const FN = { init, sendCode, signIn, signInPassword, me, logout, acceptLogin, open, scan, changed, stateGet, stateLatest, statePut, thumbPut, dataGet, dataPut, wake, warm };
const out = (u) => (u.buffer.byteLength === u.byteLength && u.byteOffset === 0 ? u.buffer : u.slice().buffer);
const errOut = (e) => ({ message: e?.message || String(e), errorMessage: e?.errorMessage || '', seconds: e?.seconds || 0, status: e?.status || 0, lost: isLost(e) });

self.onmessage = async (ev) => {
  const m = ev.data || {};
  if (m.t === 'call') {
    try {
      if (!FN[m.fn]) throw new Error('fungsi tidak dikenal');
      if (m.fn !== 'init' && !client) throw new Error('Belum tersambung');
      post({ t: 'ret', id: m.id, ok: true, val: await FN[m.fn](...(m.args || [])) });
    } catch (e) {
      if (isLost(e)) emit('lost', e.errorMessage);
      post({ t: 'ret', id: m.id, ok: false, err: errOut(e) });
    }
  } else if (m.t === 'range') {
    // dari service worker (lewat halaman), dijawab langsung di port
    const port = ev.ports[0];
    try {
      if (!client || !peer) throw new Error('Awanku Drive belum tersambung');
      if (m.th) { const b = await thumb(m); const buf = out(b); port.postMessage({ ok: true, buf, size: b.byteLength, mime: 'image/jpeg' }, [buf]); return; }
      const r = await readRange(m);
      const buf = out(r.buf);
      port.postMessage({ ok: true, buf, size: r.size, mime: m.m || '' }, [buf]);
    } catch (e) {
      if (isLost(e)) emit('lost', e.errorMessage);
      port.postMessage({ ok: false, err: e?.message || String(e), status: e?.status || 502 });
    }
  }
};

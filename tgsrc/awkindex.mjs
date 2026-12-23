// Membaca daftar file Awanku Drive dari pesan-pesan channel Telegram "Awanku Drive", lalu mengambil isi folder
// "AniDrive" saja. Aturannya sama dengan Awanku Drive (src/worker/core.js loadAll):
// - tiap file/folder = satu pesan dengan keterangan "...\n\n#awkdrive {json}"
// - file > 1,95 GB = beberapa pesan (meta.i = urutan bagian, meta.c = jumlah bagian)
// - bagian kembar (terkirim dua kali): yang paling lama dipakai
// - item di sampah (t), versi lama (vh), dan file yang bagiannya belum lengkap tidak ditampilkan
// File ini murni (tanpa Telegram) supaya bisa dites di Node dan dipakai worker AniDrive.

export const TAG = '#awkdrive';

/** Keterangan pesan -> meta JSON, atau null. Tanda asli selalu sesudah baris kosong. */
export function parseMeta(text) {
  const t = text || '';
  let k = t.indexOf('\n\n' + TAG + ' ');
  k = k >= 0 ? k + 2 : t.lastIndexOf(TAG + ' ');
  if (k < 0) return null;
  try { return JSON.parse(t.slice(k + TAG.length + 1)); } catch { return null; }
}

/**
 * raw: daftar pesan urut dari yang TERBARU (seperti iterMessages), tiap entri
 *   { msgId, text, size, mime, th (punya gambar kecil), dur (detik) } — size/mime hanya untuk pesan berdokumen.
 * Hasil: Map id -> item ({ id, k:'folder'|'file', meta, ... }).
 */
export function buildIndex(raw) {
  const folders = new Map();
  const files = new Map();
  for (const r of raw) {
    const meta = r.meta || parseMeta(r.text);
    if (!meta || !meta.id) continue;
    if (meta.k === 'd') {
      // folder yang sama tercatat dua kali: pakai yang paling baru diubah
      const old = folders.get(meta.id);
      if (!old || (meta.e || 0) > (old.meta.e || 0)) folders.set(meta.id, { id: meta.id, k: 'folder', msgId: r.msgId, meta });
    } else if (meta.k === 'f') {
      if (!r.size && r.size !== 0) continue; // pesan file tanpa dokumen
      let f = files.get(meta.id);
      if (!f) files.set(meta.id, (f = { id: meta.id, k: 'file', parts: [] }));
      const i = meta.i || 0;
      const dup = f.parts.findIndex((p) => p.i === i);
      if (dup >= 0) f.parts.splice(dup, 1); // yang dibaca belakangan = lebih lama = dipakai
      f.parts.push({ i, msgId: r.msgId, size: Number(r.size) || 0, mime: r.mime || '', th: !!r.th, dur: r.dur || 0 });
      if (i === 0) Object.assign(f, { msgId: r.msgId, meta });
    }
  }
  const items = new Map();
  for (const [k, v] of folders) items.set(k, v);
  for (const f of files.values()) {
    f.parts.sort((a, b) => a.i - b.i);
    if (!f.meta) continue; // bagian pertama hilang: tidak bisa dipakai
    const want = f.meta.c || 1;
    f.broken = f.parts.length !== want || f.parts.some((p, i) => p.i !== i);
    f.s = f.parts.reduce((a, p) => a + p.size, 0);
    items.set(f.id, f);
  }
  return items;
}

const isFolder = (it) => it && it.k === 'folder';
const parentOf = (items, it) => {
  const p = it?.meta?.p;
  const x = p && p !== 'root' ? items.get(p) : null;
  return isFolder(x) && x.id !== it.id ? x : null;
};

/** Rantai folder dari item sampai Drive Saya (tanpa item itu), tahan siklus. */
function chain(items, it) {
  const out = [];
  const seen = new Set([it.id]);
  let x = parentOf(items, it);
  while (x && !seen.has(x.id) && out.length < 256) { out.push(x); seen.add(x.id); x = parentOf(items, x); }
  return out;
}

const hidden = (it) => !!(it.meta?.t || it.meta?.vh);

/**
 * Folder AniDrive: folder bernama "AniDrive" (huruf besar/kecil bebas) yang tidak di sampah.
 * Kalau ada beberapa, yang langsung di Drive Saya didahulukan, lalu yang isinya paling banyak.
 */
export function findRoot(items, name = 'AniDrive') {
  const want = String(name).trim().toLowerCase();
  const cands = [...items.values()].filter((it) => isFolder(it) && !hidden(it) && String(it.meta.n || '').trim().toLowerCase() === want && !chain(items, it).some(hidden));
  if (!cands.length) return null;
  const count = new Map(cands.map((c) => [c.id, 0]));
  for (const it of items.values()) for (const p of chain(items, it)) if (count.has(p.id)) count.set(p.id, count.get(p.id) + 1);
  cands.sort((a, b) => (parentOf(items, a) ? 1 : 0) - (parentOf(items, b) ? 1 : 0) || count.get(b.id) - count.get(a.id));
  return cands[0];
}

/**
 * Semua item yang hidup di bawah folder root (anak, cucu, dst.), versi ringan untuk halaman:
 *   folder: { id, k:'d', n, p, c, e }
 *   file:   { id, k:'f', n, p, m, s, c, e, g:[id pesan per bagian], th?, tm?, d? }
 * p = id folder induk (root juga memakai id aslinya).
 */
export function subtree(items, rootId, skipId = '') {
  const out = [];
  for (const it of items.values()) {
    if (it.id === rootId || hidden(it) || it.broken) continue;
    const ch = chain(items, it);
    if (skipId && (it.id === skipId || ch.some((x) => x.id === skipId))) continue; // folder data AniDrive bukan judul
    const at = ch.findIndex((x) => x.id === rootId);
    if (at < 0 || ch.slice(0, at).some(hidden)) continue;
    const m = it.meta;
    const base = { id: it.id, n: String(m.n || 'Tanpa nama'), p: ch[0].id, c: m.cr || 0, e: m.e || m.cr || 0 };
    if (isFolder(it)) out.push({ ...base, k: 'd' });
    else {
      const o = { ...base, k: 'f', m: m.m || it.parts[0]?.mime || '', s: it.s, g: it.parts.map((p) => p.msgId) };
      if (it.parts[0]?.th || m.tm) o.th = 1;
      if (m.tm) o.tm = m.tm;
      if (it.parts[0]?.dur) o.d = it.parts[0].dur;
      out.push(o);
    }
  }
  return out;
}

/**
 * Folder banner Awanku Drive: folder bernama "BANNER"/"Banner"/"Banners" (huruf besar/kecil bebas) yang tidak di sampah.
 * Yang di dalam folder AniDrive didahulukan, lalu yang langsung di Drive Saya, lalu di tempat lain.
 * Hasil: { f: id folder, items: [gambar langsung di folder itu, urut nama] } versi ringan seperti subtree(), atau null.
 */
export const BANNER_RE = /^banners?$/i;
const IMG_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;
export function bannerOf(items, rootId = '', max = 30) {
  const cands = [...items.values()].filter((it) => isFolder(it) && !hidden(it) && BANNER_RE.test(String(it.meta.n || '').trim()) && !chain(items, it).some(hidden));
  if (!cands.length) return null;
  const rank = (f) => { const p = parentOf(items, f); return p && p.id === rootId ? 0 : !p ? 1 : 2; };
  cands.sort((a, b) => rank(a) - rank(b) || (b.meta.e || 0) - (a.meta.e || 0));
  const f = cands[0];
  const imgs = [...items.values()].filter((it) => it.k === 'file' && !hidden(it) && !it.broken && it.meta.p === f.id
    && (/^image\//.test(it.meta.m || it.parts[0]?.mime || '') || IMG_EXT.test(String(it.meta.n || ''))))
    .sort((a, b) => String(a.meta.n || '').localeCompare(String(b.meta.n || ''), 'id', { numeric: true })).slice(0, max);
  return { f: f.id, items: imgs.map((it) => ({ id: it.id, k: 'f', n: String(it.meta.n || ''), p: f.id, m: it.meta.m || it.parts[0]?.mime || '', s: it.s, c: it.meta.cr || 0, e: it.meta.e || it.meta.cr || 0, g: it.parts.map((x) => x.msgId) })) };
}

// Folder data AniDrive di Awanku Drive: riwayat (anidrive-state.json) dan thumbnail (thumb-<id episode>.jpg).
export const DATA_NAME = 'AniDrive Data';
export const STATE_NAME = 'anidrive-state.json';
/** Teks keterangan pesan dengan meta baru; bagian sebelum tanda #awkdrive (nama, ikon) tidak diubah. */
export function withMeta(text, meta) {
  const t = text || '';
  let k = t.indexOf('\n\n' + TAG + ' ');
  k = k >= 0 ? k + 2 : t.lastIndexOf(TAG + ' ');
  return (k >= 0 ? t.slice(0, k) : t ? t + '\n\n' : '') + TAG + ' ' + JSON.stringify(meta);
}

/** Folder bernama "AniDrive Data" yang hidup (tidak di sampah, induknya juga tidak). */
function dataCands(items) {
  const want = DATA_NAME.toLowerCase();
  return [...items.values()].filter((it) => isFolder(it) && !hidden(it) && String(it.meta.n || '').trim().toLowerCase() === want && !chain(items, it).some(hidden));
}
const kidsOf = (items, id) => [...items.values()].filter((it) => it.id !== id && !hidden(it) && it.meta?.p === id);

/**
 * Folder data AniDrive tinggal di dalam folder sumber AniDrive (mis. Aplikasi > AniDrive), bukan di Drive Saya.
 * Hasil: { target: id folder data yang dipakai, moves: [{ id, to }] } atau null kalau belum ada folder data.
 * target = folder data yang sudah di dalam folder sumber, kalau tidak ada yang isinya paling banyak (lalu yang paling lama).
 * moves: target dipindah ke folder sumber kalau belum di sana, dan isi folder data kembar dipindah ke target
 * (folder kembar yang kosong dibiarkan, tidak dihapus).
 */
export function dataPlan(items, rootId) {
  const cands = dataCands(items);
  if (!cands.length) return null;
  const n = (c) => kidsOf(items, c.id).length;
  cands.sort((a, b) => (b.meta.p === rootId) - (a.meta.p === rootId) || n(b) - n(a) || (a.meta.cr || 0) - (b.meta.cr || 0));
  const target = cands[0];
  const moves = [];
  if (rootId && target.meta.p !== rootId) moves.push({ id: target.id, to: rootId });
  for (const c of cands.slice(1)) for (const k of kidsOf(items, c.id)) moves.push({ id: k.id, to: target.id });
  return { target: target.id, moves };
}

/**
 * Folder "AniDrive Data" untuk menyimpan, dari folder hasil pencarian (meta keterangan, urutan bebas), sebelum daftar
 * lengkap terbaca. Urutan: yang ada di dalam folder sumber AniDrive (rootF), lalu f yang diingat halaman, lalu yang
 * paling lama. Hasil { id } (pakai folder itu), { create: rootF } (buat baru di folder sumber), atau null: folder
 * sumber belum diketahui, jadi jangan membuat folder di Drive Saya (root).
 */
export function pickDataFolder(metas, rootF, f) {
  const fs = (metas || []).filter((x) => x && x.k === 'd' && !x.t && !x.vh && String(x.n || '').trim().toLowerCase() === DATA_NAME.toLowerCase());
  fs.sort((a, b) => (!!rootF && b.p === rootF) - (!!rootF && a.p === rootF) || (!!f && b.id === f) - (!!f && a.id === f) || (a.cr || 0) - (b.cr || 0));
  // folder data yang bukan di folder sumber tetap dipakai (bukan membuat kembaran); baca daftar berikutnya memindahkannya
  if (fs[0]) return { id: fs[0].id };
  if (f) return { id: f };
  if (rootF) return { create: rootF };
  return null;
}

/** { f: id folder, st: file riwayat terbaru | null, th: { id episode: file } } atau null kalau foldernya belum ada. */
export function dataOf(items, rootId = '') {
  const plan = dataPlan(items, rootId);
  const f = plan && items.get(plan.target);
  if (!f) return null;
  const out = { f: f.id, st: null, th: {}, tr: {} };
  for (const it of subtree(items, f.id)) {
    if (it.k !== 'f' || it.p !== f.id) continue;
    const x = { id: it.id, g: it.g, s: it.s, cr: it.c };
    if (it.n === STATE_NAME) { if (!out.st || it.e > (out.st.e || 0)) out.st = { ...x, e: it.e }; } else {
      // thumbnail kembar (dua perangkat membuatnya sebelum saling tahu): yang terbaru dipakai, sama seperti riwayat
      const m = /^thumb-(.+)\.jpg$/.exec(it.n);
      if (m && (!out.th[m[1]] || it.e > out.th[m[1]].e)) out.th[m[1]] = { ...x, e: it.e };
      // hasil terjemahan subtitel (trmk-<id video>.json, trsub-<id subtitel>.vtt), dipakai bersama semua perangkat
      else if (/^tr(mk|sub)-/.test(it.n) && (!out.tr[it.n] || it.e > out.tr[it.n].e)) out.tr[it.n] = { ...x, e: it.e };
    }
  }
  return out;
}

/**
 * Riwayat AniDrive yang paling baru dari pesan-pesan hasil pencarian "anidrive-state.json" (urutan bebas).
 * HP/PC lain menyimpan riwayatnya dengan mengedit pesan yang sama, atau mengirim file baru kalau dua perangkat
 * membuatnya bersamaan / pesan lama tidak bisa diedit. Yang dipakai: file di folder data f yang terakhir diubah.
 * Hasil { id, g:[id pesan], s, cr, e } atau null.
 */
export function latestState(raw, f) { return latestFile(raw, f, STATE_NAME); }
/** Sama dengan latestState untuk file lain di folder data (mis. thumb-<id episode>.jpg). */
export function latestFile(raw, f, name) {
  let best = null;
  for (const r of raw || []) {
    const m = r.meta || parseMeta(r.text);
    if (!m || m.k !== 'f' || m.n !== name || m.t || m.vh || (m.c || 1) !== 1 || (m.i || 0) !== 0) continue;
    if (!f || m.p !== f) continue;
    if (!r.size && r.size !== 0) continue; // pesan tanpa dokumen
    const e = m.e || m.cr || 0;
    if (!best || e > best.e || (e === best.e && r.msgId > best.g[0])) best = { id: m.id, g: [r.msgId], s: Number(r.size) || 0, cr: m.cr || 0, e };
  }
  return best;
}

/**
 * Pesan baru/diubah di channel termasuk perubahan isi folder AniDrive?
 * ids = Set id item (tanpa awalan awk_) yang sudah ada di daftar halaman: folder root, kategori, judul, episode,
 * subtitel, sampul, info. Kosong/null = setiap file atau folder Awanku dihitung (perilaku lama).
 * Unggahan lain di Awanku Drive (pindahan dari Google, foto dari HP, dsb.) tidak memicu pembacaan ulang seluruh channel.
 */
export function relChange(meta, { dataF = '', ids = null } = {}) {
  if (!meta || !meta.id) return false;
  if (dataF && (meta.p === dataF || meta.id === dataF)) return false; // riwayat & thumbnail AniDrive sendiri
  if (!ids || !ids.size) return true;
  if (ids.has(meta.id) || ids.has(meta.p)) return true; // berubah/dipindah/dibuang, atau isi baru di folder yang dikenal
  // folder bernama AniDrive baru (atau dipulihkan dari sampah) bisa menggantikan folder sumber
  return meta.k === 'd' && String(meta.n || '').trim().toLowerCase() === 'anidrive';
}

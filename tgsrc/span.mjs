// Membaca rentang byte dari file yang disimpan sebagai beberapa pesan Telegram (bagian < 2 GB).
// Dipisah dari core.js supaya bisa dites tanpa Telegram (file 4 GB+ disimulasikan).

/**
 * Byte [start, end] inklusif dari gabungan `parts` (urut, masing-masing { size }).
 * getChunk(partIndex, alignedOffset) -> Promise<Uint8Array> potongan `chunk` byte yang diawali
 * di kelipatan `chunk` (syarat upload.getFile Telegram). `prefetch` potongan sesudahnya diminta
 * lebih dulu supaya video tidak tersendat.
 */
export async function readSpan(parts, start, end, getChunk, { prefetch = 2, chunk = 512 * 1024 } = {}) {
  const out = [];
  let pos = start;
  let base = 0;
  for (let pi = 0; pi < parts.length && pos <= end; pi++) {
    const size = parts[pi].size;
    const pEnd = base + size - 1;
    if (pos > pEnd) { base += size; continue; }
    while (pos <= Math.min(end, pEnd)) {
      const local = pos - base;
      const aligned = local - (local % chunk);
      const cur = getChunk(pi, aligned);
      // potongan sesudahnya diminta SEKARANG, bersamaan dengan potongan ini (menyeberang ke bagian berikutnya kalau
      // perlu). Dulu baru diminta sesudah potongan ini tiba, jadi awal putar/lompat waktu menunggu dua kali bolak-balik
      // ke Telegram sebelum byte kedua datang.
      let q = pi;
      let nx = aligned;
      for (let k = 0; k < prefetch; k++) {
        nx += chunk;
        if (nx >= parts[q].size) {
          q++;
          nx = 0;
          if (q >= parts.length) break;
        }
        Promise.resolve(getChunk(q, nx)).catch(() => {});
      }
      const bytes = await cur;
      const from = local - aligned;
      const to = Math.min(bytes.length, end - base - aligned + 1);
      if (to <= from) return concat(out);
      out.push(bytes.subarray(from, to));
      pos = base + aligned + to;
    }
    base += size;
  }
  return concat(out);
}

export function concat(list) {
  if (list.length === 1) return list[0].slice();
  const n = list.reduce((a, b) => a + b.length, 0);
  const u = new Uint8Array(n);
  let o = 0;
  for (const b of list) { u.set(b, o); o += b.length; }
  return u;
}

/**
 * Telegram minta menunggu (FLOOD_WAIT, e.seconds) saat mengambil potongan file: berapa ms ditunggu sebelum mencoba lagi,
 * atau -1 kalau langsung dilaporkan gagal. Jeda sampai 60 detik sudah ditunggu GramJS sendiri, jadi yang sampai ke sini
 * biasanya lebih lama: dulu ditunggu tanpa batas, video diam berputar tanpa pesan. Sekarang maks. 30 detik, 3 kali.
 */
export function floodDelay(e, attempt) {
  const s = Number(e?.seconds) || 0;
  if (!s) return 0;
  return s <= 30 && attempt < 3 ? s * 1000 + 300 : -1;
}

/**
 * Sambungan yang mati diam-diam (HP pindah aplikasi/jaringan) kelihatan tersambung tapi tak pernah menjawab.
 * ask() = satu pertanyaan ringan lewat sambungan itu. Kalau dalam ms tak ada jawaban DAN tak ada data lain yang masuk
 * (lastRx, supaya jaringan yang cuma lambat tidak diputus), sambungan disambung ulang; GramJS mengirim ulang permintaan
 * yang masih menunggu. Hasil: 'lewati' | 'hidup' | 'ulang'.
 */
export async function checkSender(sender, ask, lastRx, ms = 10000) {
  if (!sender || !sender.isConnected() || sender.isReconnecting) return 'lewati';
  const t0 = Date.now();
  let t;
  const ok = await Promise.race([
    Promise.resolve().then(ask).then(() => true, () => true), // jawaban galat pun berarti sambungannya hidup
    new Promise((r) => { t = setTimeout(() => r(false), ms); }),
  ]);
  clearTimeout(t);
  if (ok || lastRx() >= t0) return 'hidup';
  if (!sender.isConnected() || sender.isReconnecting) return 'lewati';
  sender.reconnect();
  return 'ulang';
}

/**
 * Berapa potongan dibaca duluan: 0 sesudah lompat, naik 1 tiap permintaan yang menyambung, sampai max. Pemutar melompat
 * beberapa kali saat menyiapkan video (awal file, daftar posisi di ujung, titik lanjut); baca-duluan penuh di tiap
 * lompatan membuat data yang dibutuhkan antre di belakang beberapa MB yang tidak dipakai.
 */
export function ramp(st, key, start, end, max = 4) {
  const x = st.get(key);
  const run = x && start === x.next ? Math.min(max, x.run + 1) : 0;
  st.delete(key);
  st.set(key, { next: end + 1, run });
  while (st.size > 8) st.delete(st.keys().next().value);
  return run;
}

/**
 * Ukuran potongan sesudah lompat: 128, 256, 512 KB, baru 1 MB. Byte pertama tiba cepat, dan kalau pemutar melompat lagi
 * (awal file -> daftar posisi -> titik lanjut) yang terbuang sedikit. Telegram mensyaratkan offset kelipatan ukurannya.
 */
export const SMALL = 128 * 1024;
export const STEPS = [SMALL, 2 * SMALL, 4 * SMALL];
/**
 * Permintaan start..end muat di satu potongan kecil dalam satu bagian file? Hasil { pi, off, len, from, to } (off/len =
 * potongan di bagian itu, from/to = irisan di dalamnya) atau null (pakai jalur 1 MB biasa).
 */
export function smallPiece(parts, start, end, steps = STEPS) {
  let base = 0;
  for (let pi = 0; pi < parts.length; pi++) {
    const size = parts[pi].size;
    if (start < base + size) {
      const a = start - base;
      const b = end - base;
      if (b >= size) return null;
      for (const len of steps) {
        const off = a - (a % len);
        if (b < off + len) return { pi, off, len, from: a - off, to: b - off + 1 };
      }
      return null;
    }
    base += size;
  }
  return null;
}

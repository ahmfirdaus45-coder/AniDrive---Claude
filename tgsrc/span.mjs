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

/** Potongan (offset kelipatan ch) yang termasuk tepi file: dua potongan awal atau potongan terakhir. */
export function isEdge(offset, size, ch) { return offset < 2 * ch || offset >= size - ch; }
/** Offset potongan terakhir file berukuran size. */
export function edgeLast(size, ch) { return Math.max(0, Math.floor((size - 1) / ch) * ch); }

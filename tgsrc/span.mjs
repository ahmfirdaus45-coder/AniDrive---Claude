// Membaca rentang byte dari file yang disimpan sebagai beberapa pesan Telegram (bagian < 2 GB).
// Dipisah dari core.js supaya bisa dites tanpa Telegram (file 4 GB+ disimulasikan).

/**
 * Byte [start, end] inklusif dari gabungan `parts` (urut, masing-masing { size }).
 * getChunk(partIndex, alignedOffset, prio) -> Promise<Uint8Array> potongan `chunk` byte yang diawali
 * di kelipatan `chunk` (syarat upload.getFile Telegram). `prefetch` potongan sesudahnya diminta
 * lebih dulu supaya video tidak tersendat.
 */
export async function readSpan(parts, start, end, getChunk, { prefetch = 2, chunk = 512 * 1024, prio = 1 } = {}) {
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
      const cur = getChunk(pi, aligned, prio);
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
        Promise.resolve(getChunk(q, nx, 2)).catch(() => {});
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

/**
 * Antrean permintaan potongan ke Telegram dengan prioritas: 0 = potongan pertama permintaan baru dari pemutar (awal
 * putar, indeks di ujung file, lompat waktu), 1 = lanjutan aliran yang sedang diputar, 2 = baca-duluan. Paling banyak
 * `max` permintaan berjalan; sisanya menunggu dan yang prioritasnya lebih tinggi dikirim lebih dulu. Dulu semua
 * permintaan langsung dikirim, jadi potongan yang dibutuhkan pemutar antre di belakang 4 MB baca-duluan.
 * add(prio, run) -> job { p }, bump(job, prio) menaikkan prioritas job yang belum jalan, drop(pred) membuang job
 * yang belum jalan (job.onDrop dipanggil langsung, janjinya ditolak dengan e.skipped).
 */
export function makeSched(max = 3) {
  const q = [];
  let active = 0, seq = 0;
  const pump = () => {
    while (active < max && q.length) {
      q.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
      // baca-duluan hanya dikirim kalau tidak ada permintaan lain yang berjalan: permintaan yang sudah terkirim ke
      // Telegram tidak bisa dibatalkan, jadi baca-duluan yang terlanjur jalan ikut memperlambat lompatan berikutnya
      if (q[0].prio >= 2 && active > 0) return;
      const j = q.shift();
      j.started = true;
      active++;
      Promise.resolve().then(j.run).then(j.res, j.rej).finally(() => { active--; pump(); });
    }
  };
  return {
    add(prio, run) {
      const j = { prio, run, seq: ++seq, started: false };
      j.p = new Promise((res, rej) => { j.res = res; j.rej = rej; });
      q.push(j);
      pump();
      return j;
    },
    bump(j, prio) { if (j && !j.started && prio < j.prio) j.prio = prio; },
    drop(pred) {
      for (let i = q.length - 1; i >= 0; i--) {
        if (!pred(q[i])) continue;
        const [j] = q.splice(i, 1);
        j.onDrop?.();
        const e = new Error('dilewati');
        e.skipped = true;
        j.rej(e);
      }
    },
    get active() { return active; },
    get queued() { return q.length; },
  };
}

// AniDrive: baca subtitel teks (ASS/SSA/SRT/WebVTT) yang tertanam di file MKV, langsung dari aliran data video.
// Dipakai service worker (saat video diputar, byte yang lewat diperiksa; tidak ada unduhan tambahan) dan diuji di tests/.
// Hanya blok subtitel yang disimpan; blok video/audio dilewati tanpa disalin.
(function (G) {
  'use strict';
  const CLUSTER = 0x1F43B675, SEGMENT = 0x18538067, EBML = 0x1A45DFA3, INFO = 0x1549A966, TRACKS = 0x1654AE6B;
  // elemen tingkat atas lain yang cukup dilewati
  const TOP_SKIP = new Set([0x114D9B74, 0x1C53BB6B, 0x1043A770, 0x1941A469, 0x1254C367, 0xEC, 0xBF]);
  const MAX_HEAD = 4 << 20; // Info/Tracks lebih besar dari ini dianggap rusak
  const td = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
  const txt = u => td ? td.decode(u) : String.fromCharCode(...u);

  const vlen = b => { for (let i = 0; i < 8; i++) if (b & (0x80 >> i)) return i + 1; return 0; };
  // ID elemen (tanda panjang tetap ikut): [nilai, panjang] | null = kurang data | false = bukan ID sah
  function rdId(u, p) {
    if (p >= u.length) return null;
    const l = vlen(u[p]);
    if (!l || l > 4) return false;
    if (p + l > u.length) return null;
    let v = 0; for (let i = 0; i < l; i++) v = v * 256 + u[p + i];
    return [v, l];
  }
  // ukuran/angka vint (tanda panjang dibuang): [nilai, panjang]; nilai -1 = ukuran tidak diketahui
  function rdVint(u, p) {
    if (p >= u.length) return null;
    const l = vlen(u[p]);
    if (!l) return false;
    if (p + l > u.length) return null;
    let v = u[p] & (0xFF >> l), all = v === (0xFF >> l);
    for (let i = 1; i < l; i++) { v = v * 256 + u[p + i]; if (u[p + i] !== 0xFF) all = false; }
    return [all ? -1 : v, l];
  }
  const uint = u => { let v = 0; for (const b of u) v = v * 256 + b; return v; };
  // anak-anak sebuah elemen yang sudah utuh di memori
  function* kids(u) {
    let p = 0;
    while (p < u.length) {
      const id = rdId(u, p); if (!id) return;
      const sz = rdVint(u, p + id[1]); if (!sz || sz[0] < 0) return;
      const s = p + id[1] + sz[1], e = s + sz[0];
      if (e > u.length) return;
      yield [id[0], u.subarray(s, e)];
      p = e;
    }
  }

  // Pembuka zlib/deflate kecil dan langsung (tidak async). mkvmerge sering menyimpan subtitel teks terkompresi zlib;
  // tanpa ini nama trek terbaca tapi barisnya acak dan tidak tampil.
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const CO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function huff(len) {
    const cnt = new Array(16).fill(0), off = new Array(16).fill(0), sym = [];
    for (const l of len) cnt[l]++;
    cnt[0] = 0;
    for (let i = 1; i < 16; i++) off[i] = off[i - 1] + cnt[i - 1];
    len.forEach((l, i) => { if (l) sym[off[l]++] = i; });
    return { cnt, sym };
  }
  function inflate(u, max) {
    let p = 0, bit = 0, nb = 0, out = new Uint8Array(Math.max(256, u.length * 4)), n = 0;
    // kepala zlib (2 byte) dilewati kalau ada
    if (u.length > 2 && (u[0] & 15) === 8 && (u[0] * 256 + u[1]) % 31 === 0) p = 2;
    const bits = k => { while (nb < k) { if (p >= u.length) throw new Error('habis'); bit |= u[p++] << nb; nb += 8; } const v = bit & ((1 << k) - 1); bit >>>= k; nb -= k; return v; };
    const put = b => { if (n >= max) throw new Error('besar'); if (n === out.length) { const m = new Uint8Array(n * 2); m.set(out); out = m; } out[n++] = b; };
    const dec = h => { let c = 0, f = 0, i = 0; for (let l = 1; l < 16; l++) { c |= bits(1); const k = h.cnt[l]; if (c - k < f) return h.sym[i + c - f]; i += k; f = (f + k) << 1; c <<= 1; } throw new Error('kode'); };
    let last = 0;
    while (!last) {
      last = bits(1); const t = bits(2);
      if (t === 0) {
        bit = 0; nb = 0; const l = u[p] | u[p + 1] << 8; p += 4;
        if (!(p + l <= u.length)) throw new Error('habis');
        for (let i = 0; i < l; i++) put(u[p++]);
        continue;
      }
      if (t === 3) throw new Error('blok');
      let lh, dh;
      if (t === 1) {
        const a = []; for (let i = 0; i < 288; i++) a.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
        lh = huff(a); dh = huff(new Array(30).fill(5));
      } else {
        const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, c = new Array(19).fill(0), a = [];
        for (let i = 0; i < hc; i++) c[CO[i]] = bits(3);
        const ch = huff(c);
        while (a.length < hl + hd) {
          const y = dec(ch);
          if (y < 16) { a.push(y); continue; }
          const v = y === 16 ? a[a.length - 1] : 0; let r = y === 16 ? 3 + bits(2) : y === 17 ? 3 + bits(3) : 11 + bits(7);
          while (r--) a.push(v || 0);
        }
        lh = huff(a.slice(0, hl)); dh = huff(a.slice(hl, hl + hd));
      }
      for (;;) {
        const y = dec(lh);
        if (y < 256) { put(y); continue; }
        if (y === 256) break;
        if (y > 285) throw new Error('panjang');
        let l = LB[y - 257] + bits(LX[y - 257]); const d = dec(dh); if (d > 29) throw new Error('jarak');
        const from = DB[d] + bits(DX[d]); if (from > n) throw new Error('jarak');
        while (l--) put(out[n - from]);
      }
    }
    return out.subarray(0, n);
  }
  // cara simpan isi trek (ContentEncodings): { a: 0 zlib | 3 awalan dibuang, s: cakupan bit (1 blok, 2 CodecPrivate), h: awalan }
  function parseEnc(u) {
    const out = [];
    for (const [id, e] of kids(u)) {
      if (id !== 0x6240) continue;
      const z = { a: 0, s: 1, h: [], o: 0 };
      for (const [k, d] of kids(e)) {
        if (k === 0x5031) z.o = uint(d);
        else if (k === 0x5032) z.s = uint(d);
        else if (k === 0x5033 && uint(d) !== 0) z.a = -1; // terenkripsi
        else if (k === 0x5034 && z.a >= 0) for (const [q, v] of kids(d)) { if (q === 0x4254) z.a = uint(v); else if (q === 0x4255) z.h = Array.from(v); }
      }
      out.push(z);
    }
    return out.sort((a, b) => b.o - a.o);
  }
  function unpack(u, z, scope) {
    for (const x of z || []) {
      if (!(x.s & scope)) continue;
      if (x.a === 0) u = inflate(u, MAX_HEAD);
      else if (x.a === 3) { const m = new Uint8Array(x.h.length + u.length); m.set(x.h); m.set(u, x.h.length); u = m; }
    }
    return u;
  }

  function parseInfo(u) { for (const [id, d] of kids(u)) if (id === 0x2AD7B1) return uint(d) || 1e6; return 1e6; }
  // daftar trek subtitel. c = codec, t = 'ass' | 'srt' | 'vtt' | 'img' (gambar, belum bisa ditampilkan)
  function parseTracks(u) {
    const out = [];
    for (const [id, e] of kids(u)) {
      if (id !== 0xAE) continue;
      const t = { n: 0, type: 0, c: '', p: '', l: '', nm: '', df: 1, fo: 0 };
      let priv = null, z = [];
      for (const [k, d] of kids(e)) {
        if (k === 0xD7) t.n = uint(d);
        else if (k === 0x83) t.type = uint(d);
        else if (k === 0x86) t.c = txt(d).replace(/\0+$/, '');
        else if (k === 0x63A2) priv = d;
        else if (k === 0x6D80) z = parseEnc(d);
        else if (k === 0x22B59C) t.l = t.l || txt(d).replace(/\0+$/, '');
        else if (k === 0x22B59D) t.l = txt(d).replace(/\0+$/, '');
        else if (k === 0x536E) t.nm = txt(d).replace(/\0+$/, '');
        else if (k === 0x88) t.df = uint(d);
        else if (k === 0x55AA) t.fo = uint(d);
      }
      if (t.type !== 0x11 || !t.n) continue;
      const c = t.c.toUpperCase();
      t.t = /^S_TEXT\/(ASS|SSA)$|^S_(ASS|SSA)$/.test(c) ? 'ass' : /^S_TEXT\/UTF8$|^S_TEXT\/ASCII$/.test(c) ? 'srt' : /^S_TEXT\/WEBVTT$|^D_WEBVTT/.test(c) ? 'vtt' : 'img';
      if (z.some(x => x.a !== 0 && x.a !== 3)) t.t = 'img'; // terenkripsi atau kompresi langka: tidak bisa dibuka
      if (z.length) t.z = z;
      if (priv && t.t !== 'img') { try { t.p = txt(unpack(priv, z, 2)); } catch (e) { t.p = ''; } }
      delete t.type;
      out.push(t);
    }
    return out;
  }

  // Pemindai bertahap. opt: { start: posisi byte awal di file, meta: {sc, tr}, onHead(meta), onEv([...]) }
  // Kalau mulai di tengah file (lompat/seek), pemindai mencari awal Cluster berikutnya dulu.
  // nomor trek teks -> cara simpan isinya
  const wantOf = m => new Map(m ? m.tr.filter(x => x.t !== 'img').map(x => [x.n, x.z || null]) : []);
  function Scan(opt) {
    this.o = opt || {};
    this.meta = this.o.meta || null;
    this.want = wantOf(this.meta);
    this.buf = new Uint8Array(0); this.pos = this.o.start || 0; this.skip = 0;
    this.mode = this.pos === 0 ? 'top' : 'sync'; this.sc = this.meta ? this.meta.sc : 1e6; this.tr = null;
    this.cl = null; this.bg = null; this.ev = []; this.dead = false; this.first = this.pos === 0;
  }
  Scan.prototype.push = function (chunk) {
    if (this.dead || !chunk || !chunk.length) return;
    let u = chunk;
    if (this.skip) { const n = Math.min(this.skip, u.length); this.skip -= n; this.pos += n; u = u.subarray(n); if (!u.length) return; }
    if (this.buf.length) { const m = new Uint8Array(this.buf.length + u.length); m.set(this.buf); m.set(u, this.buf.length); u = m; }
    this.buf = u;
    try { while (!this.dead && this.buf.length && !this.skip && this.step()); } catch (e) { this.mode = 'sync'; }
    if (this.skip && this.buf.length) { const n = Math.min(this.skip, this.buf.length); this.skip -= n; this.drop(n); }
    // baris terakhir di potongan ini langsung dikirim, tidak menunggu byte berikutnya
    if (this.bg && this.bg.b && !this.skip && this.pos >= this.bg.end) this.endGroup();
    if (this.buf.length > MAX_HEAD + 64) { this.mode = 'sync'; this.drop(this.buf.length - 3); }
    if (this.ev.length && this.o.onEv) { const e = this.ev; this.ev = []; this.o.onEv(e); }
  };
  Scan.prototype.drop = function (n) { this.buf = this.buf.subarray(n); this.pos += n; if (!this.buf.length) this.buf = new Uint8Array(0); };
  // lewati n byte (sebagian mungkin sudah ada di buffer)
  Scan.prototype.pass = function (n) { const k = Math.min(n, this.buf.length); this.drop(k); this.skip = n - k; return true; };
  Scan.prototype.head = function () { // [id, ukuran, panjang header] | null (kurang data) | false (rusak)
    const id = rdId(this.buf, 0); if (!id) return id;
    const sz = rdVint(this.buf, id[1]); if (!sz) return sz;
    return [id[0], sz[0], id[1] + sz[1]];
  };
  Scan.prototype.step = function () {
    if (this.mode === 'sync') return this.sync();
    if (this.mode === 'top') return this.top();
    return this.inCluster();
  };
  Scan.prototype.sync = function () {
    const u = this.buf;
    for (let i = 0; i + 4 <= u.length; i++) {
      if (u[i] !== 0x1F || u[i + 1] !== 0x43 || u[i + 2] !== 0xB6 || u[i + 3] !== 0x75) continue;
      const sz = rdVint(u, i + 4); if (sz === null || i + 4 + 8 + 18 > u.length) { this.drop(i); return false; }
      // anak pertama Cluster: Timecode (E7), kadang didahului CRC-32 (BF, biasanya 84 + 4 byte; bawaan ffmpeg/mkvmerge)
      let q = i + 4 + (sz ? sz[1] : 0);
      if (u[q] === 0xBF) { const c = rdVint(u, q + 1); if (c && c[0] >= 0 && c[0] <= 8) q += 1 + c[1] + c[0]; }
      if (q >= u.length) { this.drop(i); return false; }
      if (sz && u[q] === 0xE7) { this.drop(i); this.mode = 'top'; return true; }
    }
    this.drop(Math.max(0, u.length - 15));
    return false;
  };
  Scan.prototype.top = function () {
    const h = this.head(); if (h === null) return false; if (h === false) { this.mode = 'sync'; return true; }
    const [id, sz, hl] = h;
    // file dari awal tapi bukan Matroska/WebM (mis. MP4): berhenti memindai, byte tetap diteruskan apa adanya
    if (this.first) { this.first = false; if (id !== EBML) { this.dead = true; this.buf = new Uint8Array(0); return false; } }
    if (id === SEGMENT) { this.drop(hl); return true; }
    if (id === CLUSTER) { this.drop(hl); this.cl = { tc: 0, end: sz < 0 ? Infinity : this.pos + sz }; this.mode = 'cl'; return true; }
    if (id === INFO || id === TRACKS) {
      if (sz < 0 || sz > MAX_HEAD) { this.mode = 'sync'; return true; }
      if (this.buf.length < hl + sz) return false;
      const d = this.buf.subarray(hl, hl + sz);
      if (id === INFO) this.sc = parseInfo(d);
      else this.tr = parseTracks(d);
      this.drop(hl + sz);
      if (id === TRACKS && !this.meta) {
        this.meta = { sc: this.sc, tr: this.tr };
        this.want = wantOf(this.meta);
        if (this.o.onHead) this.o.onHead(this.meta);
      } else if (this.meta && id === INFO) this.meta.sc = this.sc;
      return true;
    }
    if (id === EBML || TOP_SKIP.has(id)) { if (sz < 0) { this.mode = 'sync'; return true; } this.drop(hl); return this.pass(sz); }
    this.mode = 'sync'; return true;
  };
  Scan.prototype.inCluster = function () {
    const cl = this.cl;
    if (this.bg && this.pos >= this.bg.end) { this.endGroup(); return true; }
    if (!this.bg && this.pos >= cl.end) { this.cl = null; this.mode = 'top'; return true; }
    const h = this.head(); if (h === null) return false; if (h === false) { this.bg = null; this.mode = 'sync'; return true; }
    const [id, sz, hl] = h;
    if (id === CLUSTER || id === 0x1C53BB6B || id === 0x1254C367 || id === SEGMENT) { this.bg = null; this.cl = null; this.mode = 'top'; return true; }
    const lim = this.bg ? this.bg.end : cl.end;
    if (sz < 0 || this.pos + hl + sz > lim) { this.bg = null; this.cl = null; this.mode = 'sync'; return true; }
    if (!this.bg && id === 0xE7) { if (this.buf.length < hl + sz) return false; cl.tc = uint(this.buf.subarray(hl, hl + sz)); this.drop(hl + sz); return true; }
    if (!this.bg && id === 0xA0) { this.drop(hl); this.bg = { end: this.pos + sz, b: null, d: null }; return true; }
    if (this.bg && id === 0x9B) { if (this.buf.length < hl + sz) return false; this.bg.d = uint(this.buf.subarray(hl, hl + sz)); this.drop(hl + sz); return true; }
    if ((!this.bg && id === 0xA3) || (this.bg && id === 0xA1)) {
      const tn = rdVint(this.buf, hl);
      if (tn === null) return false;
      if (!tn || !this.want.has(tn[0])) { this.drop(hl); return this.pass(sz); }
      if (this.buf.length < hl + sz) return false;
      const b = this.buf.subarray(hl + tn[1], hl + sz);
      const blk = { n: tn[0], r: (b[0] << 8 | b[1]) << 16 >> 16, x: '' };
      try { blk.x = txt(unpack(b.subarray(3), this.want.get(tn[0]), 1)); } catch (e) {} // satu baris rusak tidak menghentikan yang lain
      this.drop(hl + sz);
      if (this.bg) this.bg.b = blk; else this.emit(blk, null);
      return true;
    }
    this.drop(hl); return this.pass(sz);
  };
  Scan.prototype.endGroup = function () { const g = this.bg; this.bg = null; if (g.b) this.emit(g.b, g.d); };
  // waktu dalam milidetik: (timecode cluster + relatif) × skala (ns)
  Scan.prototype.emit = function (b, d) {
    if (!this.cl || !b.x) return;
    const k = this.sc / 1e6;
    this.ev.push({ n: b.n, s: Math.round((this.cl.tc + b.r) * k), d: d == null ? null : Math.round(d * k), x: b.x });
  };

  G.MkvSub = { Scan, inflate, parseTracks, parseInfo, rdVint, rdId };
})(typeof self !== 'undefined' ? self : globalThis);

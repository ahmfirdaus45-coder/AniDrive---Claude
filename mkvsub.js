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

  function parseInfo(u) { for (const [id, d] of kids(u)) if (id === 0x2AD7B1) return uint(d) || 1e6; return 1e6; }
  // daftar trek subtitel. c = codec, t = 'ass' | 'srt' | 'vtt' | 'img' (gambar, belum bisa ditampilkan)
  function parseTracks(u) {
    const out = [];
    for (const [id, e] of kids(u)) {
      if (id !== 0xAE) continue;
      const t = { n: 0, type: 0, c: '', p: '', l: '', nm: '', df: 1, fo: 0 };
      for (const [k, d] of kids(e)) {
        if (k === 0xD7) t.n = uint(d);
        else if (k === 0x83) t.type = uint(d);
        else if (k === 0x86) t.c = txt(d).replace(/\0+$/, '');
        else if (k === 0x63A2) t.p = txt(d);
        else if (k === 0x22B59C) t.l = t.l || txt(d).replace(/\0+$/, '');
        else if (k === 0x22B59D) t.l = txt(d).replace(/\0+$/, '');
        else if (k === 0x536E) t.nm = txt(d).replace(/\0+$/, '');
        else if (k === 0x88) t.df = uint(d);
        else if (k === 0x55AA) t.fo = uint(d);
      }
      if (t.type !== 0x11 || !t.n) continue;
      const c = t.c.toUpperCase();
      t.t = /^S_TEXT\/(ASS|SSA)$|^S_(ASS|SSA)$/.test(c) ? 'ass' : /^S_TEXT\/UTF8$|^S_TEXT\/ASCII$/.test(c) ? 'srt' : /^S_TEXT\/WEBVTT$|^D_WEBVTT/.test(c) ? 'vtt' : 'img';
      if (t.t === 'img') t.p = '';
      delete t.type;
      out.push(t);
    }
    return out;
  }

  // Pemindai bertahap. opt: { start: posisi byte awal di file, meta: {sc, tr}, onHead(meta), onEv([...]) }
  // Kalau mulai di tengah file (lompat/seek), pemindai mencari awal Cluster berikutnya dulu.
  function Scan(opt) {
    this.o = opt || {};
    this.meta = this.o.meta || null;
    this.want = this.meta ? new Set(this.meta.tr.filter(x => x.t !== 'img').map(x => x.n)) : new Set();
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
        this.want = new Set(this.tr.filter(x => x.t !== 'img').map(x => x.n));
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
      const blk = { n: tn[0], r: (b[0] << 8 | b[1]) << 16 >> 16, x: txt(b.subarray(3)) };
      this.drop(hl + sz);
      if (this.bg) this.bg.b = blk; else this.emit(blk, null);
      return true;
    }
    this.drop(hl); return this.pass(sz);
  };
  Scan.prototype.endGroup = function () { const g = this.bg; this.bg = null; if (g.b) this.emit(g.b, g.d); };
  // waktu dalam milidetik: (timecode cluster + relatif) × skala (ns)
  Scan.prototype.emit = function (b, d) {
    if (!this.cl) return;
    const k = this.sc / 1e6;
    this.ev.push({ n: b.n, s: Math.round((this.cl.tc + b.r) * k), d: d == null ? null : Math.round(d * k), x: b.x });
  };

  G.MkvSub = { Scan, parseTracks, parseInfo, rdVint, rdId };
})(typeof self !== 'undefined' ? self : globalThis);

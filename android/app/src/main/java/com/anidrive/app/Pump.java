package com.anidrive.app;

import android.util.Base64;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.util.Arrays;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Aliran byte dari halaman ke aplikasi. Halaman mengambil alamat /drive/... lewat fetch biasa (jadi melewati
 * service worker yang sama dengan pemutar web: Awanku/Telegram atau Google Drive, jalurnya tidak diubah) lalu
 * mengirim potongan (maks. 256 KB): byte langsung kalau WebView mendukung, base64 untuk WebView lama. Keduanya
 * dibongkar di utas pembaca, bukan di utas UI yang menggambar layar. Aplikasi meminta potongan berikutnya hanya kalau antrean longgar,
 * jadi memori tidak penuh walau file-nya besar.
 */
public final class Pump {
    static final byte[] EOF = new byte[0];
    static final int WINDOW = 6;
    private static final AtomicInteger SEQ = new AtomicInteger(1);
    private static final ConcurrentHashMap<Integer, Pump> ALL = new ConcurrentHashMap<>();

    final int id;
    /** byte[] = potongan biner berawalan 4 byte nomor aliran, String = base64, EOF = habis. */
    private final LinkedBlockingQueue<Object> q = new LinkedBlockingQueue<>();
    private final CountDownLatch head = new CountDownLatch(1);
    volatile int status;
    volatile long total = -1;
    volatile String type;
    volatile String err;
    private volatile boolean closed;
    /** diisi mesin Telegram asli (Tg), bukan halaman: tidak ada izin kirim / tutup yang perlu dikabarkan ke halaman */
    private volatile boolean nat;
    private int eaten;
    private static boolean told;

    private Pump() { id = SEQ.getAndIncrement(); }

    /** end = byte terakhir yang diminta (inklusif), -1 = sampai akhir file. */
    static Pump open(String src, long start, long end) { return open(src, start, end, false); }

    /**
     * light = pembaca kecil (thumbnail, pratinjau adegan): mesin Telegram hanya mengunduh rentang yang diminta dengan
     * prioritas rendah, bukan jendela 48 MB di depan seperti pemutar, supaya tidak merebut jatah unduhan video.
     */
    static Pump open(String src, long start, long end, boolean light) {
        Pump p = new Pump();
        ALL.put(p.id, p);
        long[] g = Tg.gOf(src);
        if (g != null) {
            p.nat = true;
            Tg.pump(p, src, g, start, end, light);
            return p;
        }
        jsOpen(p, src, start, end);
        return p;
    }

    /** Mesin Telegram asli gagal sebelum ada data: aliran yang sama dilanjutkan lewat halaman (jalur lama). */
    static void viaPage(Pump p, String src, long start, long end) {
        if (!ALL.containsKey(p.id)) return;
        p.nat = false;
        jsOpen(p, src, start, end, true);
    }

    private static void jsOpen(Pump p, String src, long start, long end) { jsOpen(p, src, start, end, false); }

    /** nt = mesin Telegram asli baru gagal untuk aliran ini: halaman tidak bertanya lagi ke mesin yang sama. */
    private static void jsOpen(Pump p, String src, long start, long end, boolean nt) {
        // halaman belum siap (baru dimulai ulang): langsung gagal supaya dicoba lagi, bukan menunggu sampai batas waktu
        Web.js("window.__aniNat?(__aniNat.open(" + p.id + "," + Web.q(src) + "," + start + "," + end + "," + WINDOW + "," + (Web.biner ? 1 : 0) + "," + (nt ? 1 : 0) + "),1):0",
                v -> { if (!"1".equals(v)) onEnd(p.id, "Halaman AniDrive belum siap"); });
    }

    void awaitHead(long ms) throws IOException {
        try {
            if (!head.await(ms, TimeUnit.MILLISECONDS)) throw new IOException("Tidak ada jawaban dari halaman AniDrive");
        } catch (InterruptedException e) {
            throw new InterruptedIOException();
        }
        if (err != null && status == 0) throw new IOException(err);
    }

    /** Potongan berikutnya, EOF di akhir aliran. */
    byte[] take(long ms) throws IOException {
        Object b;
        try {
            b = q.poll(ms, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            throw new InterruptedIOException();
        }
        if (b == null) throw new IOException("Data video berhenti datang");
        if (b == EOF) {
            q.offer(EOF);
            if (err != null && !err.isEmpty()) throw new IOException(err);
            return EOF;
        }
        // izin kirim digabung per dua potongan: separuh lebih sedikit panggilan ke halaman
        if (b instanceof Raw) return ((Raw) b).b;
        if (!closed && !nat && ++eaten % 2 == 0) Web.call("more", id + ",2");
        if (b instanceof String) return Base64.decode((String) b, Base64.DEFAULT);
        byte[] raw = (byte[]) b;
        return Arrays.copyOfRange(raw, 4, raw.length);
    }

    void close() {
        if (closed) return;
        closed = true;
        ALL.remove(id);
        if (nat) Tg.closed(id);
        else Web.call("close", String.valueOf(id));
    }

    /**
     * Halaman mati: aliran lewat halaman langsung gagal (lalu dicoba lagi), tidak menggantung sampai batas waktu. Aliran dari
     * mesin Telegram asli tidak butuh halaman, jadi dibiarkan: video ExoPlayer tetap jalan selagi tampilan dibuat ulang
     * (dulu ikut diputus, laporan Iyos 27 Des: tampilan dimatikan Android 3x lalu video berhenti di "memuat").
     */
    static void failAll(String why) {
        for (Pump p : new java.util.ArrayList<>(ALL.values())) if (!p.nat) onEnd(p.id, why);
    }

    // ----- dari halaman (utas UI) -----
    static void onHead(int id, int st, long total, String type) {
        Pump p = ALL.get(id);
        if (p == null) return;
        p.status = st;
        p.total = total;
        p.type = type == null || type.isEmpty() ? null : type;
        p.head.countDown();
    }

    static void onData(int id, String b64) {
        Pump p = ALL.get(id);
        if (p == null) return;
        p.q.offer(b64);
    }

    private static final class Raw { final byte[] b; Raw(byte[] b) { this.b = b; } }

    /** Potongan dari mesin Telegram asli (tanpa awalan nomor aliran). */
    static void offerRaw(int id, byte[] b) {
        Pump p = ALL.get(id);
        if (p != null && b.length > 0) p.q.offer(new Raw(b));
    }

    static boolean alive(int id) { return ALL.containsKey(id); }

    /** Berapa potongan menunggu dibaca (mesin asli menahan diri kalau pemutar belum butuh). */
    static int backlog(int id) {
        Pump p = ALL.get(id);
        return p == null ? 0 : p.q.size();
    }

    /** Potongan biner: 4 byte pertama nomor aliran (little endian), sisanya isi. */
    static void onBytes(byte[] b) {
        if (b == null || b.length <= 4) return;
        Pump p = ALL.get((b[0] & 255) | (b[1] & 255) << 8 | (b[2] & 255) << 16 | (b[3] & 255) << 24);
        if (p == null) return;
        if (!told) { told = true; android.util.Log.i(Web.TAG, "jalur biner dipakai"); }
        p.q.offer(b);
    }

    static void onEnd(int id, String err) {
        Pump p = ALL.remove(id);
        if (p == null) return;
        p.err = err == null ? "" : err;
        p.q.offer(EOF);
        p.head.countDown();
    }

    /** Ukuran & jenis file (meminta 1 byte pertama). */
    static Pump head(String src, long timeoutMs) throws IOException {
        Pump p = open(src, 0, 0);
        try {
            p.awaitHead(timeoutMs);
            if (p.status >= 400) throw new IOException("HTTP " + p.status);
            return p;
        } finally {
            p.close();
        }
    }

    /** Baca rentang [start, end] sampai habis (untuk blok kecil, misalnya thumbnail). */
    static byte[] readRange(String src, long start, long end, long timeoutMs) throws IOException {
        return readRange(src, start, end, timeoutMs, false);
    }

    static byte[] readRange(String src, long start, long end, long timeoutMs, boolean light) throws IOException {
        Pump p = open(src, start, end, light);
        try {
            p.awaitHead(timeoutMs);
            if (p.status >= 400) throw new IOException("HTTP " + p.status);
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream((int) Math.max(0, Math.min(end - start + 1, 8 << 20)));
            while (true) {
                byte[] b = p.take(timeoutMs);
                if (b == EOF) break;
                out.write(b, 0, b.length);
            }
            return out.toByteArray();
        } finally {
            p.close();
        }
    }
}

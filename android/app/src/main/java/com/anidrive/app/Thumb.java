package com.anidrive.app;

import android.graphics.Bitmap;
import android.media.MediaDataSource;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Thumbnail episode dibuat di aplikasi (MediaMetadataRetriever), bukan dengan elemen video di halaman.
 * Jadi tetap jalan saat AniDrive tertutup/di latar, dan bisa untuk codec yang tidak didukung browser.
 * Hasil (JPEG base64) dikirim balik ke halaman, yang menyimpannya ke Awanku Drive / Google Drive seperti biasa.
 */
final class Thumb {
    private static final ExecutorService EX = Executors.newSingleThreadExecutor();
    private Thumb() {}

    static void grab(int cb, String src, double at) {
        EX.execute(() -> {
            JSONObject r = new JSONObject();
            MediaMetadataRetriever mmr = new MediaMetadataRetriever();
            Src ds = null;
            try {
                ds = new Src(src);
                mmr.setDataSource(ds);
                long durMs = parse(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
                if (durMs <= 0) throw new IOException("durasi tidak terbaca");
                double[] fr = {at, 0.45, 0.6};
                Bitmap best = null;
                for (int k = 0; k < fr.length; k++) {
                    long us = (long) (durMs * fr[k]) * 1000L;
                    Bitmap b = frame(mmr, us);
                    if (b == null) continue;
                    if (best != null) best.recycle();
                    best = b;
                    if (bright(b) >= 14) break; // layar hitam: coba posisi lain
                }
                if (best == null) throw new IOException("frame tidak terbaca");
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                best.compress(Bitmap.CompressFormat.JPEG, 74, o);
                r.put("ok", 1).put("w", best.getWidth()).put("h", best.getHeight())
                        .put("b64", Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP));
                best.recycle();
            } catch (Throwable e) {
                Log.w(Web.TAG, "thumbnail gagal: " + src, e);
                try { r.put("ok", 0).put("err", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
            } finally {
                try { mmr.release(); } catch (Exception ignored) {}
                if (ds != null) ds.close();
            }
            Web.cb(cb, r);
        });
    }

    private static long parse(String s) {
        try { return Long.parseLong(s); } catch (Exception e) { return 0; }
    }

    private static Bitmap frame(MediaMetadataRetriever m, long us) {
        try {
            Bitmap b;
            if (Build.VERSION.SDK_INT >= 27) b = m.getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 480, 480);
            else b = m.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (b == null) return null;
            if (b.getWidth() != 480) {
                int h = Math.max(1, Math.round(480f * b.getHeight() / b.getWidth()));
                Bitmap s = Bitmap.createScaledBitmap(b, 480, h, true);
                if (s != b) b.recycle();
                b = s;
            }
            return b;
        } catch (Exception e) {
            return null;
        }
    }

    private static int bright(Bitmap b) {
        long sum = 0;
        int n = 0;
        for (int y = 0; y < b.getHeight(); y += 8)
            for (int x = 0; x < b.getWidth(); x += 8) {
                int c = b.getPixel(x, y);
                sum += ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
                n++;
            }
        return n == 0 ? 0 : (int) (sum / n / 3);
    }

    /** Sumber acak-baca lewat Pump, per blok 1 MB (disimpan sementara beberapa blok terakhir). */
    static final class Src extends MediaDataSource {
        static final int BLK = 1 << 20;
        final String src;
        long size = -1;
        /** batas waktu baca; Peek (retriever yang dipakai lama) memajukannya tiap permintaan */
        volatile long deadline = System.currentTimeMillis() + 120_000;
        final Map<Long, byte[]> cache = new LinkedHashMap<Long, byte[]>(8, 0.75f, true) {
            @Override protected boolean removeEldestEntry(Map.Entry<Long, byte[]> e) { return size() > 8; }
        };

        Src(String src) { this.src = src; }

        private byte[] block(long i) throws IOException {
            byte[] b = cache.get(i);
            if (b != null) return b;
            if (System.currentTimeMillis() > deadline) throw new IOException("waktu habis");
            long a = i * BLK, e = a + BLK - 1;
            if (size >= 0) e = Math.min(e, size - 1);
            b = Pump.readRange(src, a, e, 60_000, true);
            cache.put(i, b);
            return b;
        }

        @Override
        public synchronized int readAt(long pos, byte[] buf, int off, int len) throws IOException {
            if (len == 0) return 0;
            long sz = getSize();
            if (pos >= sz) return -1;
            int done = 0;
            while (done < len && pos < sz) {
                long bi = pos / BLK;
                byte[] b = block(bi);
                int o = (int) (pos - bi * BLK);
                if (o >= b.length) break;
                int n = Math.min(len - done, b.length - o);
                System.arraycopy(b, o, buf, off + done, n);
                done += n;
                pos += n;
            }
            return done == 0 ? -1 : done;
        }

        @Override
        public synchronized long getSize() throws IOException {
            if (size >= 0) return size;
            Pump p = Pump.open(src, 0, BLK - 1, true);
            try {
                p.awaitHead(60_000);
                if (p.status >= 400) throw new IOException("HTTP " + p.status);
                size = p.total;
                if (size < 0) throw new IOException("ukuran file tidak diketahui");
                // blok pertama sekalian dipakai
                ByteArrayOutputStream o = new ByteArrayOutputStream(BLK);
                while (true) {
                    byte[] b = p.take(60_000);
                    if (b == Pump.EOF) break;
                    o.write(b, 0, b.length);
                }
                cache.put(0L, o.toByteArray());
            } finally {
                p.close();
            }
            return size;
        }

        @Override
        public void close() { cache.clear(); }
    }
}

package com.anidrive.app;

import android.graphics.Bitmap;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Pratinjau gambar adegan saat bilah waktu digeser (ala YouTube/Netflix). Satu MediaMetadataRetriever dibiarkan terbuka
 * untuk episode yang sedang diputar (kepala & indeks video cukup dibaca sekali), bytenya lewat Pump: mesin Telegram asli
 * kalau siap (bagian yang sudah diambil tersimpan di cache HP), selain itu jalur halaman. Hanya permintaan terbaru yang
 * dikerjakan; yang tertinggal dijawab skip supaya halaman langsung minta posisi terakhir.
 */
final class Peek {
    private static final ExecutorService EX = Executors.newSingleThreadExecutor();
    private static final AtomicInteger SEQ = new AtomicInteger();
    private static String cur;
    private static MediaMetadataRetriever mmr;
    private static Thumb.Src ds;
    private Peek() {}

    static void ask(int cb, String src, double at) {
        final int n = SEQ.incrementAndGet();
        EX.execute(() -> {
            JSONObject r = new JSONObject();
            try {
                if (SEQ.get() != n) { r.put("ok", 0).put("skip", 1); Web.cb(cb, r); return; }
                open(src);
                ds.deadline = System.currentTimeMillis() + 20_000;
                long us = (long) (Math.max(0, at) * 1_000_000L);
                Bitmap b = Build.VERSION.SDK_INT >= 27
                        ? mmr.getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 320, 320)
                        : mmr.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                if (b == null) throw new java.io.IOException("frame tidak terbaca");
                if (b.getWidth() > 320) {
                    Bitmap s = Bitmap.createScaledBitmap(b, 320, Math.max(1, Math.round(320f * b.getHeight() / b.getWidth())), true);
                    if (s != b) b.recycle();
                    b = s;
                }
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                b.compress(Bitmap.CompressFormat.JPEG, 70, o);
                r.put("ok", 1).put("at", at).put("w", b.getWidth()).put("h", b.getHeight())
                        .put("b64", Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP));
                b.recycle();
            } catch (Throwable e) {
                Log.w(Web.TAG, "pratinjau adegan gagal", e);
                try { r.put("ok", 0).put("err", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
                if (!(e instanceof OutOfMemoryError)) release();
            }
            Web.cb(cb, r);
        });
    }

    /** Pemutar ditutup / ganti episode: retriever dilepas. */
    static void close() { SEQ.incrementAndGet(); EX.execute(Peek::release); }

    private static void open(String src) throws Exception {
        if (src.equals(cur) && mmr != null) return;
        release();
        ds = new Thumb.Src(src);
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        m.setDataSource(ds);
        mmr = m;
        cur = src;
    }

    private static void release() {
        try { if (mmr != null) mmr.release(); } catch (Exception ignored) {}
        if (ds != null) ds.close();
        mmr = null; ds = null; cur = null;
    }
}

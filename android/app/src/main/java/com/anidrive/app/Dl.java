package com.anidrive.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Tombol Download di halaman (episode Awanku/Drive): file diambil lewat jalur yang sama dengan pemutar
 * (Pump -> service worker) lalu disimpan ke folder Download HP. Tetap jalan walau AniDrive ditutup.
 */
final class Dl {
    private static final ExecutorService EX = Executors.newFixedThreadPool(2);
    private static final AtomicInteger N = new AtomicInteger();
    private Dl() {}

    static void start(String src, String name) {
        Context c = Web.ctx != null ? Web.ctx.getApplicationContext() : null;
        if (c == null) return;
        String nm = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        String key = "dl:" + N.incrementAndGet();
        Web.main.post(() -> {
            Toast.makeText(c, "Mengunduh " + nm, Toast.LENGTH_SHORT).show();
            BgService.set(key, true, "Mengunduh " + nm);
        });
        EX.execute(() -> {
            boolean ok = false;
            Uri item = null;
            File legacy = null;
            ContentResolver cr = c.getContentResolver();
            try {
                OutputStream out;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, nm);
                    v.put(MediaStore.Downloads.IS_PENDING, 1);
                    item = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (item == null) throw new Exception("folder Download tidak bisa ditulis");
                    out = cr.openOutputStream(item);
                } else {
                    File dir = c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    legacy = new File(dir, nm);
                    out = new FileOutputStream(legacy);
                }
                Pump p = Pump.open(src, 0, -1);
                try (OutputStream o = out) {
                    p.awaitHead(90_000);
                    if (p.status >= 400) throw new Exception("HTTP " + p.status);
                    long total = p.total, got = 0;
                    int last = -1;
                    while (true) {
                        byte[] b = p.take(120_000);
                        if (b == Pump.EOF) break;
                        o.write(b, 0, b.length);
                        got += b.length;
                        int pct = total > 0 ? (int) (got * 100 / total) : -1;
                        if (pct != last) {
                            last = pct;
                            final String t = "Mengunduh " + nm + (pct >= 0 ? " " + pct + "%" : "");
                            Web.main.post(() -> BgService.set(key, true, t));
                        }
                    }
                    if (total > 0 && got < total) throw new Exception("unduhan terputus");
                } finally {
                    p.close();
                }
                if (item != null) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.IS_PENDING, 0);
                    cr.update(item, v, null, null);
                }
                ok = true;
            } catch (Exception e) {
                Log.w(Web.TAG, "unduhan gagal: " + nm, e);
                if (item != null) try { cr.delete(item, null, null); } catch (Exception ignored) {}
                if (legacy != null) //noinspection ResultOfMethodCallIgnored
                    legacy.delete();
            }
            final boolean fin = ok;
            Web.main.post(() -> {
                BgService.set(key, false, null);
                Toast.makeText(c, fin ? nm + " tersimpan di folder Download" : "Unduhan " + nm + " gagal", Toast.LENGTH_LONG).show();
            });
        });
    }
}

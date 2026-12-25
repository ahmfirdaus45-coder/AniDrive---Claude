package com.anidrive.app;

import android.app.ActivityManager;
import android.app.Application;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.os.Build;
import android.util.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Mencatat kenapa aplikasi terakhir berhenti sendiri, supaya ikut di "Laporkan bug". Isinya hanya jejak kode dan
 * alasan dari Android: tidak ada akun, kunci, atau judul yang ditonton.
 */
public class App extends Application {
    private static final int MAX = 5000;

    @Override
    public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler old = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            note(this, "Berhenti mendadak di " + t.getName() + "\n" + Log.getStackTraceString(e));
            if (old != null) old.uncaughtException(t, e);
        });
        // mesin Telegram asli dinyalakan bersama aplikasi (kalau sudah pernah tersambung)
        try { Tg.init(this); } catch (Throwable e) { Log.e("AniTg", "mesin gagal mulai", e); note(this, "Mesin Telegram gagal mulai: " + e); }
    }

    private static File file(Context c) { return new File(c.getFilesDir(), "catatan-mati.txt"); }

    private static String when(long t) { return new SimpleDateFormat("d/M HH.mm", Locale.ROOT).format(new Date(t)); }

    /** Memori HP dan aplikasi ini (proses utama, tanpa mesin tampilan) untuk laporan bug. */
    static org.json.JSONObject mem(Context c) {
        org.json.JSONObject o = new org.json.JSONObject();
        try {
            android.app.ActivityManager am = (android.app.ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
            android.app.ActivityManager.MemoryInfo mi = new android.app.ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            android.os.Debug.MemoryInfo dm = new android.os.Debug.MemoryInfo();
            android.os.Debug.getMemoryInfo(dm);
            o.put("ok", true).put("avail", mi.availMem).put("total", mi.totalMem).put("low", mi.lowMemory)
                .put("pss", dm.getTotalPss() * 1024L).put("big", am.getLargeMemoryClass());
        } catch (Exception e) { try { o.put("ok", false); } catch (Exception ignored) {} }
        return o;
    }

    /** Catatan terbaru di atas, dibatasi panjangnya. */
    static synchronized void note(Context c, String s) {
        try {
            String all = when(System.currentTimeMillis()) + " (" + BuildConfig.VERSION_NAME + ") " + s.trim() + "\n" + read(c);
            try (FileOutputStream o = new FileOutputStream(file(c))) {
                o.write(all.substring(0, Math.min(MAX, all.length())).getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private static String read(Context c) {
        try (FileInputStream i = new FileInputStream(file(c))) {
            byte[] b = new byte[MAX * 4];
            int n = i.read(b);
            return n > 0 ? new String(b, 0, n, StandardCharsets.UTF_8) : "";
        } catch (Exception e) { return ""; }
    }

    /** Untuk laporan bug: catatan sendiri + alasan berhenti menurut Android (memori habis, macet, galat kode asli). */
    static String report(Context c) {
        StringBuilder s = new StringBuilder();
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                int n = 0;
                for (ApplicationExitInfo x : c.getSystemService(ActivityManager.class).getHistoricalProcessExitReasons(null, 0, 12)) {
                    String r = why(x.getReason());
                    if (r == null || n++ >= 4) continue;
                    s.append(when(x.getTimestamp())).append(" Android: ").append(r).append(", memori ").append(x.getPss() / 1024).append(" MB\n");
                }
            } catch (Exception ignored) {}
        }
        return (s + read(c)).trim();
    }

    private static String why(int r) {
        switch (r) {
            case ApplicationExitInfo.REASON_CRASH: return "galat aplikasi";
            case ApplicationExitInfo.REASON_CRASH_NATIVE: return "galat kode asli";
            case ApplicationExitInfo.REASON_ANR: return "macet, tidak merespons";
            case ApplicationExitInfo.REASON_LOW_MEMORY: return "memori HP habis";
            case ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE: return "terlalu banyak memakai daya";
            case ApplicationExitInfo.REASON_INITIALIZATION_FAILURE: return "gagal mulai";
            default: return null;
        }
    }
}

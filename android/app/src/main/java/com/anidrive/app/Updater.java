package com.anidrive.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Cek & pasang versi baru dari rilis GitHub (github.com/ahmfirdaus45-coder/AniDrive---Claude/releases).
 * APK yang diunduh dicek dulu: nama paket sama, versi lebih baru, dan ditandatangani kunci yang sama
 * dengan aplikasi yang terpasang. Kalau tidak, tidak dipasang.
 */
final class Updater {
    static final String API = "https://api.github.com/repos/ahmfirdaus45-coder/AniDrive---Claude/releases/latest";
    static volatile String apkUrl;
    static volatile String latest;
    static volatile boolean busy;
    private Updater() {}

    static int[] ver(String s) {
        String[] p = s.replaceAll("^[^0-9]*", "").split("[^0-9]+");
        int[] r = new int[3];
        for (int i = 0; i < 3 && i < p.length; i++) {
            try { r[i] = Integer.parseInt(p[i]); } catch (Exception ignored) {}
        }
        return r;
    }

    static boolean newer(String a, String b) {
        int[] x = ver(a), y = ver(b);
        for (int i = 0; i < 3; i++) if (x[i] != y[i]) return x[i] > y[i];
        return false;
    }

    private static HttpURLConnection conn(String u) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", "AniDrive-App/" + BuildConfig.VERSION_NAME);
        return c;
    }

    static void check(int cb) {
        new Thread(() -> {
            JSONObject r = new JSONObject();
            try {
                HttpURLConnection c = conn(API);
                c.setRequestProperty("Accept", "application/vnd.github+json");
                int st = c.getResponseCode();
                if (st == 404) throw new IOException("Belum ada rilis");
                if (st != 200) throw new IOException("GitHub menjawab " + st);
                JSONObject j = new JSONObject(read(c.getInputStream()));
                String tag = j.optString("tag_name");
                String url = null;
                long size = 0;
                JSONArray as = j.optJSONArray("assets");
                for (int i = 0; as != null && i < as.length(); i++) {
                    JSONObject a = as.getJSONObject(i);
                    if (a.optString("name").toLowerCase().endsWith(".apk")) {
                        url = a.optString("browser_download_url");
                        size = a.optLong("size");
                        break;
                    }
                }
                boolean nw = url != null && newer(tag, BuildConfig.VERSION_NAME);
                apkUrl = nw ? url : null;
                latest = tag.replaceAll("^v", "");
                String notes = j.optString("body");
                if (notes.length() > 600) notes = notes.substring(0, 600) + "…";
                r.put("ok", 1).put("cur", BuildConfig.VERSION_NAME).put("latest", latest).put("newer", nw)
                        .put("size", size).put("notes", notes);
            } catch (Exception e) {
                put(r, "ok", 0);
                put(r, "err", String.valueOf(e.getMessage()));
            }
            Web.cb(cb, r);
        }).start();
    }

    static void install(int cb) {
        MainActivity a = Web.act;
        if (a == null) return;
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            // izin "Pasang aplikasi tak dikenal" untuk AniDrive: Android sendiri yang menanyakan
            try {
                a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            } catch (Exception ignored) {}
            Web.cb(cb, obj("ok", 0, "need", "perm"));
            return;
        }
        if (apkUrl == null) { Web.cb(cb, obj("ok", 0, "err", "Cek update dulu")); return; }
        if (busy) return;
        busy = true;
        Context app = a.getApplicationContext();
        String url = apkUrl;
        new Thread(() -> {
            File f = new File(app.getCacheDir(), "update.apk");
            try {
                HttpURLConnection c = conn(url);
                c.setReadTimeout(60000);
                if (c.getResponseCode() != 200) throw new IOException("Unduhan gagal (" + c.getResponseCode() + ")");
                long len = c.getContentLengthLong(), got = 0;
                int lastPct = -1;
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        got += n;
                        int pct = len > 0 ? (int) (got * 100 / len) : -1;
                        if (pct != lastPct && pct % 5 == 0) { lastPct = pct; Web.cb(cb, obj("ok", 1, "pct", pct)); }
                    }
                }
                verify(app, f);
                commit(app, f);
                Web.cb(cb, obj("ok", 1, "pct", 100, "installing", true));
            } catch (Exception e) {
                Log.w(Web.TAG, "update gagal", e);
                Web.cb(cb, obj("ok", 0, "err", String.valueOf(e.getMessage())));
            } finally {
                busy = false;
            }
        }).start();
    }

    @SuppressWarnings("deprecation")
    private static void verify(Context c, File f) throws IOException {
        PackageManager pm = c.getPackageManager();
        int fl = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES : PackageManager.GET_SIGNATURES;
        PackageInfo nw = pm.getPackageArchiveInfo(f.getPath(), fl);
        if (nw == null) throw new IOException("File update rusak");
        if (!c.getPackageName().equals(nw.packageName)) throw new IOException("File update bukan AniDrive");
        PackageInfo cur;
        try { cur = pm.getPackageInfo(c.getPackageName(), fl); } catch (PackageManager.NameNotFoundException e) { throw new IOException(e); }
        long vn = Build.VERSION.SDK_INT >= 28 ? nw.getLongVersionCode() : nw.versionCode;
        if (vn <= BuildConfig.VERSION_CODE) throw new IOException("Versi di GitHub tidak lebih baru");
        java.util.Set<String> a = sigs(cur), b = sigs(nw);
        // dulu: Arrays.equals pada byte[][] membandingkan alamat array, bukan isinya, jadi selalu "berbeda"
        if (b.isEmpty() || !a.equals(b)) throw new IOException("Tanda tangan APK berbeda, update dibatalkan");
    }

    /** Sidik SHA-256 sertifikat penandatangan (isi sertifikat, bukan alamat array). */
    @SuppressWarnings("deprecation")
    static java.util.Set<String> sigs(PackageInfo p) {
        Signature[] s = null;
        if (Build.VERSION.SDK_INT >= 28 && p.signingInfo != null)
            s = p.signingInfo.hasMultipleSigners() ? p.signingInfo.getApkContentsSigners() : p.signingInfo.getSigningCertificateHistory();
        if (s == null || s.length == 0) s = p.signatures;
        java.util.Set<String> r = new java.util.TreeSet<>();
        if (s == null) return r;
        for (Signature x : s) r.add(sha256(x.toByteArray()));
        if (Build.VERSION.SDK_INT >= 28 && p.signingInfo != null && !p.signingInfo.hasMultipleSigners()) {
            // kunci sama dengan rotasi: cukup sertifikat terbaru
            Signature[] h = p.signingInfo.getSigningCertificateHistory();
            if (h != null && h.length > 0) { r.clear(); r.add(sha256(h[h.length - 1].toByteArray())); }
        }
        return r;
    }

    static String sha256(byte[] d) {
        try {
            byte[] h = java.security.MessageDigest.getInstance("SHA-256").digest(d);
            StringBuilder sb = new StringBuilder();
            for (byte x : h) sb.append(String.format(java.util.Locale.ROOT, "%02X", x));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private static void commit(Context c, File f) throws IOException {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(c.getPackageName());
        sp.setSize(f.length());
        int id = pi.createSession(sp);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("anidrive.apk", 0, f.length())) {
                byte[] buf = new byte[256 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent i = new Intent(c, Done.class);
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, i, fl).getIntentSender());
        }
    }

    /** Hasil PackageInstaller: minta konfirmasi pengguna (dialog "Update aplikasi ini?" dari Android). */
    public static class Done extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) {
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { c.startActivity(confirm); } catch (Exception e) { Log.w(Web.TAG, "konfirmasi update", e); }
                }
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                Web.call("updFail", Web.q(m == null ? "Pemasangan dibatalkan" : m));
            }
        }
    }

    static String read(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        byte[] b = new byte[8192];
        int n;
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        in.close();
        sb.append(o.toString("UTF-8"));
        return sb.toString();
    }

    static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        for (int i = 0; i + 1 < kv.length; i += 2) put(o, (String) kv[i], kv[i + 1]);
        return o;
    }

    static void put(JSONObject o, String k, Object v) {
        try { o.put(k, v); } catch (Exception ignored) {}
    }
}

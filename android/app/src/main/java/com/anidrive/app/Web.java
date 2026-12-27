package com.anidrive.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.util.Collections;

/**
 * Satu WebView untuk seluruh aplikasi. WebView ini tidak ikut hancur saat layar AniDrive ditutup selama ada
 * kerja di latar (thumbnail, unduhan, audio): BgService menahannya, lalu layar yang dibuka lagi memakai WebView
 * yang sama (tanpa memuat ulang dan tanpa login ulang).
 */
public final class Web {
    static final String TAG = "AniDrive";
    static final String HOST = "layarku-ani-drive.vercel.app";
    static final String ORIGIN = "https://" + HOST;
    static final String HOME = ORIGIN + "/";

    static WebView view;
    static MutableContextWrapper ctx;
    static MainActivity act;
    static Chrome chrome;
    /** cek episode baru di latar sedang jalan (WebView jangan dilepas dulu) */
    static volatile boolean checking;
    /** Halaman boleh mengirim potongan video sebagai byte langsung (WebView 113+), bukan teks base64. */
    static volatile boolean biner;
    /** Jalan balik ke halaman utama untuk byte langsung (jawaban mesin Telegram asli). */
    private static JavaScriptReplyProxy back;
    private static long goneAt;
    private static int gone;
    static final Handler main = new Handler(Looper.getMainLooper());

    private Web() {}

    static boolean ours(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost());
    }

    /** WebView untuk layar ini: dibuat sekali, dipakai ulang kalau masih hidup. */
    static WebView attach(MainActivity a, String url) {
        act = a;
        if (view != null) {
            ctx.setBaseContext(a);
            ViewGroup p = (ViewGroup) view.getParent();
            if (p != null) p.removeView(view);
            if (url != null) view.loadUrl(url);
            return view;
        }
        return create(a, url);
    }

    /** Halaman tanpa layar (cek episode baru saat AniDrive tertutup). */
    static void headless(Context app, String url) {
        if (view == null) create(app, url);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private static WebView create(Context base, String url) {
        ctx = new MutableContextWrapper(base);
        if (BuildConfig.UJI) WebView.setWebContentsDebuggingEnabled(true);
        WebView w = new WebView(ctx);
        view = w;
        w.setBackgroundColor(Color.parseColor("#0F0C14"));
        // tanpa garis gulir di kanan/bawah (menggulir tetap bisa)
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setScrollbarFadingEnabled(true);
        // tanpa kilau tarikan di ujung gulir khas halaman web
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = w.getSettings();
        // huruf ikut setelan HP, tapi dibatasi supaya tata letaknya tidak pecah
        s.setTextZoom(Math.min(115, Math.round(100 * base.getResources().getConfiguration().fontScale)));
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // setOffscreenPreRaster TIDAK dinyalakan (dulu true): mode itu tetap menggambar seluruh tampilan saat WebView di luar
        // layar (aplikasi di latar, pemutar layar penuh lama), jadi mesin tampilan memakai memori lebih besar persis saat
        // Android sedang mencari proses untuk dimatikan ("Mesin tampilan dimatikan Android (memori)" berulang sejak 2.7).
        // Gulir di layar tidak terpengaruh: mode ini hanya berlaku untuk WebView yang tidak terlihat.
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Android TV: halaman memakai navigasi panah remote (kelas html.tv)
        android.app.UiModeManager um = (android.app.UiModeManager) base.getSystemService(Context.UI_MODE_SERVICE);
        boolean tv = um != null && um.getCurrentModeType() == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION;
        s.setUserAgentString(s.getUserAgentString() + " AniDriveApp/" + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")" + (tv ? " AniDriveTV" : ""));
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        if (Build.VERSION.SDK_INT >= 26) w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        // Jembatan ke halaman: hanya untuk halaman AniDrive sendiri (bukan iframe YouTube atau situs lain).
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            biner = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER);
            WebViewCompat.addWebMessageListener(w, "AniNative", Collections.singleton(ORIGIN),
                    (v, msg, origin, isMainFrame, reply) -> {
                        if (!isMainFrame) return;
                        if (v == view) back = reply;
                        if (biner && msg.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) { Pump.onBytes(msg.getArrayBuffer()); return; }
                        String d = msg.getData();
                        if (d != null) Bridge.onMessage(d);
                    });
        } else {
            Log.w(TAG, "WebView terlalu lama: jembatan AniNative tidak tersedia");
        }

        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (ours(u)) return false;
                String sc = u.getScheme();
                if ("about".equals(sc) || "blob".equals(sc) || "data".equals(sc)) return false;
                openOutside(u);
                return true;
            }
            @Override
            public void onPageCommitVisible(WebView v, String url) {
                if (act != null && v == view) act.ready();
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && v == view && act != null) act.failed();
            }
            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                if (r.isForMainFrame() && v == view && act != null && e.getStatusCode() >= 500) act.failed();
            }
            /** Android mematikan mesin tampilan (memori habis) atau mesinnya galat: buat lagi, jangan ikut mati. */
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                boolean crash = Build.VERSION.SDK_INT >= 26 && d.didCrash();
                Log.w(TAG, "mesin tampilan mati, crash=" + crash);
                Context app = v.getContext().getApplicationContext();
                // dicatat juga apakah aplikasi sedang dibuka atau di latar: di latar Android memang membuang tampilan lebih dulu
                android.app.ActivityManager.RunningAppProcessInfo ri = new android.app.ActivityManager.RunningAppProcessInfo();
                android.app.ActivityManager.getMyMemoryState(ri);
                String when = ri.importance <= android.app.ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND ? "saat dibuka" : "saat di latar";
                App.note(app, (crash ? "Mesin tampilan galat, dimulai ulang" : "Mesin tampilan dimatikan Android (memori), dimulai ulang") + " · " + when + (Nv.isPlaying() ? " · video tetap jalan" : ""));
                hideView(v);
                if (v == view) { view = null; ctx = null; chrome = null; back = null; }
                v.destroy();
                Pump.failAll("Tampilan dimulai ulang");
                BgService.drop();
                long now = android.os.SystemClock.elapsedRealtime();
                gone = now - goneAt < 60_000 ? gone + 1 : 1;
                goneAt = now;
                if (act != null) act.rebuild(gone >= 3);
                else if (PlayerActivity.open) headless(app, HOME);
                return true;
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                CookieManager.getInstance().flush();
            }
        });
        w.setWebChromeClient(chrome = new Chrome());
        w.setDownloadListener((dlUrl, ua, cd, mime, len) -> {
            Uri u = Uri.parse(dlUrl);
            // tombol Download (alamat /drive/...) dan file buatan halaman (blob:, misalnya cadangan) disimpan ke folder Download
            if (ours(u) || dlUrl.startsWith("blob:" + ORIGIN + "/")) {
                String n = ours(u) ? u.getQueryParameter("n") : null;
                Dl.start(dlUrl, n != null && !n.isEmpty() ? n : URLUtil.guessFileName(dlUrl, cd, mime));
            }
            else openOutside(u);
        });
        w.loadUrl(url != null ? url : HOME);
        return w;
    }

    static void openOutside(Uri u) {
        Context c = act != null ? act : ctx;
        if (c == null) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, u);
            if (!(c instanceof Activity)) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
        } catch (Exception e) {
            Log.w(TAG, "tidak bisa membuka " + u, e);
        }
    }

    /** Layar ditutup. WebView tetap hidup kalau masih ada kerja di latar, kalau tidak dibuang. */
    static void detach(MainActivity a) {
        if (act != a) return;
        act = null;
        if (view == null) return;
        ViewGroup p = (ViewGroup) view.getParent();
        if (p != null) p.removeView(view);
        ctx.setBaseContext(a.getApplicationContext());
        releaseIfIdle();
    }

    static void releaseIfIdle() {
        main.post(() -> {
            if (view == null || act != null || BgService.busy() || PlayerActivity.open || checking) return;
            Log.i(TAG, "WebView dilepas (tidak ada layar dan kerja latar)");
            view.stopLoading();
            view.destroy();
            view = null;
            ctx = null;
            chrome = null;
        });
    }

    /** Jalankan JS di halaman utama (bukan iframe). */
    static void js(String code) {
        main.post(() -> {
            if (view != null) view.evaluateJavascript(code, null);
        });
    }

    static void js(String code, ValueCallback<String> cb) {
        main.post(() -> {
            if (view != null) view.evaluateJavascript(code, cb);
            else cb.onReceiveValue(null);
        });
    }

    /** Panggil fungsi window.__aniNat.<fn>(args...) kalau ada. args sudah berupa literal JS. */
    static void call(String fn, String args) {
        js("window.__aniNat&&__aniNat." + fn + "&&__aniNat." + fn + "(" + args + ")");
    }

    /**
     * Jawaban biner untuk permintaan halaman nomor id: 16 byte kepala (id, jenis 1 = isi / 2 = galat, angka: ukuran
     * file atau kode galat) lalu isinya. Hanya dipakai kalau WebView menerima byte langsung.
     */
    static void reply(int id, int kind, double num, byte[] body) {
        main.post(() -> {
            JavaScriptReplyProxy r = back;
            if (r == null || view == null) return;
            java.nio.ByteBuffer b = java.nio.ByteBuffer.allocate(16 + body.length).order(java.nio.ByteOrder.LITTLE_ENDIAN);
            b.putInt(id).putInt(kind).putDouble(num).put(body);
            try { r.postMessage(b.array()); } catch (Exception e) { Log.w(TAG, "jawaban biner gagal", e); }
        });
    }

    /**
     * Salinan byte video MKV yang diambil mesin Telegram asli untuk ExoPlayer, supaya halaman bisa memindai subtitel
     * bawaannya: kepala 16 byte (minus nomor aliran, jenis 3, posisi byte), 2 byte panjang id file, id file, lalu isinya.
     * Nomor negatif: halaman lama tidak pernah mengira ini jawaban permintaannya.
     */
    private static final java.util.concurrent.atomic.AtomicInteger TAPQ = new java.util.concurrent.atomic.AtomicInteger();
    static int tapPending() { return TAPQ.get(); }
    static void tap(int pid, String id, long off, byte[] body) {
        if (!biner) return;
        byte[] ib = id.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        TAPQ.incrementAndGet();
        main.post(() -> {
            TAPQ.decrementAndGet();
            JavaScriptReplyProxy r = back;
            if (r == null || view == null) return;
            java.nio.ByteBuffer b = java.nio.ByteBuffer.allocate(18 + ib.length + body.length).order(java.nio.ByteOrder.LITTLE_ENDIAN);
            b.putInt(-pid).putInt(3).putDouble(off).putShort((short) ib.length).put(ib).put(body);
            try { r.postMessage(b.array()); } catch (Exception e) { Log.w(TAG, "salinan biner gagal", e); }
        });
    }

    static void cb(int id, JSONObject o) {
        call("cb", id + "," + o.toString());
    }

    static String q(String s) {
        return JSONObject.quote(s == null ? "" : s);
    }

    static void hideView(View v) {
        if (v != null && v.getParent() instanceof ViewGroup) ((ViewGroup) v.getParent()).removeView(v);
    }
}

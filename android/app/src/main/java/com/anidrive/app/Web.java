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
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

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
        WebView w = new WebView(ctx);
        view = w;
        w.setBackgroundColor(Color.parseColor("#0F0C14"));
        // tanpa garis gulir di kanan/bawah (menggulir tetap bisa)
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setScrollbarFadingEnabled(true);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " AniDriveApp/" + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        if (Build.VERSION.SDK_INT >= 26) w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        // Jembatan ke halaman: hanya untuk halaman AniDrive sendiri (bukan iframe YouTube atau situs lain).
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(w, "AniNative", Collections.singleton(ORIGIN),
                    (v, msg, origin, isMainFrame, reply) -> {
                        if (!isMainFrame) return;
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

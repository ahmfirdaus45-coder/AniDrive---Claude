package com.anidrive.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebView;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    private FrameLayout root;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0F0C14);
        setContentView(root);
        WebView w = Web.attach(this, urlFrom(getIntent(), Web.view == null));
        CheckJob.schedule(getApplicationContext());
        root.addView(w, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        immersive();
        // izin notifikasi (Android 13+) dipakai untuk kabar "Membuat thumbnail" / unduhan saat AniDrive ditutup
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !getPreferences(MODE_PRIVATE).getBoolean("askedNotif", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("askedNotif", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
        }
    }

    /** Alamat dari tautan https://layarku-ani-drive.vercel.app/... (atau beranda kalau WebView baru). */
    private static String urlFrom(Intent i, boolean fresh) {
        String res = i != null ? i.getStringExtra("resume") : null;
        if (res != null && !res.isEmpty()) {
            // widget Lanjutkan Menonton: halaman yang sudah terbuka langsung memutar, halaman baru lewat ?resume=
            if (!fresh) { Web.call("resume", Web.q(res)); return null; }
            return Web.HOME + "?resume=" + Uri.encode(res);
        }
        Uri u = i != null ? i.getData() : null;
        if (u != null && Web.ours(u)) return u.toString();
        return fresh ? Web.HOME : null;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String u = urlFrom(i, Web.view == null);
        if (u != null && Web.view != null) Web.view.loadUrl(u);
    }

    void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) immersive();
    }

    @Override
    protected void onStart() {
        super.onStart();
        Web.call("shown", "");
    }

    @Override
    protected void onStop() {
        super.onStop();
        // WebView sengaja tidak di-pause: thumbnail, unduhan, audio, dan pemutar asli tetap dapat data
        Web.call("hidden", "");
    }

    @Override
    public void onBackPressed() {
        if (Web.chrome != null && Web.chrome.inFullscreen()) { Web.chrome.onHideCustomView(); return; }
        WebView w = Web.view;
        if (w != null && w.canGoBack()) { w.goBack(); return; }
        // jangan dihancurkan: buka lagi langsung ke tempat terakhir, tanpa memuat ulang
        moveTaskToBack(true);
    }

    @Override
    protected void onActivityResult(int req, int code, Intent data) {
        super.onActivityResult(req, code, data);
        if (req == Chrome.PICK) Chrome.onPicked(code, data);
    }

    @Override
    protected void onDestroy() {
        Web.detach(this);
        super.onDestroy();
    }
}

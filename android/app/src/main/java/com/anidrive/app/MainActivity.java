package com.anidrive.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.net.ConnectivityManager;
import android.net.Network;
import android.view.Gravity;
import android.view.OrientationEventListener;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

public class MainActivity extends Activity {
    private FrameLayout root;
    /** Layar pembuka milik aplikasi: menutupi halaman sampai benar-benar tergambar, dan jadi layar galat kalau gagal. */
    private LinearLayout cover;
    private TextView coverMsg, coverBtn;
    private ProgressBar coverBar;
    private boolean bad;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable slow = () -> coverBar.setVisibility(View.VISIBLE), late = () -> show("Koneksinya lambat, AniDrive belum terbuka.\nTunggu sebentar, atau coba lagi.");
    private ConnectivityManager.NetworkCallback net;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0F0C14);
        setContentView(root);
        boolean fresh = Web.view == null;
        root.addView(Web.attach(this, urlFrom(getIntent(), fresh)), new FrameLayout.LayoutParams(-1, -1));
        // 3.0: ExoPlayer digambar di bawah halaman (tampilan pemutar tetap halaman)
        try { Nv.attach(this, root); } catch (Throwable e) { android.util.Log.e("AniNv", "pemutar tak terpasang", e); }
        CheckJob.schedule(getApplicationContext());
        buildCover();
        if (fresh) waiting(); else cover.setVisibility(View.GONE);
        watchNet();
        immersive();
        // izin notifikasi (Android 13+) dipakai untuk kabar "Membuat thumbnail" / unduhan saat AniDrive ditutup
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !getPreferences(MODE_PRIVATE).getBoolean("askedNotif", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("askedNotif", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
        }
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void buildCover() {
        cover = new LinearLayout(this);
        cover.setOrientation(LinearLayout.VERTICAL);
        cover.setGravity(Gravity.CENTER);
        cover.setBackgroundColor(0xFF0F0C14);
        cover.setClickable(true);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.splash);
        cover.addView(logo, new LinearLayout.LayoutParams(dp(128), dp(128)));
        coverBar = new ProgressBar(this);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(28), dp(28));
        p.topMargin = dp(20);
        cover.addView(coverBar, p);
        coverMsg = new TextView(this);
        coverMsg.setTextColor(0xFFD9D3E0);
        coverMsg.setTextSize(15);
        coverMsg.setGravity(Gravity.CENTER);
        coverMsg.setPadding(dp(32), dp(12), dp(32), dp(20));
        cover.addView(coverMsg);
        coverBtn = new TextView(this);
        coverBtn.setText("Coba lagi");
        coverBtn.setTextColor(0xFF111111);
        coverBtn.setTextSize(16);
        coverBtn.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        coverBtn.setGravity(Gravity.CENTER);
        coverBtn.setPadding(dp(28), 0, dp(28), 0);
        coverBtn.setMinHeight(dp(48));
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(0xFFFFFFFF);
        g.setCornerRadius(dp(24));
        coverBtn.setBackground(g);
        coverBtn.setOnClickListener(v -> retry());
        cover.addView(coverBtn, new LinearLayout.LayoutParams(-2, -2));
        root.addView(cover, new FrameLayout.LayoutParams(-1, -1));
    }

    private void waiting() {
        bad = false;
        cover.animate().cancel();
        cover.setAlpha(1);
        cover.setVisibility(View.VISIBLE);
        coverMsg.setVisibility(View.GONE);
        coverBtn.setVisibility(View.GONE);
        coverBar.setVisibility(View.INVISIBLE);
        h.removeCallbacks(slow);
        h.removeCallbacks(late);
        h.postDelayed(slow, 1200);
        h.postDelayed(late, 30_000);
    }

    /** Halaman sudah tergambar. */
    void ready() {
        if (bad || cover.getVisibility() != View.VISIBLE) return;
        h.removeCallbacks(slow);
        h.removeCallbacks(late);
        cover.animate().alpha(0).setDuration(220).withEndAction(() -> { if (!bad) cover.setVisibility(View.GONE); });
    }

    void failed() {
        bad = true;
        show("AniDrive belum bisa dibuka.\nCek internetmu, nanti dicoba lagi otomatis.");
    }

    private void show(String t) {
        h.removeCallbacks(slow);
        h.removeCallbacks(late);
        cover.animate().cancel();
        cover.setAlpha(1);
        cover.setVisibility(View.VISIBLE);
        coverBar.setVisibility(View.GONE);
        coverMsg.setText(t);
        coverMsg.setVisibility(View.VISIBLE);
        coverBtn.setVisibility(View.VISIBLE);
    }

    private void retry() {
        if (Web.view == null) { rebuild(false); return; }
        waiting();
        String u = Web.view.getUrl();
        Web.view.loadUrl(u != null && Web.ours(Uri.parse(u)) ? u : Web.HOME);
    }

    /** Mesin tampilan mati: pasang yang baru. stop = sudah berkali-kali dalam semenit, tunggu pengguna. */
    void rebuild(boolean stop) {
        if (isFinishing()) return;
        if (stop) {
            show("Tampilan AniDrive berhenti berulang kali.\nTutup aplikasi lain dulu, lalu coba lagi.");
            return;
        }
        // halaman dimuat ulang: pemutar di bawahnya tak punya tombol lagi, dihentikan
        Nv.stop(true);
        root.addView(Web.attach(this, Web.HOME), 0, new FrameLayout.LayoutParams(-1, -1));
        Nv.below();
        waiting();
    }

    /** Internet kembali saat layar galat tampil: coba lagi sendiri. */
    private void watchNet() {
        if (Build.VERSION.SDK_INT < 24) return;
        try {
            net = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { h.postDelayed(() -> { if (bad && Web.view != null && !isFinishing()) retry(); }, 800); }
            };
            getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(net);
        } catch (Exception e) { net = null; }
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

    /**
     * Layar 90/120/144 Hz dipakai penuh. Tanpa diminta, banyak HP menahan aplikasi berbasis WebView di 60 Hz.
     * Saat Hemat Baterai nyala, pilihannya dikembalikan ke Android.
     */
    private void fastScreen() {
        try {
            android.view.Display d = getWindowManager().getDefaultDisplay();
            android.view.Display.Mode now = d.getMode(), best = now;
            for (android.view.Display.Mode m : d.getSupportedModes())
                if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight()
                        && m.getRefreshRate() > best.getRefreshRate()) best = m;
            boolean save = getSystemService(android.os.PowerManager.class).isPowerSaveMode();
            int want = save || best.getRefreshRate() < 61 ? 0 : best.getModeId();
            android.view.WindowManager.LayoutParams p = getWindow().getAttributes();
            if (p.preferredDisplayModeId == want) return;
            p.preferredDisplayModeId = want;
            getWindow().setAttributes(p);
        } catch (Exception ignored) {}
    }

    @Override
    protected void onResume() {
        super.onResume();
        fastScreen();
        tiltStart();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (tilt != null) tilt.disable();
        h.removeCallbacks(tiltFire);
    }

    /*
     * 3.8 (27 Des Iyos): kemiringan HP dikirim ke halaman supaya pemutar video otomatis layar penuh saat HP dimiringkan
     * dan kembali normal saat ditegakkan. "l" miring, "p" tegak, "f" datar atau rotasi otomatis HP dikunci (kunci
     * rotasi dihormati: halaman tidak berbuat apa-apa). Dikirim hanya saat berubah, sesudah posisinya tenang sebentar.
     */
    private OrientationEventListener tilt;
    private String tiltRaw = "", tiltSent = "";
    private final Runnable tiltFire = () -> {
        String v = autoRotate() ? tiltRaw : "f";
        if (v.isEmpty() || v.equals(tiltSent)) return;
        tiltSent = v;
        Web.call("tilt", "'" + v + "'");
    };

    private boolean autoRotate() {
        try { return Settings.System.getInt(getContentResolver(), Settings.System.ACCELEROMETER_ROTATION, 0) == 1; }
        catch (Exception e) { return false; }
    }

    private void tiltStart() {
        tiltSent = "";
        if (tilt == null) tilt = new OrientationEventListener(this) {
            @Override
            public void onOrientationChanged(int a) {
                String c;
                if (a == ORIENTATION_UNKNOWN) c = "f";
                else if (a <= 25 || a >= 335 || (a >= 155 && a <= 205)) c = "p";
                else if ((a >= 65 && a <= 115) || (a >= 245 && a <= 295)) c = "l";
                else return; // di antara: tunggu sampai jelas
                if (c.equals(tiltRaw)) return;
                tiltRaw = c;
                h.removeCallbacks(tiltFire);
                h.postDelayed(tiltFire, "f".equals(c) ? 1200 : 300);
            }
        };
        try { if (tilt.canDetectOrientation()) tilt.enable(); } catch (Exception ignored) {}
        h.removeCallbacks(tiltFire);
        h.postDelayed(tiltFire, 600);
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

    /** Tombol Home saat video ExoPlayer diputar: lanjut di jendela kecil (Android 12+ masuk sendiri). */
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (android.os.Build.VERSION.SDK_INT >= 26 && android.os.Build.VERSION.SDK_INT < 31) Nv.enterPip();
    }

    @Override
    public void onPictureInPictureModeChanged(boolean on, android.content.res.Configuration c) {
        super.onPictureInPictureModeChanged(on, c);
        Nv.onPip(on);
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (net != null) try { getSystemService(ConnectivityManager.class).unregisterNetworkCallback(net); } catch (Exception ignored) {}
        Nv.detach(this);
        Web.detach(this);
        super.onDestroy();
    }
}

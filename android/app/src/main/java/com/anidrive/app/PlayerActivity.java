package com.anidrive.app;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Rational;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionParameters;
import androidx.media3.common.VideoSize;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;

import org.json.JSONObject;

/**
 * Pemutar asli (ExoPlayer + decoder FFmpeg). Dipakai untuk file yang codec-nya tidak bisa diputar browser,
 * misalnya audio DTS, Dolby TrueHD, E-AC3, atau video HEVC 10-bit. Format file tidak diubah sama sekali.
 */
@UnstableApi
public class PlayerActivity extends Activity {
    static volatile boolean open;
    private ExoPlayer player;
    private PlayerView pv;
    private TextView title, msg;
    private LinearLayout bar, errBox;
    private String ep = "";
    private long lastSave;
    private boolean ended;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override public void run() { save(false); h.postDelayed(this, 5000); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        open = true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28)
            getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        buildUi();
        immersive();

        DefaultRenderersFactory rf = new DefaultRenderersFactory(this)
                // decoder bawaan HP dulu; kalau tidak ada (DTS, TrueHD, ...) pakai FFmpeg
                .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
                .setEnableDecoderFallback(true);
        player = new ExoPlayer.Builder(this, rf)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(PumpSource::new))
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setSeekBackIncrementMs(10_000)
                .setSeekForwardIncrementMs(10_000)
                .build();
        pv.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int st) {
                if (st == Player.STATE_ENDED && !ended) { ended = true; save(true); next(); }
                if (st == Player.STATE_READY) errBox.setVisibility(View.GONE);
            }
            @Override public void onIsPlayingChanged(boolean playing) {
                if (!playing) save(true);
            }
            @Override public void onVideoSizeChanged(VideoSize v) {
                if (v.width > 0 && v.height > 0)
                    setRequestedOrientation(v.height > v.width * 1.1f ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                            : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }
            @Override public void onPlayerError(PlaybackException e) { showError(e); }
        });
        load(getIntent().getStringExtra("item"));
        h.postDelayed(tick, 5000);
    }

    private void load(String json) {
        try {
            JSONObject m = new JSONObject(json == null ? "{}" : json);
            ep = m.optString("ep");
            title.setText(m.optString("title"));
            ended = false;
            TrackSelectionParameters.Builder tp = player.getTrackSelectionParameters().buildUpon();
            if (m.optBoolean("subs", true))
                tp.setPreferredTextLanguages("id", "in", "ind", "may", "en").setSelectUndeterminedTextLanguage(true);
            else tp.setPreferredTextLanguage(null).setSelectUndeterminedTextLanguage(false);
            player.setTrackSelectionParameters(tp.build());
            MediaItem it = new MediaItem.Builder().setUri(PumpSource.wrap(m.getString("src"))).build();
            player.setMediaItem(it, (long) (m.optDouble("at", 0) * 1000));
            player.setPlaybackSpeed((float) m.optDouble("rate", 1));
            player.prepare();
            player.play();
        } catch (Exception e) {
            Toast.makeText(this, "Video tidak bisa dibuka: " + e.getMessage(), Toast.LENGTH_LONG).show();
            finish();
        }
    }

    /** Posisi ke halaman, supaya Lanjutkan Menonton & riwayat tetap jalan seperti pemutar web. */
    private void save(boolean force) {
        if (player == null || ep.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (!force && now - lastSave < 4000) return;
        long d = player.getDuration();
        if (d == C.TIME_UNSET || d <= 0) return;
        lastSave = now;
        long t = ended ? d : player.getCurrentPosition();
        Web.call("prog", Web.q(ep) + "," + (t / 1000.0) + "," + (d / 1000.0) + "," + ended);
    }

    /** Episode berikutnya (halaman yang menentukan, sama seperti pemutar web). */
    private void next() {
        Web.js("window.__aniNat&&__aniNat.next?JSON.stringify(__aniNat.next(" + Web.q(ep) + ")):null", v -> {
            try {
                if (v == null || v.equals("null")) { finish(); return; }
                String js = new org.json.JSONTokener(v).nextValue().toString();
                if (js == null || js.equals("null")) { finish(); return; }
                Toast.makeText(this, "Lanjut ke episode berikutnya", Toast.LENGTH_SHORT).show();
                load(js);
            } catch (Exception e) { finish(); }
        });
    }

    private void showError(PlaybackException e) {
        String m = String.valueOf(e.getMessage()) + " " + (e.getCause() != null ? e.getCause().getMessage() : "");
        String txt;
        if (m.contains("503")) txt = "Awanku Drive belum tersambung. Tutup pemutar, buka menu Akun, lalu sambungkan Awanku Drive.";
        else if (m.contains("404")) txt = "File ini nggak ketemu. Mungkin sudah dipindah atau dihapus.";
        else if (m.contains("429")) txt = "Telegram lagi membatasi unduhan. Tunggu beberapa menit, lalu coba lagi.";
        else if (e.errorCode >= 4000 && e.errorCode < 5000) txt = "Codec file ini belum bisa diputar di HP ini (" + e.getErrorCodeName() + ").";
        else txt = "Video berhenti: " + e.getErrorCodeName() + ". Cek internet, lalu coba lagi.";
        msg.setText(txt);
        errBox.setVisibility(View.VISIBLE);
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        pv = new PlayerView(this);
        pv.setShowSubtitleButton(true);
        pv.setShowNextButton(false);
        pv.setShowPreviousButton(false);
        pv.setKeepScreenOn(true);
        root.addView(pv, new FrameLayout.LayoutParams(-1, -1));

        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int p = dp(12);
        bar.setPadding(p, p, p, p);
        bar.setBackgroundColor(0x66000000);
        TextView back = new TextView(this);
        back.setText("←");
        back.setTextColor(Color.WHITE);
        back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        back.setPadding(dp(4), 0, dp(16), 0);
        back.setContentDescription("Kembali");
        back.setOnClickListener(v -> finish());
        title = new TextView(this);
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setSingleLine(true);
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        bar.addView(back);
        bar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        root.addView(bar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        pv.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener) vis -> {
            bar.setVisibility(vis);
            if (vis != View.VISIBLE) immersive();
        });

        errBox = new LinearLayout(this);
        errBox.setOrientation(LinearLayout.VERTICAL);
        errBox.setGravity(Gravity.CENTER);
        errBox.setBackgroundColor(0xCC000000);
        errBox.setPadding(dp(32), dp(32), dp(32), dp(32));
        msg = new TextView(this);
        msg.setTextColor(Color.WHITE);
        msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        msg.setGravity(Gravity.CENTER);
        Button retry = new Button(this);
        retry.setText("Coba lagi");
        retry.setOnClickListener(v -> { errBox.setVisibility(View.GONE); player.prepare(); player.play(); });
        errBox.addView(msg);
        LinearLayout.LayoutParams rl = new LinearLayout.LayoutParams(-2, -2);
        rl.topMargin = dp(16);
        errBox.addView(retry, rl);
        errBox.setVisibility(View.GONE);
        root.addView(errBox, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) immersive();
    }

    @Override
    protected void onUserLeaveHint() {
        // tombol Home saat video jalan: lanjut di jendela kecil (picture-in-picture)
        if (Build.VERSION.SDK_INT >= 26 && player != null && player.isPlaying()) {
            try {
                VideoSize v = player.getVideoSize();
                float ar = v.width > 0 && v.height > 0 ? (float) v.width / v.height : 16f / 9f;
                ar = Math.max(0.42f, Math.min(2.38f, ar));
                Rational r = new Rational(Math.round(ar * 1000), 1000);
                enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(r).build());
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean pip, Configuration c) {
        super.onPictureInPictureModeChanged(pip, c);
        pv.setUseController(!pip);
        bar.setVisibility(pip ? View.GONE : View.VISIBLE);
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null && !(Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode())) player.pause();
        save(true);
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacks(tick);
        save(true);
        if (player != null) { player.release(); player = null; }
        open = false;
        Web.call("natClosed", Web.q(ep));
        Web.releaseIfIdle();
        super.onDestroy();
    }
}

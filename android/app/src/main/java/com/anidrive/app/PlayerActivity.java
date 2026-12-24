package com.anidrive.app;

import android.app.PictureInPictureParams;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Rational;
import android.util.TypedValue;
import android.view.ContextThemeWrapper;
import android.view.PixelCopy;
import android.view.SurfaceView;
import android.view.TextureView;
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
import androidx.media3.common.ColorInfo;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionParameters;
import androidx.media3.common.Tracks;
import androidx.media3.common.VideoSize;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.ui.PlayerView;
import androidx.mediarouter.app.MediaRouteButton;

import com.google.android.gms.cast.MediaInfo;
import com.google.android.gms.cast.MediaLoadRequestData;
import com.google.android.gms.cast.MediaMetadata;
import com.google.android.gms.cast.framework.CastButtonFactory;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.SessionManagerListener;
import com.google.android.gms.cast.framework.media.RemoteMediaClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Pemutar asli (ExoPlayer + decoder FFmpeg). Dipakai untuk file yang codec-nya tidak bisa diputar browser,
 * misalnya audio DTS, Dolby TrueHD, E-AC3, atau video HEVC 10-bit. Format file tidak diubah sama sekali.
 */
@UnstableApi
public class PlayerActivity extends AppCompatActivity {
    static volatile boolean open;
    private ExoPlayer player;
    private PlayerView pv;
    private TextView title, msg;
    private LinearLayout bar, errBox;
    private String ep = "", src = "", name = "";
    private CastContext cast;
    private CastSession castSes;
    private MediaRouteButton castBtn;
    private boolean wantCast;
    private FrameLayout root;
    /** Warna gambar: 0 asli, 1 kuat, 2 ekstra (sama dengan pilihan di pemutar web). */
    private int look;
    private boolean hdr;
    private JSONObject item;
    /** Subtitel terpisah gagal dimuat: dicoba sekali lagi tanpa subtitel itu supaya videonya tetap jalan. */
    private boolean noSubs;
    private final SessionManagerListener<CastSession> castL = new SessionManagerListener<CastSession>() {
        @Override public void onSessionStarted(CastSession s, String id) { castStart(s); }
        @Override public void onSessionResumed(CastSession s, boolean b) { castStart(s); }
        @Override public void onSessionEnded(CastSession s, int e) { castEnd(); }
        @Override public void onSessionSuspended(CastSession s, int r) {}
        @Override public void onSessionStarting(CastSession s) {}
        @Override public void onSessionStartFailed(CastSession s, int e) { toast("Gagal menyambung ke TV"); }
        @Override public void onSessionEnding(CastSession s) { castPos(); }
        @Override public void onSessionResuming(CastSession s, String id) {}
        @Override public void onSessionResumeFailed(CastSession s, int e) {}
    };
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
                    setRequestedOrientation(v.height > v.width * 1.1f ? ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT
                            : ActivityInfo.SCREEN_ORIENTATION_USER_LANDSCAPE);
            }
            @Override public void onTracksChanged(Tracks t) {
                boolean h2 = false;
                for (Tracks.Group g : t.getGroups()) {
                    if (g.getType() != C.TRACK_TYPE_VIDEO) continue;
                    for (int i = 0; i < g.length; i++) {
                        Format f = g.getTrackFormat(i);
                        if (g.isTrackSelected(i) && ColorInfo.isTransferHdr(f.colorInfo)) h2 = true;
                    }
                }
                if (h2 != hdr) { hdr = h2; dress(); }
            }
            @Override public void onPlayerError(PlaybackException e) {
                if (!noSubs && item != null && item.optJSONArray("files") != null && item.optJSONArray("files").length() > 0) {
                    noSubs = true;
                    long at = player.getCurrentPosition();
                    player.setMediaItem(media(item), at);
                    player.prepare();
                    toast("Subtitel terpisah gagal dimuat, video dilanjutkan tanpa subtitel itu");
                    return;
                }
                showError(e);
            }
        });
        load(getIntent().getStringExtra("item"));
        h.postDelayed(tick, 5000);
    }

    private void load(String json) {
        try {
            JSONObject m = new JSONObject(json == null ? "{}" : json);
            ep = m.optString("ep");
            src = m.getString("src");
            name = m.optString("title");
            wantCast = m.optBoolean("cast", false);
            title.setText(name);
            ended = false;
            item = m;
            noSubs = false;
            hdr = false;
            look = m.optInt("look", 0);
            dress();
            TrackSelectionParameters.Builder tp = player.getTrackSelectionParameters().buildUpon();
            if (m.optBoolean("subs", true))
                tp.setPreferredTextLanguages("id", "in", "ind", "may", "en").setSelectUndeterminedTextLanguage(true);
            else tp.setPreferredTextLanguage(null).setSelectUndeterminedTextLanguage(false);
            player.setTrackSelectionParameters(tp.build());
            player.setMediaItem(media(m), (long) (m.optDouble("at", 0) * 1000));
            player.setPlaybackSpeed((float) m.optDouble("rate", 1));
            player.prepare();
            if (castSes != null && castSes.isConnected()) castStart(castSes);
            else player.play();
            if (wantCast && castBtn != null) castBtn.post(() -> { try { castBtn.performClick(); } catch (Exception ignored) {} });
        } catch (Exception e) {
            Toast.makeText(this, "Video tidak bisa dibuka: " + e.getMessage(), Toast.LENGTH_LONG).show();
            finish();
        }
    }

    /** Video + subtitel terpisah (.srt/.ass/.vtt) yang dikirim halaman, dibaca lewat jalur yang sama dengan videonya. */
    private MediaItem media(JSONObject m) {
        MediaItem.Builder b = new MediaItem.Builder().setUri(PumpSource.wrap(m.optString("src")));
        JSONArray fs = noSubs ? null : m.optJSONArray("files");
        List<MediaItem.SubtitleConfiguration> l = new ArrayList<>();
        for (int i = 0; fs != null && i < fs.length() && i < 8; i++) {
            JSONObject f = fs.optJSONObject(i);
            if (f == null || f.optString("src").isEmpty()) continue;
            String k = f.optString("fmt");
            l.add(new MediaItem.SubtitleConfiguration.Builder(PumpSource.wrap(f.optString("src")))
                    .setMimeType("ass".equals(k) ? MimeTypes.TEXT_SSA : "vtt".equals(k) ? MimeTypes.TEXT_VTT : MimeTypes.APPLICATION_SUBRIP)
                    .setLanguage(f.optString("lang", "und"))
                    .setLabel(f.optString("label", "Subtitel"))
                    .setSelectionFlags(f.optBoolean("def") ? C.SELECTION_FLAG_DEFAULT : 0)
                    .build());
        }
        return b.setSubtitleConfigurations(l).build();
    }

    /**
     * Warna kuat butuh TextureView (filter warnanya dikerjakan GPU saat layar digambar, nilainya sama dengan
     * saturate()/contrast() di web). Warna asli dan video HDR memakai SurfaceView: lebih hemat dan HDR-nya utuh.
     */
    private void dress() {
        boolean tex = look > 0 && !hdr;
        if (pv == null || tex != (pv.getVideoSurfaceView() instanceof TextureView)) {
            PlayerView o = pv;
            PlayerView n = makePv(tex);
            if (o != null) {
                PlayerView.switchTargetView(player, o, n);
                root.removeView(o);
            }
            root.addView(n, 0, new FrameLayout.LayoutParams(-1, -1));
            pv = n;
        }
        View v = pv.getVideoSurfaceView();
        if (!(v instanceof TextureView)) return;
        float s = look > 1 ? 1.6f : 1.4f, c = look > 1 ? 1.18f : 1.12f, t = (0.5f - 0.5f * c) * 255f;
        ColorMatrix m = new ColorMatrix();
        m.setSaturation(s);
        m.postConcat(new ColorMatrix(new float[]{c, 0, 0, 0, t, 0, c, 0, 0, t, 0, 0, c, 0, t, 0, 0, 0, 1, 0}));
        Paint p = new Paint();
        p.setColorFilter(new ColorMatrixColorFilter(m));
        v.setLayerType(View.LAYER_TYPE_HARDWARE, p);
    }

    private PlayerView makePv(boolean tex) {
        PlayerView v = (PlayerView) getLayoutInflater().inflate(tex ? R.layout.pv_texture : R.layout.pv_surface, root, false);
        v.setShowSubtitleButton(true);
        v.setShowNextButton(false);
        v.setShowPreviousButton(false);
        v.setKeepScreenOn(true);
        v.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener) vis -> {
            if (bar != null) bar.setVisibility(vis);
            if (vis != View.VISIBLE) immersive();
        });
        return v;
    }

    /** Posisi ke halaman, supaya Lanjutkan Menonton & riwayat tetap jalan seperti pemutar web. */
    private void save(boolean force) {
        if (player == null || ep.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (!force && now - lastSave < 4000) return;
        RemoteMediaClient rc = remote();
        long d = rc != null && rc.getStreamDuration() > 0 ? rc.getStreamDuration() : player.getDuration();
        if (d == C.TIME_UNSET || d <= 0) return;
        lastSave = now;
        long t = ended ? d : rc != null ? rc.getApproximateStreamPosition() : player.getCurrentPosition();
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
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        pv = makePv(false);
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
        TextView shot = new TextView(this);
        shot.setText("📷");
        shot.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        shot.setPadding(dp(12), 0, dp(12), 0);
        shot.setContentDescription("Tangkap layar adegan");
        shot.setOnClickListener(v -> shot());
        bar.addView(shot);
        try {
            cast = CastContext.getSharedInstance(this);
            castBtn = new MediaRouteButton(new ContextThemeWrapper(this, androidx.appcompat.R.style.Theme_AppCompat));
            CastButtonFactory.setUpMediaRouteButton(getApplicationContext(), castBtn);
            castBtn.setContentDescription("Putar di TV");
            bar.addView(castBtn, new LinearLayout.LayoutParams(dp(44), dp(44)));
        } catch (Exception e) {
            cast = null; // HP tanpa Layanan Google Play: cast tidak tersedia
        }
        root.addView(bar, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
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
        retry.setOnClickListener(v -> {
            if (castSes != null && cast != null) { castPos(); cast.getSessionManager().endCurrentSession(true); return; }
            errBox.setVisibility(View.GONE); player.prepare(); player.play();
        });
        errBox.addView(msg);
        LinearLayout.LayoutParams rl = new LinearLayout.LayoutParams(-2, -2);
        rl.topMargin = dp(16);
        errBox.addView(retry, rl);
        errBox.setVisibility(View.GONE);
        root.addView(errBox, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
    }

    private RemoteMediaClient remote() {
        CastSession s = castSes;
        return s != null && s.isConnected() ? s.getRemoteMediaClient() : null;
    }

    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_SHORT).show(); }

    /** Tersambung ke TV: video dialirkan dari HP ke TV, pemutar di HP dijeda. */
    private void castStart(CastSession s) {
        castSes = s;
        long at = player.getCurrentPosition();
        player.pause();
        String dev = s.getCastDevice() != null ? s.getCastDevice().getFriendlyName() : "TV";
        msg.setText("Diputar di " + dev + "\nMenyiapkan video…");
        errBox.setVisibility(View.VISIBLE);
        BgService.set("cast", true, "Diputar di " + dev);
        final String video = src;
        new Thread(() -> {
            try {
                String url = CastServer.start(video);
                MediaMetadata md = new MediaMetadata(MediaMetadata.MEDIA_TYPE_MOVIE);
                md.putString(MediaMetadata.KEY_TITLE, name);
                MediaInfo mi = new MediaInfo.Builder(url).setStreamType(MediaInfo.STREAM_TYPE_BUFFERED)
                        .setContentType(CastServer.type()).setMetadata(md).build();
                h.post(() -> {
                    RemoteMediaClient rc = remote();
                    if (rc == null) return;
                    rc.load(new MediaLoadRequestData.Builder().setMediaInfo(mi).setAutoplay(true).setCurrentTime(at).build());
                    msg.setText("Diputar di " + dev + ".\nKetuk Coba lagi untuk kembali ke HP.");
                });
            } catch (Exception e) {
                h.post(() -> msg.setText("Gagal memutar di TV: " + e.getMessage()));
            }
        }).start();
    }

    private void castPos() {
        RemoteMediaClient rc = remote();
        if (rc != null && player != null) {
            long p = rc.getApproximateStreamPosition();
            if (p > 0) player.seekTo(p);
        }
        save(true);
    }

    private void castEnd() {
        boolean was = castSes != null;
        castSes = null;
        CastServer.stop();
        BgService.set("cast", false, null);
        if (was && player != null && !isFinishing()) { errBox.setVisibility(View.GONE); player.play(); }
    }

    /** Simpan frame yang sedang tampil ke galeri. */
    private void shot() {
        View sv = pv.getVideoSurfaceView();
        androidx.media3.common.VideoSize vs = player.getVideoSize();
        if (sv instanceof TextureView && vs.width > 0) {
            Bitmap t = ((TextureView) sv).getBitmap(vs.width, vs.height);
            if (t != null) new Thread(() -> Shot.save(getApplicationContext(), t, name)).start();
            else toast("Adegan belum bisa ditangkap");
            return;
        }
        if (!(sv instanceof SurfaceView) || vs.width <= 0 || Build.VERSION.SDK_INT < 24) { toast("Adegan belum bisa ditangkap"); return; }
        Bitmap b = Bitmap.createBitmap(vs.width, vs.height, Bitmap.Config.ARGB_8888);
        PixelCopy.request((SurfaceView) sv, b, r -> {
            if (r == PixelCopy.SUCCESS) new Thread(() -> Shot.save(getApplicationContext(), b, name)).start();
            else toast("Adegan belum bisa ditangkap");
        }, h);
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
    protected void onResume() {
        super.onResume();
        if (cast != null) {
            cast.getSessionManager().addSessionManagerListener(castL, CastSession.class);
            CastSession s = cast.getSessionManager().getCurrentCastSession();
            if (s != null && s.isConnected() && castSes == null) castStart(s);
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null && castSes == null && !(Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode())) player.pause();
        save(true);
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacks(tick);
        save(true);
        if (cast != null) {
            cast.getSessionManager().removeSessionManagerListener(castL, CastSession.class);
            // pemutar ditutup: TV ikut berhenti (videonya dialirkan dari HP)
            if (castSes != null) cast.getSessionManager().endCurrentSession(true);
        }
        castEnd();
        if (player != null) { player.release(); player = null; }
        open = false;
        Web.call("natClosed", Web.q(ep));
        Web.releaseIfIdle();
        super.onDestroy();
    }
}

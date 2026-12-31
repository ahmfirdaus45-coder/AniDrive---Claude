package com.anidrive.app;

import android.app.PictureInPictureParams;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.drawable.GradientDrawable;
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
import android.widget.FrameLayout;
import android.widget.ImageView;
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
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.analytics.AnalyticsListener;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.source.LoadEventInfo;
import androidx.media3.exoplayer.source.MediaLoadData;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.session.MediaSession;
import androidx.media3.ui.CaptionStyleCompat;
import androidx.media3.ui.PlayerView;
import androidx.media3.ui.SubtitleView;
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
    private static PlayerActivity self;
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
    /** SDR dijadikan HDR asli. canUp = layarnya mampu dan belum pernah gagal. */
    private boolean wantUp, canUp;
    private HdrUp up;
    private TextView hdrBtn;
    /** Permukaan video yang sedang dipakai: 0 SurfaceView, 1 TextureView (warna kuat), 2 SDR ke HDR. */
    private int kind = -1;
    private JSONObject item;
    /** Subtitel terpisah gagal dimuat: dicoba sekali lagi tanpa subtitel itu supaya videonya tetap jalan. */
    private boolean noSubs;
    /** Ada berkas subtitel terpisah yang gagal dimuat (alamatnya bukan alamat video) sejak episode ini dimulai. */
    private boolean subFail;
    /** Penanda intro/rekap/outro, dan jenis yang sudah dilewati di episode ini. */
    private JSONObject skip;
    private int skipUsed;
    private SkipMarks.Hit hit;
    private long hitAt;
    private TextView skipBtn, hud;
    private LinearLayout subBox;
    private boolean ctl = true;
    private float rate0 = 1;
    /** Gaya subtitel, pilihannya sama dengan pemutar web: sz s/m/l/xl, bg sh/semi/blk, pos n/up, cl w/y/c/g. */
    private JSONObject sst = new JSONObject();
    private final Runnable hudOff = () -> hud.setVisibility(View.GONE);
    private final Runnable watch = new Runnable() {
        @Override public void run() { skipTick(); h.postDelayed(this, 500); }
    };
    private MediaSession ses;
    /** Koneksi putus: disambung lagi sendiri beberapa kali sebelum menampilkan galat. */
    private int tries, decTry;
    private long okAt;
    private final Runnable again = () -> { if (player != null) player.prepare(); };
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
        if (Web.view == null) {
            // Android sempat mematikan aplikasi: sumber datanya (halaman AniDrive) sudah tidak ada, buka lagi dari sana
            String e = "";
            try { e = new JSONObject(String.valueOf(getIntent().getStringExtra("item"))).optString("ep"); } catch (Exception ignored) {}
            startActivity(new android.content.Intent(this, MainActivity.class).putExtra("resume", e));
            finish();
            return;
        }
        open = true;
        self = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28)
            getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        canUp = HdrUp.can(this, getWindowManager().getDefaultDisplay());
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
                // cadangan lebih panjang di depan, dan 15 detik ke belakang supaya mundur 10 detik tidak memuat ulang
                // cadangan sampai 5 menit di depan (mesin Telegram asli mengisinya cepat) dan 60 detik ke belakang: mundur
                // atau jaringan tersendat sebentar tidak membuat video berhenti
                .setLoadControl(new DefaultLoadControl.Builder().setBufferDurationsMs(45_000, 300_000, 1_000, 2_000)
                        .setTargetBufferBytes(192 << 20).setPrioritizeTimeOverSizeThresholds(true)
                        .setBackBuffer(60_000, true).build())
                .build();
        ses = new MediaSession.Builder(this, player).setId("ani-" + System.nanoTime()).build();
        pv.setPlayer(player);
        player.addAnalyticsListener(new AnalyticsListener() {
            @Override public void onLoadError(AnalyticsListener.EventTime t, LoadEventInfo info, MediaLoadData data, java.io.IOException err, boolean canceled) {
                if (canceled || info == null || info.uri == null || src == null) return;
                if (!info.uri.equals(PumpSource.wrap(src))) subFail = true;
            }
        });
        player.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int st) {
                if (st == Player.STATE_ENDED && !ended) { ended = true; save(true); next(); }
                if (st == Player.STATE_READY) { errBox.setVisibility(View.GONE); if (okAt == 0) okAt = System.currentTimeMillis(); }
            }
            @Override public void onIsPlayingChanged(boolean playing) {
                if (!playing) save(true);
                pipReady();
            }
            @Override public void onVideoSizeChanged(VideoSize v) {
                pipReady();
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
                String why = e + " " + e.getCause();
                boolean net = e.errorCode >= 2000 && e.errorCode < 3000 && !why.contains("HTTP 404") && !why.contains("HTTP 416");
                if (System.currentTimeMillis() - okAt > 60_000 && okAt > 0) tries = 0;
                okAt = 0;
                // natSubs() selalu mengirim daftar (bisa kosong), jadi yang dihitung isinya, bukan ada tidaknya
                JSONArray fs = item == null ? null : item.optJSONArray("files");
                boolean hasSubs = !noSubs && fs != null && fs.length() > 0;
                if (net && tries < (hasSubs && subFail ? 2 : 5)) {
                    say("Menyambung lagi…");
                    h.removeCallbacks(again);
                    h.postDelayed(again, 700L << tries++);
                    return;
                }
                // hanya kalau yang gagal memang berkas subtitelnya; video 404 atau codec tidak didukung tetap tampil sebagai galat
                if (hasSubs && subFail) {
                    noSubs = true;
                    long at = player.getCurrentPosition();
                    player.setMediaItem(media(item), at);
                    player.prepare();
                    toast("Subtitel terpisah gagal dimuat, video dilanjutkan tanpa subtitel itu");
                    return;
                }
                // Decoder HP menolak: sering karena jalur SDR ke HDR (mis. HEVC 10-bit) atau decoder baru saja dipakai pemutar
                // lain. Dicoba lagi di detik yang sama tanpa HDR, baru sesudah itu galatnya ditampilkan.
                if (e.errorCode >= 4000 && e.errorCode < 5000 && decTry < 2) {
                    decTry++;
                    if (kind == 2) { canUp = false; dress(); toast("Video ini tidak kuat dijadikan HDR, dipakai warna biasa"); }
                    else say("Menyiapkan ulang…");
                    h.removeCallbacks(again);
                    h.postDelayed(again, 500);
                    return;
                }
                showError(e);
            }
        });
        load(getIntent().getStringExtra("item"));
        h.postDelayed(tick, 5000);
        h.postDelayed(watch, 1000);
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
            tries = 0;
            decTry = 0;
            okAt = 0;
            h.removeCallbacks(again);
            setIntent(new android.content.Intent(getIntent()).putExtra("item", json));
            item = m;
            noSubs = false;
            subFail = false;
            hdr = false;
            look = m.optInt("look", 0);
            wantUp = m.optBoolean("hdr", false);
            skip = m.optJSONObject("skip");
            skipUsed = 0;
            hit = null;
            skipBtn.setVisibility(View.GONE);
            if (m.optJSONObject("sst") != null) sst = m.optJSONObject("sst");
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
        MediaItem.Builder b = new MediaItem.Builder().setUri(PumpSource.wrap(m.optString("src")))
                .setMediaMetadata(new androidx.media3.common.MediaMetadata.Builder().setTitle(m.optString("title")).setArtist("AniDrive").build());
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
        int k = hdr ? 0 : wantUp && canUp ? 2 : look > 0 ? 1 : 0;
        hdrBtn.setVisibility(canUp || hdr ? View.VISIBLE : View.GONE);
        boolean lit = hdr || k == 2;
        hdrBtn.setTextColor(lit ? Color.BLACK : Color.WHITE);
        hdrBtn.setBackground(pill(lit ? Color.WHITE : 0x33FFFFFF));
        hdrBtn.setSelected(lit);
        if (k != kind) {
            kind = k;
            PlayerView o = pv;
            PlayerView n = makePv(k);
            if (o != null) {
                PlayerView.switchTargetView(player, o, n);
                root.removeView(o);
                if (up != null) { up.release(); up = null; }
            }
            root.addView(n, 0, new FrameLayout.LayoutParams(-1, -1));
            pv = n;
            if (k == 2) startUp();
        } else if (up != null) up.look(look);
        subLook();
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

    private final Touch.Host host = new Touch.Host() {
        @Override public void tap() {
            if (subBox != null && subBox.getVisibility() == View.VISIBLE) { subBox.setVisibility(View.GONE); return; }
            pv.performClick();
        }
        @Override public void doubleTap(int side) {
            if (side == 0) { if (player.isPlaying()) player.pause(); else player.play(); return; }
            if (side < 0) player.seekBack(); else player.seekForward();
            say(side < 0 ? "−10 detik" : "+10 detik");
        }
        @Override public void hold(boolean on) {
            if (player == null) return;
            if (on) { rate0 = player.getPlaybackParameters().speed; player.setPlaybackSpeed(2); say("2x"); }
            else player.setPlaybackSpeed(rate0);
        }
        @Override public void hud(String t, int icon) { say(t, icon); }
    };

    private void say(String t) { say(t, 0); }

    private void say(String t, int icon) {
        hud.setText(t);
        android.graphics.drawable.Drawable d = icon == 0 ? null : getDrawable(icon);
        if (d != null) d.setBounds(0, 0, dp(20), dp(20));
        hud.setCompoundDrawablesRelative(d, null, null, null);
        hud.setVisibility(View.VISIBLE);
        h.removeCallbacks(hudOff);
        h.postDelayed(hudOff, 800);
    }

    /** Data AniSkip datang sesudah video mulai (diambil halaman dari internet). */
    static void skipMarks(String ep, JSONObject m) {
        PlayerActivity a = self;
        if (a != null && m != null && ep.equals(a.ep)) a.skip = m;
    }

    private boolean pip() { return Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode(); }

    /** Tombol lewati: 8 detik pertama sejak bagiannya mulai, sesudah itu hanya bersama kontrol pemutar. */
    private void skipTick() {
        if (player == null) return;
        long d = player.getDuration();
        SkipMarks.Hit n = d == C.TIME_UNSET || castSes != null || pip() ? null : SkipMarks.at(skip, player.getCurrentPosition() / 1000.0, d / 1000.0, skipUsed);
        if (n != null && (hit == null || hit.kind != n.kind)) hitAt = System.currentTimeMillis();
        hit = n;
        boolean on = n != null && (ctl || System.currentTimeMillis() - hitAt < 8000);
        if (on) skipBtn.setText(n.label);
        skipBtn.setVisibility(on ? View.VISIBLE : View.GONE);
    }

    private void skipGo() {
        SkipMarks.Hit n = hit;
        if (n == null || player == null) return;
        skipUsed |= n.kind;
        hit = null;
        skipBtn.setVisibility(View.GONE);
        long d = player.getDuration(), to = (long) (n.to * 1000);
        if (n.kind == SkipMarks.ED && to >= d - 3000) {
            // outro sampai ujung video: anggap selesai, langsung ke episode berikutnya
            if (ended) return;
            ended = true;
            player.pause();
            save(true);
            next();
            return;
        }
        player.seekTo(Math.min(d - 1000, to));
    }

    private void subLook() {
        SubtitleView v = pv == null ? null : pv.getSubtitleView();
        if (v == null) return;
        String sz = sst.optString("sz", "m"), bg = sst.optString("bg", "sh"), cl = sst.optString("cl", "w");
        int fg = "y".equals(cl) ? 0xFFFFE14D : "c".equals(cl) ? 0xFF7FE7FF : "g".equals(cl) ? 0xFFA6FF8F : Color.WHITE;
        int back = "blk".equals(bg) ? Color.BLACK : "semi".equals(bg) ? 0x8C000000 : Color.TRANSPARENT;
        v.setStyle(new CaptionStyleCompat(fg, back, Color.TRANSPARENT,
                back == Color.TRANSPARENT ? CaptionStyleCompat.EDGE_TYPE_OUTLINE : CaptionStyleCompat.EDGE_TYPE_NONE, Color.BLACK, null));
        // warna putih = biarkan warna bawaan file (tanda, judul lagu); warna lain dipaksakan ke semua baris
        v.setApplyEmbeddedStyles("w".equals(cl));
        v.setApplyEmbeddedFontSizes(false);
        v.setFractionalTextSize(SubtitleView.DEFAULT_TEXT_SIZE_FRACTION * ("s".equals(sz) ? .8f : "l".equals(sz) ? 1.25f : "xl".equals(sz) ? 1.55f : 1));
        v.setBottomPaddingFraction("up".equals(sst.optString("pos")) ? .18f : .08f);
    }

    /** Panel kecil di kanan: ukuran, posisi, latar, warna. Langsung terlihat, disimpan, dan dipakai juga di pemutar web. */
    private void subPanel() {
        if (subBox.getVisibility() == View.VISIBLE) { subBox.setVisibility(View.GONE); return; }
        drawSub();
        subBox.setVisibility(View.VISIBLE);
        pv.hideController();
    }

    private void drawSub() {
        subBox.removeAllViews();
        TextView t = new TextView(this);
        t.setText("Gaya subtitel");
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        subBox.addView(t);
        subRow("sz", "m", "s", "Kecil", "m", "Sedang", "l", "Besar", "xl", "Ekstra");
        subRow("pos", "n", "n", "Bawah", "up", "Lebih atas");
        subRow("bg", "sh", "sh", "Bayangan", "semi", "Tipis", "blk", "Hitam");
        subRow("cl", "w", "w", "Putih", "y", "Kuning", "c", "Biru", "g", "Hijau");
    }

    private void subRow(String key, String def, String... o) {
        LinearLayout r = new LinearLayout(this);
        for (int i = 0; i < o.length; i += 2) {
            final String v = o[i];
            boolean on = v.equals(sst.optString(key, def));
            TextView c = new TextView(this);
            c.setText(o[i + 1]);
            c.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            c.setGravity(Gravity.CENTER);
            c.setMinHeight(dp(40));
            c.setPadding(dp(13), 0, dp(13), 0);
            c.setTextColor(on ? Color.BLACK : Color.WHITE);
            c.setBackground(pill(on ? Color.WHITE : 0x33FFFFFF));
            c.setSelected(on);
            c.setOnClickListener(x -> {
                try { sst.put(key, v); } catch (Exception ignored) {}
                subLook();
                Web.call("sst", sst.toString());
                drawSub();
            });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
            p.rightMargin = dp(8);
            r.addView(c, p);
        }
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
        p.topMargin = dp(10);
        subBox.addView(r, p);
    }

    private GradientDrawable pill(int color) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(24));
        return g;
    }

    /** Pasang jalur SDR ke HDR: decoder -> GPU -> layar. Gagal di langkah mana pun = kembali ke cara biasa. */
    private void startUp() {
        FrameLayout f = pv.findViewById(androidx.media3.ui.R.id.exo_content_frame);
        SurfaceView s = new SurfaceView(this);
        f.addView(s, 0, new FrameLayout.LayoutParams(-1, -1));
        final HdrUp[] me = new HdrUp[1];
        up = me[0] = new HdrUp(s, look, new HdrUp.Host() {
            @Override public void input(android.view.Surface in) { if (up == me[0] && player != null) player.setVideoSurface(in); }
            @Override public void fail(String why) {
                if (up != me[0] || player == null) return;
                canUp = false;
                toast("HP ini belum bisa SDR ke HDR, dipakai warna biasa");
                dress();
            }
        });
    }

    private void toggleUp() {
        if (hdr) { toast("File ini sudah HDR asli"); return; }
        wantUp = !wantUp;
        dress();
        say(wantUp ? "HDR nyala" : "HDR mati");
        Web.call("hdr", String.valueOf(wantUp));
    }

    private PlayerView makePv(int k) {
        PlayerView v = (PlayerView) getLayoutInflater().inflate(k == 2 ? R.layout.pv_none : k == 1 ? R.layout.pv_texture : R.layout.pv_surface, root, false);
        v.setShowSubtitleButton(true);
        v.setShowNextButton(false);
        v.setShowPreviousButton(false);
        v.setKeepScreenOn(true);
        // permukaan diganti saat jendela kecil (mis. video ternyata HDR): tombol pemutar jangan ikut muncul di jendela kecil
        if (Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode()) v.setUseController(false);
        v.setOnTouchListener(new Touch(this, host));
        v.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener) vis -> {
            ctl = vis == View.VISIBLE;
            if (bar != null) bar.setVisibility(vis);
            if (skipBtn != null) skipTick();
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
        kind = 0;
        pv = makePv(0);
        root.addView(pv, new FrameLayout.LayoutParams(-1, -1));

        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int p = dp(12);
        bar.setPadding(p, p, p, p);
        bar.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xB3000000, 0}));
        View back = icon(R.drawable.ic_back, "Kembali", v -> finish());
        title = new TextView(this);
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setSingleLine(true);
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        bar.addView(back, new LinearLayout.LayoutParams(dp(48), dp(48)));
        title.setPadding(dp(6), 0, dp(8), 0);
        bar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        View shot = icon(R.drawable.ic_cam, "Tangkap layar adegan", v -> shot());
        hdrBtn = new TextView(this);
        hdrBtn.setText("HDR");
        hdrBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        hdrBtn.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        hdrBtn.setGravity(Gravity.CENTER);
        hdrBtn.setMinHeight(dp(32));
        hdrBtn.setPadding(dp(12), 0, dp(12), 0);
        hdrBtn.setContentDescription("Jadikan HDR");
        hdrBtn.setOnClickListener(v -> toggleUp());
        bar.addView(hdrBtn);
        TextView aa = new TextView(this);
        aa.setText("Aa");
        aa.setTextColor(Color.WHITE);
        aa.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        aa.setGravity(Gravity.CENTER);
        aa.setMinWidth(dp(48));
        aa.setMinHeight(dp(48));
        ripple(aa);
        aa.setContentDescription("Gaya subtitel");
        aa.setOnClickListener(v -> subPanel());
        bar.addView(aa);
        bar.addView(shot, new LinearLayout.LayoutParams(dp(48), dp(48)));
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
        skipBtn = new TextView(this);
        skipBtn.setTextColor(Color.BLACK);
        skipBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        skipBtn.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        skipBtn.setGravity(Gravity.CENTER);
        skipBtn.setMinHeight(dp(48));
        skipBtn.setPadding(dp(22), 0, dp(22), 0);
        skipBtn.setBackground(pill(Color.WHITE));
        skipBtn.setVisibility(View.GONE);
        skipBtn.setOnClickListener(v -> skipGo());
        FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END);
        sp.setMargins(0, 0, dp(32), dp(104));
        root.addView(skipBtn, sp);
        hud = new TextView(this);
        hud.setTextColor(Color.WHITE);
        hud.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        hud.setPadding(dp(20), dp(10), dp(20), dp(10));
        hud.setBackground(pill(0xB3000000));
        hud.setGravity(Gravity.CENTER_VERTICAL);
        hud.setCompoundDrawablePadding(dp(10));
        hud.setVisibility(View.GONE);
        FrameLayout.LayoutParams hp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        hp.topMargin = dp(64);
        root.addView(hud, hp);
        subBox = new LinearLayout(this);
        subBox.setOrientation(LinearLayout.VERTICAL);
        subBox.setPadding(dp(20), dp(16), dp(12), dp(18));
        GradientDrawable sb = pill(0xE61A1720);
        sb.setCornerRadius(dp(20));
        subBox.setBackground(sb);
        subBox.setClickable(true);
        subBox.setVisibility(View.GONE);
        FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END);
        bp.setMargins(dp(12), dp(16), dp(16), 0);
        root.addView(subBox, bp);
        errBox = new LinearLayout(this);
        errBox.setOrientation(LinearLayout.VERTICAL);
        errBox.setGravity(Gravity.CENTER);
        errBox.setBackgroundColor(0xCC000000);
        errBox.setPadding(dp(32), dp(32), dp(32), dp(32));
        msg = new TextView(this);
        msg.setTextColor(Color.WHITE);
        msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        msg.setGravity(Gravity.CENTER);
        TextView retry = new TextView(this);
        retry.setText("Coba lagi");
        retry.setTextColor(Color.BLACK);
        retry.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        retry.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        retry.setGravity(Gravity.CENTER);
        retry.setMinHeight(dp(48));
        retry.setPadding(dp(28), 0, dp(28), 0);
        retry.setBackground(pill(Color.WHITE));
        retry.setOnClickListener(v -> {
            if (castSes != null && cast != null) { castPos(); cast.getSessionManager().endCurrentSession(true); return; }
            tries = 0; decTry = 0; errBox.setVisibility(View.GONE); player.prepare(); player.play();
        });
        errBox.addView(msg);
        LinearLayout.LayoutParams rl = new LinearLayout.LayoutParams(-2, -2);
        rl.topMargin = dp(16);
        errBox.addView(retry, rl);
        errBox.setVisibility(View.GONE);
        root.addView(errBox, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
    }

    private void ripple(View v) {
        TypedValue t = new TypedValue();
        if (getTheme().resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, t, true)) v.setBackgroundResource(t.resourceId);
    }

    private View icon(int res, String label, View.OnClickListener l) {
        ImageView v = new ImageView(this);
        v.setImageResource(res);
        v.setPadding(dp(12), dp(12), dp(12), dp(12));
        v.setContentDescription(label);
        v.setFocusable(true);
        ripple(v);
        v.setOnClickListener(l);
        return v;
    }

    /** Ukuran jendela kecil selalu siap; di Android 12+ jendelanya mengecil mulus dari posisi video. */
    private PictureInPictureParams.Builder pipParams() {
        VideoSize v = player.getVideoSize();
        float ar = v.width > 0 && v.height > 0 ? (float) v.width / v.height : 16f / 9f;
        ar = Math.max(0.42f, Math.min(2.38f, ar));
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(Math.round(ar * 1000), 1000));
        View f = pv.findViewById(androidx.media3.ui.R.id.exo_content_frame);
        android.graphics.Rect r = new android.graphics.Rect();
        if (f != null && f.getGlobalVisibleRect(r)) b.setSourceRectHint(r);
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(player.isPlaying() && castSes == null);
        return b;
    }

    private void pipReady() {
        if (Build.VERSION.SDK_INT < 31 || player == null) return;
        try { setPictureInPictureParams(pipParams().build()); } catch (Exception ignored) {}
    }

    /** Judul lain diputar saat pemutar masih terbuka (misalnya di jendela kecil): pakai pemutar yang sama. */
    @Override
    protected void onNewIntent(android.content.Intent i) {
        super.onNewIntent(i);
        String j = i.getStringExtra("item");
        if (j == null || player == null) return;
        save(true);
        load(j);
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
        if (up != null && vs.width > 0) {
            up.shot(vs.width, vs.height, b -> {
                if (b != null) new Thread(() -> Shot.save(getApplicationContext(), b, name)).start();
                else toast("Adegan belum bisa ditangkap");
            });
            return;
        }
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
        // (Android 12+ masuk sendiri lewat setAutoEnterEnabled)
        if (Build.VERSION.SDK_INT >= 26 && Build.VERSION.SDK_INT < 31 && player != null && player.isPlaying() && castSes == null) {
            try { enterPictureInPictureMode(pipParams().build()); } catch (Exception ignored) {}
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean pip, Configuration c) {
        super.onPictureInPictureModeChanged(pip, c);
        if (player == null) return;
        // jendela kecilnya ditutup pengguna: pemutar benar-benar selesai, tidak tertinggal di belakang
        if (!pip && getLifecycle().getCurrentState() == androidx.lifecycle.Lifecycle.State.CREATED) { finish(); return; }
        pv.setUseController(!pip);
        bar.setVisibility(pip ? View.GONE : View.VISIBLE);
        if (pip) { hud.setVisibility(View.GONE); subBox.setVisibility(View.GONE); }
        skipTick();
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
        if (player == null) { super.onDestroy(); return; }
        h.removeCallbacksAndMessages(null);
        if (ses != null) { ses.release(); ses = null; }
        if (self == this) self = null;
        save(true);
        if (cast != null) {
            cast.getSessionManager().removeSessionManagerListener(castL, CastSession.class);
            // pemutar ditutup: TV ikut berhenti (videonya dialirkan dari HP)
            if (castSes != null) cast.getSessionManager().endCurrentSession(true);
        }
        castEnd();
        if (player != null) { player.release(); player = null; }
        if (up != null) { up.release(); up = null; }
        open = false;
        Web.call("natClosed", Web.q(ep));
        Web.releaseIfIdle();
        super.onDestroy();
    }
}

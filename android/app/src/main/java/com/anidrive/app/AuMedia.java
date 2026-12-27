package com.anidrive.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

/**
 * Kendali pemutar audio halaman (Music & ASMR) di notifikasi, layar kunci, dan tombol earphone/Bluetooth
 * (Iyos 27 Des: "Kalau keluar masih bisa terputar di latar belakang"). Audionya tetap diputar elemen audio WebView;
 * kelas ini hanya menyalin judul, artis, sampul, dan posisi ke MediaSession Android lalu meneruskan tombol ke halaman
 * lewat window.natAu(perintah). Layanan latarnya BgService (jenis mediaPlayback).
 */
final class AuMedia {
    private AuMedia() {}

    static MediaSession ses;
    static String ti = "", ar = "", al = "", artKey = "";
    static Bitmap art;
    static boolean playing;
    static long pos, dur;
    static float rate = 1f;
    static boolean next = true, prev = true;

    /** Pesan {t:'aum', ti, ar, al, pl, pos, dur, rate, nx, pv, ak, art(base64 JPEG)} dari halaman. Utas UI. */
    static void update(JSONObject m) {
        Context c = Web.ctx != null ? Web.ctx.getApplicationContext() : null;
        if (c == null) return;
        ti = m.optString("ti", ti);
        ar = m.optString("ar", ar);
        al = m.optString("al", al);
        playing = m.optBoolean("pl", playing);
        pos = Math.max(0, (long) (m.optDouble("pos", pos / 1000.0) * 1000));
        dur = Math.max(0, (long) (m.optDouble("dur", dur / 1000.0) * 1000));
        rate = (float) m.optDouble("rate", rate);
        next = m.optBoolean("nx", next);
        prev = m.optBoolean("pv", prev);
        String ak = m.optString("ak", artKey);
        if (!ak.equals(artKey)) {
            artKey = ak;
            art = null;
            String b = m.optString("art", "");
            if (!b.isEmpty()) {
                try {
                    byte[] d = Base64.decode(b.substring(b.indexOf(',') + 1), Base64.DEFAULT);
                    art = BitmapFactory.decodeByteArray(d, 0, d.length);
                } catch (Exception e) { Log.w(Web.TAG, "sampul notifikasi gagal dibaca", e); }
            }
        }
        MediaSession s = session(c);
        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, ti)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, ar)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, al)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, dur > 0 ? dur : -1);
        if (art != null) md.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art).putBitmap(MediaMetadata.METADATA_KEY_ART, art);
        s.setMetadata(md.build());
        long acts = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP;
        if (next) acts |= PlaybackState.ACTION_SKIP_TO_NEXT;
        if (prev) acts |= PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        s.setPlaybackState(new PlaybackState.Builder().setActions(acts)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, pos, playing ? rate : 0f, SystemClock.elapsedRealtime())
                .build());
        BgService.refresh();
    }

    static MediaSession session(Context c) {
        if (ses == null) {
            ses = new MediaSession(c, "AniDriveAudio");
            ses.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { cmd("play"); }
                @Override public void onPause() { cmd("pause"); }
                @Override public void onStop() { cmd("pause"); }
                @Override public void onSkipToNext() { cmd("next"); }
                @Override public void onSkipToPrevious() { cmd("prev"); }
                @Override public void onSeekTo(long p) { cmd("seek:" + (p / 1000.0)); }
            });
        }
        if (!ses.isActive()) ses.setActive(true);
        return ses;
    }

    static void cmd(String c) {
        Web.js("window.natAu&&natAu(" + JSONObject.quote(c) + ")");
    }

    static void release() {
        if (ses != null) {
            try { ses.setActive(false); ses.release(); } catch (Exception ignored) {}
            ses = null;
        }
        art = null;
        artKey = "";
        playing = false;
    }
}

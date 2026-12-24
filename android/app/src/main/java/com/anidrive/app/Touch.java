package com.anidrive.app;

import android.app.Activity;
import android.content.Context;
import android.media.AudioManager;
import android.provider.Settings;
import android.view.GestureDetector;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;

/**
 * Gestur pemutar aplikasi: geser naik/turun di kiri = kecerahan, di kanan = volume; ketuk dua kali di sisi = maju/mundur
 * 10 detik; tahan = kecepatan 2x. Sentuhan yang mulai di tepi layar diabaikan (itu gestur sistem: notifikasi, kembali).
 */
final class Touch extends GestureDetector.SimpleOnGestureListener implements View.OnTouchListener {
    interface Host {
        void tap();
        void doubleTap(int side);
        void hold(boolean on);
        void hud(String text, int icon);
    }

    private final Activity act;
    private final Host host;
    private final AudioManager am;
    private final GestureDetector gd;
    private final float edge;
    private View view;
    /** 0 belum ditentukan, 1 kecerahan, 2 volume, -1 bukan gestur kita. */
    private int mode;
    private float base, moved;
    private boolean held;

    Touch(Activity a, Host h) {
        act = a;
        host = h;
        am = (AudioManager) a.getSystemService(Context.AUDIO_SERVICE);
        gd = new GestureDetector(a, this);
        edge = 44 * a.getResources().getDisplayMetrics().density;
    }

    @Override
    public boolean onTouch(View v, MotionEvent e) {
        view = v;
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { mode = 0; moved = 0; }
        if (e.getPointerCount() > 1) mode = -1;
        gd.onTouchEvent(e);
        int a = e.getActionMasked();
        if ((a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) && held) { held = false; host.hold(false); }
        return true;
    }

    @Override public boolean onDown(MotionEvent e) { return true; }
    @Override public boolean onSingleTapConfirmed(MotionEvent e) { host.tap(); return true; }

    @Override
    public boolean onDoubleTap(MotionEvent e) {
        float x = e.getX() / Math.max(1, view.getWidth());
        host.doubleTap(x < .35f ? -1 : x > .65f ? 1 : 0);
        return true;
    }

    @Override
    public void onLongPress(MotionEvent e) {
        if (mode != 0) return;
        held = true;
        view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
        host.hold(true);
    }

    @Override
    public boolean onScroll(MotionEvent d, MotionEvent e, float dx, float dy) {
        if (d == null || held || mode < 0) return false;
        int w = view.getWidth(), h = view.getHeight();
        if (mode == 0) {
            boolean rim = d.getY() < edge || d.getY() > h - edge || d.getX() < edge || d.getX() > w - edge;
            if (rim || Math.abs(e.getY() - d.getY()) < Math.abs(e.getX() - d.getX()) * 1.2f) { mode = -1; return false; }
            mode = d.getX() < w / 2f ? 1 : 2;
            base = mode == 1 ? brightness() : (float) am.getStreamVolume(AudioManager.STREAM_MUSIC) / Math.max(1, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        }
        moved += dy / Math.max(1, h * .75f);
        float v = Math.max(0, Math.min(1, base + moved));
        // mentok: gerakan balik langsung terasa, tidak harus menebus kelebihan geserannya dulu
        moved = v - base;
        if (mode == 1) {
            WindowManager.LayoutParams p = act.getWindow().getAttributes();
            p.screenBrightness = Math.max(.01f, v);
            act.getWindow().setAttributes(p);
            host.hud(Math.round(v * 100) + "%", R.drawable.ic_sun);
        } else {
            int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            try { am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(v * max), 0); } catch (SecurityException ignored) {}
            host.hud(Math.round(v * 100) + "%", v <= 0 ? R.drawable.ic_mute : R.drawable.ic_vol);
        }
        return true;
    }

    private float brightness() {
        float b = act.getWindow().getAttributes().screenBrightness;
        if (b >= 0) return b;
        // sebagian HP (mis. Xiaomi) memakai skala lebih dari 255 (1023/2047/4095): dulu geseran pertama langsung melompat ke 100%
        try {
            int raw = Settings.System.getInt(act.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS), max = 255;
            try {
                android.content.res.Resources r = android.content.res.Resources.getSystem();
                int id = r.getIdentifier("config_screenBrightnessSettingMaximum", "integer", "android");
                if (id != 0) max = Math.max(max, r.getInteger(id));
            } catch (Exception ignored) {}
            if (raw > max) max = raw <= 1023 ? 1023 : raw <= 2047 ? 2047 : 4095;
            return Math.min(1, raw / (float) max);
        }
        catch (Exception e) { return .5f; }
    }
}

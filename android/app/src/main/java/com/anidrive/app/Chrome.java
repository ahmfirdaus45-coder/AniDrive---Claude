package com.anidrive.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;

/**
 * Layar penuh dari halaman (tombol layar penuh pemutar web) ditangani aplikasi sendiri: tanpa notifikasi Chrome
 * "Untuk keluar dari layar penuh, tarik dari bagian atas layar".
 */
final class Chrome extends WebChromeClient {
    static final int PICK = 41;
    static ValueCallback<Uri[]> pending;
    private View fs;
    private CustomViewCallback fsCb;

    @Override
    public void onShowCustomView(View v, CustomViewCallback cb) {
        MainActivity a = Web.act;
        if (a == null) { cb.onCustomViewHidden(); return; }
        if (fs != null) onHideCustomView();
        fs = v;
        fsCb = cb;
        v.setBackgroundColor(Color.BLACK);
        ((ViewGroup) a.getWindow().getDecorView()).addView(v, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        a.immersive();
    }

    @Override
    public void onHideCustomView() {
        Web.hideView(fs);
        fs = null;
        MainActivity a = Web.act;
        if (a != null) {
            a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            a.immersive();
        }
        if (fsCb != null) { CustomViewCallback c = fsCb; fsCb = null; c.onCustomViewHidden(); }
    }

    boolean inFullscreen() { return fs != null; }

    @Override
    public Bitmap getDefaultVideoPoster() {
        // tanpa ini WebView menggambar ikon play abu-abu di atas video yang belum mulai
        return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
    }

    @Override
    public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
        MainActivity a = Web.act;
        if (a == null) return false;
        if (pending != null) pending.onReceiveValue(null);
        pending = cb;
        try {
            Intent i = p.createIntent();
            if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            a.startActivityForResult(i, PICK);
            return true;
        } catch (ActivityNotFoundException e) {
            pending = null;
            return false;
        }
    }

    static void onPicked(int code, Intent data) {
        if (pending == null) return;
        Uri[] r = null;
        if (code == android.app.Activity.RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                r = new Uri[n];
                for (int i = 0; i < n; i++) r[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) r = new Uri[]{data.getData()};
        }
        pending.onReceiveValue(r);
        pending = null;
    }
}

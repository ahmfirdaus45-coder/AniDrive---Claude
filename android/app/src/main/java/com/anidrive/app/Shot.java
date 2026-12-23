package com.anidrive.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Tangkap layar adegan: simpan gambar ke galeri HP (Pictures/AniDrive). */
final class Shot {
    private Shot() {}

    static void saveB64(String b64, String name) {
        Context c = Web.ctx != null ? Web.ctx.getApplicationContext() : null;
        if (c == null) return;
        byte[] d = Base64.decode(b64, Base64.DEFAULT);
        Bitmap b = BitmapFactory.decodeByteArray(d, 0, d.length);
        if (b != null) save(c, b, name);
    }

    static void save(Context c, Bitmap b, String name) {
        String nm = (name == null || name.isEmpty() ? "AniDrive" : name).replaceAll("[\\\\/:*?\"<>|]", "_")
                + " " + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(new Date()) + ".jpg";
        boolean ok = false;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = c.getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, nm);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/AniDrive");
                Uri u = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (u != null) try (OutputStream o = cr.openOutputStream(u)) { ok = b.compress(Bitmap.CompressFormat.JPEG, 95, o); }
            } else {
                File dir = new File(c.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "AniDrive");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                try (OutputStream o = new FileOutputStream(new File(dir, nm))) { ok = b.compress(Bitmap.CompressFormat.JPEG, 95, o); }
            }
        } catch (Exception ignored) {}
        final boolean fin = ok;
        Web.main.post(() -> Toast.makeText(c, fin ? "Adegan tersimpan di galeri (Pictures/AniDrive)" : "Gagal menyimpan adegan", Toast.LENGTH_SHORT).show());
    }
}

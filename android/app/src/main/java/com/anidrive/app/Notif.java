package com.anidrive.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

/** Notifikasi "Episode baru" (dikirim halaman sesudah daftar Awanku Drive diperbarui). */
final class Notif {
    static final String CH = "new";
    private Notif() {}

    static Context ctx() {
        return Web.ctx != null ? Web.ctx.getApplicationContext() : null;
    }

    static void post(String title, String text, String key) {
        Context c = ctx();
        if (c == null) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Episode baru", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Kabar saat ada episode atau judul baru di Awanku Drive");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class).setData(Uri.parse(Web.HOME))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int id = 1000 + (key == null ? 0 : (key.hashCode() & 0x3fffffff) % 100000);
        PendingIntent pi = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setContentIntent(pi);
        try { nm.notify(id, b.build()); } catch (SecurityException ignored) {}
    }
}

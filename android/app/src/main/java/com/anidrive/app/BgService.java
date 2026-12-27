package com.anidrive.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Menjaga AniDrive tetap hidup selama ada kerja di latar (membuat thumbnail, mengunduh, memutar audio),
 * walau layarnya ditutup atau aplikasinya digeser dari daftar aplikasi terbaru.
 * Kerja yang sedang jalan ditampilkan di notifikasi.
 */
public class BgService extends Service {
    static final String CH = "bg";
    static final int NID = 1;
    private static final Map<String, String> JOBS = new LinkedHashMap<>();
    private static BgService me;
    private PowerManager.WakeLock wl;
    /** startForeground sudah dipanggil; sebelum itu layanan tidak boleh dihentikan (Android menganggapnya galat). */
    private boolean fg;
    private int type = -1;

    /** Mesin tampilan mati: semua kerja yang dijalankannya ikut hilang. */
    static void drop() {
        synchronized (BgService.class) { JOBS.clear(); }
        BgService s = me;
        if (s != null && s.fg) { me = null; s.stopForeground(true); s.stopSelf(); }
    }

    /** Audio dan cast = pemutar media (tanpa batas 6 jam sehari dari Android 15), sisanya = sinkron data. */
    private static synchronized int want() {
        return JOBS.containsKey("au") || JOBS.containsKey("cast") ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
    }

    private void front() {
        try {
            int t = want();
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, build(), t);
            else startForeground(NID, build());
            fg = true;
            type = t;
        } catch (Exception e) {
            // jatah latar habis / dilarang Android: kerja lanjut selama aplikasinya masih terbuka
            Log.w(Web.TAG, "layanan latar ditolak", e);
            stopSelf();
        }
    }

    static synchronized boolean busy() { return !JOBS.isEmpty(); }

    /** k = jenis kerja (th, dl:..., au). Dipanggil di utas UI. */
    static void set(String k, boolean on, String text) {
        Context c = Web.ctx != null ? Web.ctx.getApplicationContext() : null;
        if (c == null) return;
        boolean was;
        synchronized (BgService.class) {
            was = !JOBS.isEmpty();
            if (on) JOBS.put(k, text == null || text.isEmpty() ? "AniDrive bekerja di latar" : text);
            else JOBS.remove(k);
        }
        if ("au".equals(k) && !on) AuMedia.release();
        if (busy()) {
            if (me != null) me.show();
            else if (!was || me == null) {
                try {
                    Intent i = new Intent(c, BgService.class);
                    if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
                } catch (Exception e) {
                    Log.w(Web.TAG, "layanan latar tidak bisa dimulai", e);
                }
            }
        } else if (me != null && me.fg) {
            BgService s = me;
            me = null;
            s.stopForeground(true);
            s.stopSelf();
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        me = this;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Kerja di latar", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Thumbnail, unduhan, dan audio yang tetap jalan saat AniDrive ditutup");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        PowerManager pm = getSystemService(PowerManager.class);
        wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AniDrive:bg");
        wl.setReferenceCounted(false);
        wl.acquire(6 * 60 * 60 * 1000L);
    }

    /** Judul/sampul/status audio berubah: perbarui notifikasi kendali. */
    static void refresh() {
        BgService s = me;
        if (s != null && s.fg) s.show();
    }

    private PendingIntent act(String c, int code) {
        Intent i = new Intent(this, BgService.class).setAction("au:" + c);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent != null ? intent.getAction() : null;
        if (a != null && a.startsWith("au:")) {
            // tombol di notifikasi kendali audio: layanan sudah di depan, cukup teruskan ke halaman
            AuMedia.cmd(a.substring(3));
            if (fg) return START_NOT_STICKY;
        }
        me = this;
        front();
        if (!busy()) { me = null; stopForeground(true); stopSelf(); }
        return START_NOT_STICKY;
    }

    private Notification build() {
        String text;
        synchronized (BgService.class) {
            text = JOBS.isEmpty() ? "AniDrive" : String.join(" · ", JOBS.values());
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        boolean au;
        String other;
        synchronized (BgService.class) {
            au = JOBS.containsKey("au");
            StringBuilder o = new StringBuilder();
            for (Map.Entry<String, String> e : JOBS.entrySet()) if (!"au".equals(e.getKey())) o.append(o.length() > 0 ? " · " : "").append(e.getValue());
            other = o.toString();
        }
        if (au && AuMedia.ses != null) {
            // notifikasi kendali ala aplikasi musik: sampul, judul, artis, sebelumnya · putar/jeda · berikutnya; tampil juga di layar kunci
            b.setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle(AuMedia.ti.isEmpty() ? "AniDrive" : AuMedia.ti)
                    .setContentText(AuMedia.ar)
                    .setContentIntent(pi)
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    .setShowWhen(false)
                    .setVisibility(Notification.VISIBILITY_PUBLIC)
                    .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_previous), "Sebelumnya", act("prev", 11)).build())
                    .addAction(new Notification.Action.Builder(Icon.createWithResource(this, AuMedia.playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play), AuMedia.playing ? "Jeda" : "Putar", act(AuMedia.playing ? "pause" : "play", 12)).build())
                    .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_next), "Berikutnya", act("next", 13)).build())
                    .setStyle(new Notification.MediaStyle().setMediaSession(AuMedia.ses.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
            if (AuMedia.art != null) b.setLargeIcon(AuMedia.art);
            if (!other.isEmpty()) b.setSubText(other);
            return b.build();
        }
        return b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("AniDrive")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pi)
                .build();
    }

    void show() {
        if (fg && type != want()) { front(); return; }
        getSystemService(NotificationManager.class).notify(NID, build());
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // aplikasi digeser dari daftar terbaru: kerja latar tetap jalan sampai selesai
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (me == this) me = null;
        AuMedia.release();
        if (wl != null && wl.isHeld()) wl.release();
        Web.releaseIfIdle();
        super.onDestroy();
    }

    /** Android 15: batas waktu layanan dataSync habis (6 jam/hari) -> berhenti dengan rapi. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        synchronized (BgService.class) { JOBS.clear(); }
        me = null;
        stopForeground(true);
        stopSelf();
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}

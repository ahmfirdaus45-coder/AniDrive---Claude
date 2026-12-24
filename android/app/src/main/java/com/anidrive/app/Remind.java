package com.anidrive.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pengingat tayang tepat waktu. Halaman mengirim daftar lengkap episode yang diingatkan ({key,title,text,at ms});
 * tiap episode jadi satu alarm, jadi kabarnya muncul walau AniDrive ditutup. Daftarnya disimpan supaya bisa
 * dipasang lagi sesudah HP dinyalakan ulang atau aplikasi diperbarui (alarm Android hilang di dua keadaan itu).
 */
public class Remind extends BroadcastReceiver {
    static final String ACT = "com.anidrive.app.REMIND";
    private static final String PREF = "remind", LIST = "list";
    private static final int MAX = 60;

    /** Ganti seluruh daftar. */
    static synchronized void set(Context c, JSONArray list) {
        cancelAll(c);
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length() && keep.length() < MAX; i++) {
            JSONObject o = list.optJSONObject(i);
            if (o != null && o.optLong("at") > now && !o.optString("key").isEmpty()) keep.put(o);
        }
        prefs(c).edit().putString(LIST, keep.toString()).apply();
        plan(c, keep);
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREF, Context.MODE_PRIVATE); }

    private static JSONArray saved(Context c) {
        try { return new JSONArray(prefs(c).getString(LIST, "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    private static PendingIntent pi(Context c, JSONObject o, int flags) {
        Intent i = new Intent(c, Remind.class).setAction(ACT)
                .setData(Uri.parse("remind:" + Uri.encode(o.optString("key"))))
                .putExtra("key", o.optString("key")).putExtra("title", o.optString("title")).putExtra("text", o.optString("text"));
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | flags);
    }

    private static void cancelAll(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        JSONArray l = saved(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            PendingIntent p = o == null ? null : pi(c, o, PendingIntent.FLAG_NO_CREATE);
            if (p != null) { am.cancel(p); p.cancel(); }
        }
    }

    private static void plan(Context c, JSONArray l) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        long now = System.currentTimeMillis();
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o == null || o.optLong("at") <= now) continue;
            PendingIntent p = pi(c, o, PendingIntent.FLAG_UPDATE_CURRENT);
            try {
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, o.optLong("at"), p);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, o.optLong("at"), p);
            } catch (SecurityException e) {
                try { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, o.optLong("at"), p); } catch (Exception x) { Log.w(Web.TAG, "pengingat tidak terpasang", x); }
            }
        }
    }

    @Override
    public void onReceive(Context c, Intent i) {
        Context app = c.getApplicationContext();
        if (ACT.equals(i.getAction())) {
            Notif.post(app, Notif.AIR, i.getStringExtra("title"), i.getStringExtra("text"), i.getStringExtra("key"));
        }
    }

    /** HP dinyalakan ulang / aplikasi diperbarui: pasang lagi alarm yang masih akan datang. */
    public static class Boot extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a))
                plan(c.getApplicationContext(), saved(c.getApplicationContext()));
        }
    }
}

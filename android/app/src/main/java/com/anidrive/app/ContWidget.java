package com.anidrive.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

/** Widget layar utama "Lanjutkan Menonton": sekali ketuk langsung melanjutkan tontonan terakhir. */
public class ContWidget extends AppWidgetProvider {
    static final String PREF = "cont";

    /** Dari halaman: episode yang paling baru ditonton (atau episode berikutnya kalau sudah selesai). */
    static void set(Context c, String ep, String title, String sub, int pct) {
        SharedPreferences.Editor e = c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit();
        e.putString("ep", ep).putString("title", title).putString("sub", sub).putInt("pct", pct).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, ContWidget.class));
        if (ids.length > 0) for (int id : ids) m.updateAppWidget(id, views(c));
    }

    static RemoteViews views(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String ep = p.getString("ep", "");
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cont);
        if (ep.isEmpty()) {
            v.setTextViewText(R.id.w_title, "Buka AniDrive");
            v.setTextViewText(R.id.w_sub, "Belum ada tontonan");
            v.setViewVisibility(R.id.w_prog, View.GONE);
        } else {
            v.setTextViewText(R.id.w_title, p.getString("title", ""));
            v.setTextViewText(R.id.w_sub, p.getString("sub", ""));
            v.setViewVisibility(R.id.w_prog, View.VISIBLE);
            v.setProgressBar(R.id.w_prog, 100, p.getInt("pct", 0), false);
        }
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (!ep.isEmpty()) i.putExtra("resume", ep);
        PendingIntent pi = PendingIntent.getActivity(c, 7, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        v.setOnClickPendingIntent(R.id.w_play, pi);
        return v;
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c));
    }
}

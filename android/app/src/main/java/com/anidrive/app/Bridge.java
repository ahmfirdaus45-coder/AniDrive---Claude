package com.anidrive.app;

import android.content.Intent;
import android.util.Log;

import org.json.JSONObject;

/**
 * Pesan dari halaman AniDrive (window.AniNative.postMessage(JSON)). Dipanggil di utas UI.
 * Halaman -> aplikasi: t = play | ph | pd | pe | bg | thumb | upd | inst | dl | remind | skip | crash | hap
 * Aplikasi -> halaman: window.__aniNat.<fungsi>(...) lewat Web.call.
 */
final class Bridge {
    private Bridge() {}

    static void onMessage(String raw) {
        try {
            JSONObject m = new JSONObject(raw);
            switch (m.optString("t")) {
                case "ph": Pump.onHead(m.getInt("id"), m.optInt("st"), m.optLong("total", -1), m.optString("ct", null)); break;
                case "pd": Pump.onData(m.getInt("id"), m.optString("d")); break;
                case "pe": Pump.onEnd(m.getInt("id"), m.optString("err")); break;
                case "play": play(m); break;
                case "bg": BgService.set(m.optString("k", "x"), m.optBoolean("on"), m.optString("text")); break;
                case "aum": AuMedia.update(m); break;
                case "peek": Peek.ask(m.getInt("cb"), m.getString("src"), m.optDouble("at", 0)); break;
                case "peekx": Peek.close(); break;
                case "thumb": Thumb.grab(m.getInt("cb"), m.getString("src"), m.optDouble("at", 0.3)); break;
                case "upd": Updater.check(m.getInt("cb")); break;
                case "inst": Updater.install(m.getInt("cb")); break;
                case "dl": Dl.start(m.getString("src"), m.optString("name", "video")); break;
                case "notif": Notif.post(m.optString("title"), m.optString("text"), m.optString("key")); break;
                case "remind": if (Web.ctx != null) Remind.set(Web.ctx.getApplicationContext(), m.getJSONArray("list")); break;
                case "skip": PlayerActivity.skipMarks(m.optString("ep"), m.optJSONObject("skip")); break;
                case "crash": if (Web.ctx != null) Web.cb(m.getInt("cb"), new JSONObject().put("ok", true).put("text", App.report(Web.ctx.getApplicationContext()))); break;
                case "mem": if (Web.ctx != null) Web.cb(m.getInt("cb"), App.mem(Web.ctx.getApplicationContext())); break;
                case "hap": if (Web.view != null) Web.view.performHapticFeedback(android.os.Build.VERSION.SDK_INT >= 23 ? android.view.HapticFeedbackConstants.CONTEXT_CLICK : android.view.HapticFeedbackConstants.VIRTUAL_KEY); break;
                case "bgdone": CheckJob.done(); break;
                case "orient": orient(m.optString("m")); break;
                case "shot": Shot.saveB64(m.optString("b64"), m.optString("name")); break;
                case "tg": tg(m); break;
                case "nv": Nv.INSTANCE.cmd(m); break;
                case "tgr": {
                    org.json.JSONArray g = m.optJSONArray("g");
                    long[] a = new long[g == null ? 0 : g.length()];
                    for (int i = 0; i < a.length; i++) a[i] = g.optLong(i);
                    if (a.length == 0 || !Web.biner) Web.reply(m.optInt("id"), 2, 400, "kosong".getBytes());
                    else Tg.ask(m.optInt("id"), a, m.optLong("s"), m.optLong("e"), m.optInt("th") == 1, m.optLong("tm"), m.optInt("img") == 1, m.optInt("w"));
                    break;
                }
                case "cont": if (Web.ctx != null) ContWidget.set(Web.ctx.getApplicationContext(), m.optString("ep"), m.optString("title"), m.optString("sub"), m.optInt("pct")); break;
                default: Log.w(Web.TAG, "pesan tidak dikenal: " + m.optString("t"));
            }
        } catch (Exception e) {
            Log.w(Web.TAG, "pesan rusak", e);
        }
    }

    /** Mesin Telegram asli: pengaturan dari halaman, daftar file, keluar akun. */
    private static void tg(JSONObject m) throws org.json.JSONException {
        switch (m.optString("k")) {
            case "cfg": Tg.configure(m.optInt("apiId"), m.optString("apiHash"), m.optString("ch"), m.optBoolean("on", true)); break;
            case "map": { JSONObject o = m.optJSONObject("m"); if (o != null) Tg.setMap(o); break; }
            case "out": Tg.logOut(); break;
            case "st": Web.call("tgSt", Tg.info().toString()); break;
            case "tap": Tg.tap(m.optString("id"), m.optBoolean("on", true)); break;
            case "warm": Tg.warm(m.optString("id")); break;
            case "pre": Tg.prewarm(m.optString("id"), m.optDouble("at", 0)); break;
            case "csize": Tg.cacheSize(m.optInt("cb")); break;
            case "cclear": Tg.cacheClear(m.optInt("cb")); break;
            default: break;
        }
    }

    /** Pemutar web masuk/keluar layar penuh: layar HP benar-benar diputar (bilah sistem ikut), bukan tampilan diputar CSS. */
    private static void orient(String mode) {
        MainActivity a = Web.act;
        if (a == null) return;
        if ("land".equals(mode)) {
            // USER_LANDSCAPE: dua arah landscape mengikuti sensor, kecuali rotasi otomatis HP dikunci
            a.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_USER_LANDSCAPE);
            a.immersive();
        } else {
            a.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            a.immersive();
        }
    }

    private static void play(JSONObject m) {
        MainActivity a = Web.act;
        if (a == null) return;
        Intent i = new Intent(a, PlayerActivity.class);
        i.putExtra("item", m.toString());
        a.startActivity(i);
    }
}

package com.anidrive.app;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Penanda intro/rekap/outro dari halaman: tanda buatan pengguna, lalu data AniSkip, lalu perkiraan.
 * Aturannya sama dengan skipNow() di pemutar web. Semua waktu dalam detik.
 */
final class SkipMarks {
    static final int OP = 1, RC = 2, ED = 4;
    static final class Hit {
        final int kind; final double to; final String label;
        Hit(int kind, double to, String label) { this.kind = kind; this.to = to; this.label = label; }
    }

    private SkipMarks() {}

    /** Bagian y (op/ed/recap) yang panjang videonya cocok (selisih paling banyak 20 detik). */
    private static JSONObject part(JSONObject m, String y, double dur) {
        JSONArray r = m.optJSONArray("r");
        JSONObject best = null;
        double bd = 1e9;
        for (int i = 0; r != null && i < r.length(); i++) {
            JSONObject x = r.optJSONObject(i);
            if (x == null) continue;
            String k = x.optString("y");
            double l = x.optDouble("l", 0), d = Math.abs(l - dur);
            if (!(k.equals(y) || k.equals("mixed-" + y)) || x.optDouble("e", 0) <= x.optDouble("s", 0) || (l > 0 && d > 20)) continue;
            if (d < bd) { bd = d; best = x; }
        }
        return best;
    }

    private static boolean in(JSONObject x, double t, double lead) {
        return x != null && t >= Math.max(0, x.optDouble("s") - lead) && t < x.optDouble("e") - 2;
    }

    /** used = jenis yang sudah dilewati di episode ini. null = tidak ada yang bisa dilewati sekarang. */
    static Hit at(JSONObject m, double t, double dur, int used) {
        if (m == null || dur <= 0) return null;
        JSONObject im = m.optJSONObject("im"), op = part(m, "op", dur), ed = part(m, "ed", dur), rc = part(m, "recap", dur);
        if ((used & RC) == 0 && in(rc, t, 1)) return new Hit(RC, rc.optDouble("e"), "Lewati Rekap");
        if ((used & OP) == 0) {
            JSONObject a = im != null ? im : op;
            if (a != null) {
                if (in(a, t, 1)) return new Hit(OP, a.optDouble("e"), "Lewati Intro");
            } else if (m.optBoolean("g") && dur > 600 && !(m.optBoolean("one") && dur > 3000) && t >= 5 && t < 180) {
                return new Hit(OP, t + 85, "Lewati Intro");
            }
        }
        if ((used & ED) == 0 && in(ed, t, 0)) return new Hit(ED, ed.optDouble("e"), "Lewati Outro");
        return null;
    }
}

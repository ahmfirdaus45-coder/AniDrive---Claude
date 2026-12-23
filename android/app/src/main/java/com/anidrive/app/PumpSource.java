package com.anidrive.app;

import android.net.Uri;

import androidx.annotation.Nullable;
import androidx.media3.common.C;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.BaseDataSource;
import androidx.media3.datasource.DataSourceException;
import androidx.media3.datasource.DataSpec;

import java.io.IOException;

/** DataSource ExoPlayer yang membaca lewat Pump (alamat video asli ada di parameter "u"). */
@UnstableApi
final class PumpSource extends BaseDataSource {
    static final String SCHEME = "anidrive";
    private Pump pump;
    private Uri uri;
    private byte[] cur;
    private int curPos;
    private long left;
    private boolean opened;

    PumpSource() { super(true); }

    static Uri wrap(String src) {
        return new Uri.Builder().scheme(SCHEME).authority("p").appendQueryParameter("u", src).build();
    }

    @Override
    public long open(DataSpec spec) throws IOException {
        uri = spec.uri;
        transferInitializing(spec);
        String src = spec.uri.getQueryParameter("u");
        if (src == null) throw new IOException("alamat kosong");
        long end = spec.length == C.LENGTH_UNSET ? -1 : spec.position + spec.length - 1;
        pump = Pump.open(src, spec.position, end);
        // Telegram kadang perlu waktu menyambung dulu
        pump.awaitHead(90_000);
        if (pump.status == 416) throw new DataSourceException(PlaybackException.ERROR_CODE_IO_READ_POSITION_OUT_OF_RANGE);
        if (pump.status >= 400) throw new IOException("HTTP " + pump.status);
        if (spec.length != C.LENGTH_UNSET) left = spec.length;
        else if (pump.total >= 0) left = Math.max(0, pump.total - spec.position);
        else left = C.LENGTH_UNSET;
        cur = null;
        curPos = 0;
        opened = true;
        transferStarted(spec);
        return left;
    }

    @Override
    public int read(byte[] buf, int off, int len) throws IOException {
        if (len == 0) return 0;
        if (left == 0) return C.RESULT_END_OF_INPUT;
        if (cur == null || curPos >= cur.length) {
            cur = pump.take(60_000);
            curPos = 0;
            if (cur == Pump.EOF) return C.RESULT_END_OF_INPUT;
        }
        int n = Math.min(len, cur.length - curPos);
        if (left != C.LENGTH_UNSET) n = (int) Math.min(n, left);
        System.arraycopy(cur, curPos, buf, off, n);
        curPos += n;
        if (left != C.LENGTH_UNSET) left -= n;
        bytesTransferred(n);
        return n;
    }

    @Nullable
    @Override
    public Uri getUri() { return uri; }

    @Override
    public void close() {
        if (pump != null) { pump.close(); pump = null; }
        cur = null;
        if (opened) { opened = false; transferEnded(); }
    }
}

package com.anidrive.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.SurfaceTexture;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLExt;
import android.opengl.EGLSurface;
import android.opengl.GLES11Ext;
import android.opengl.GLES30;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.util.Log;
import android.view.Display;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;

import java.nio.ByteBuffer;

/**
 * SDR -> HDR: gambar dari decoder dilewatkan GPU lalu dikirim ke layar sebagai HDR10 sungguhan (BT.2020 PQ, 10-bit).
 * Bagian gelap dan sedang tetap setara SDR (putih acuan 203 nit), bagian terang direntangkan. Seberapa jauh, tergantung
 * terang rata-rata adegan: adegan yang hampir semuanya putih tidak dibuat menyilaukan.
 * Semua kerja GL ada di satu utas sendiri. Kalau HP menolak salah satu langkahnya, fail() dan pemutar kembali ke cara biasa.
 */
final class HdrUp implements SurfaceHolder.Callback {
    interface Host {
        void input(Surface s);
        void fail(String why);
    }
    interface Shot { void done(Bitmap b); }

    private static final int EGL_GL_COLORSPACE = 0x309D, EGL_BT2020_PQ = 0x3340, EGL_ES3 = 0x40;

    private final Host host;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final HandlerThread th = new HandlerThread("hdr-up");
    private final Handler gl;
    private volatile boolean dead;
    private volatile int look;
    private EGLDisplay dpy = EGL14.EGL_NO_DISPLAY;
    private EGLContext ctx = EGL14.EGL_NO_CONTEXT;
    private EGLConfig cfg;
    private EGLSurface pb = EGL14.EGL_NO_SURFACE, win = EGL14.EGL_NO_SURFACE;
    private SurfaceTexture st;
    private Surface in;
    private int tex, avgTex, avgFbo, pAvg, pOut, pShot, w, h;
    private boolean got, primed;
    private final float[] mx = new float[16];

    /** Layar HP bisa HDR10? */
    static boolean can(Context c, Display d) {
        if (Build.VERSION.SDK_INT < 26 || d == null) return false;
        Display.HdrCapabilities k = d.getHdrCapabilities();
        if (k == null) return false;
        for (int t : k.getSupportedHdrTypes())
            if (t == Display.HdrCapabilities.HDR_TYPE_HDR10 || t == Display.HdrCapabilities.HDR_TYPE_HDR10_PLUS) return true;
        return false;
    }

    HdrUp(SurfaceView v, int look, Host host) {
        this.host = host;
        this.look = look;
        th.start();
        gl = new Handler(th.getLooper());
        gl.post(() -> guard(this::setup));
        v.getHolder().addCallback(this);
    }

    void look(int l) { look = l; gl.post(() -> guard(this::draw)); }

    private interface Job { void run() throws Exception; }

    private void guard(Job j) {
        if (dead) return;
        try { j.run(); } catch (Exception e) {
            Log.w(Web.TAG, "SDR ke HDR gagal", e);
            dead = true;
            ui.post(() -> host.fail(String.valueOf(e.getMessage())));
        }
    }

    private static void need(boolean ok, String what) throws Exception {
        if (!ok) throw new Exception(what + " 0x" + Integer.toHexString(EGL14.eglGetError()));
    }

    private void setup() throws Exception {
        dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] v = new int[2];
        need(EGL14.eglInitialize(dpy, v, 0, v, 1), "egl");
        String ext = String.valueOf(EGL14.eglQueryString(dpy, EGL14.EGL_EXTENSIONS));
        need(ext.contains("EGL_EXT_gl_colorspace_bt2020_pq"), "PQ tidak didukung");
        EGLConfig[] cs = new EGLConfig[1];
        int[] n = new int[1];
        int[] at = {EGL14.EGL_RED_SIZE, 10, EGL14.EGL_GREEN_SIZE, 10, EGL14.EGL_BLUE_SIZE, 10, EGL14.EGL_ALPHA_SIZE, 2,
                EGL14.EGL_RENDERABLE_TYPE, EGL_ES3, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT | EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE};
        need(EGL14.eglChooseConfig(dpy, at, 0, cs, 0, 1, n, 0) && n[0] > 0, "10-bit tidak didukung");
        cfg = cs[0];
        ctx = EGL14.eglCreateContext(dpy, cfg, EGL14.EGL_NO_CONTEXT, new int[]{EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE}, 0);
        need(ctx != EGL14.EGL_NO_CONTEXT, "konteks");
        pb = EGL14.eglCreatePbufferSurface(dpy, cfg, new int[]{EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE}, 0);
        need(pb != EGL14.EGL_NO_SURFACE && EGL14.eglMakeCurrent(dpy, pb, pb, ctx), "pbuffer");
        pAvg = prog(AVG);
        pOut = prog(OUT);
        pShot = prog(PASS);
        int[] t = new int[2];
        GLES30.glGenTextures(2, t, 0);
        tex = t[0];
        avgTex = t[1];
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, tex);
        for (int[] p : new int[][]{{GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR}, {GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR},
                {GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE}, {GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE}})
            GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, p[0], p[1]);
        avgFbo = fbo(avgTex, 1, 1);
        st = new SurfaceTexture(tex);
        st.setOnFrameAvailableListener(x -> guard(() -> {
            EGL14.eglMakeCurrent(dpy, win != EGL14.EGL_NO_SURFACE ? win : pb, win != EGL14.EGL_NO_SURFACE ? win : pb, ctx);
            st.updateTexImage();
            got = true;
            draw();
        }), gl);
        in = new Surface(st);
        final Surface s = in;
        ui.post(() -> { if (!dead) host.input(s); });
    }

    private int fbo(int t, int fw, int fh) throws Exception {
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t);
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, fw, fh, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST);
        int[] f = new int[1];
        GLES30.glGenFramebuffers(1, f, 0);
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, f[0]);
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, t, 0);
        need(GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) == GLES30.GL_FRAMEBUFFER_COMPLETE, "fbo");
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        return f[0];
    }

    private int prog(String frag) throws Exception {
        int p = GLES30.glCreateProgram();
        String[] src = {VERT, HEAD + frag};
        int[] kind = {GLES30.GL_VERTEX_SHADER, GLES30.GL_FRAGMENT_SHADER}, ok = new int[1];
        for (int i = 0; i < 2; i++) {
            int s = GLES30.glCreateShader(kind[i]);
            GLES30.glShaderSource(s, src[i]);
            GLES30.glCompileShader(s);
            GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0);
            if (ok[0] == 0) throw new Exception("shader: " + GLES30.glGetShaderInfoLog(s));
            GLES30.glAttachShader(p, s);
        }
        GLES30.glLinkProgram(p);
        GLES30.glGetProgramiv(p, GLES30.GL_LINK_STATUS, ok, 0);
        if (ok[0] == 0) throw new Exception("link: " + GLES30.glGetProgramInfoLog(p));
        return p;
    }

    private void pass(int p, int fb, int pw, int ph) {
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fb);
        GLES30.glViewport(0, 0, pw, ph);
        GLES30.glUseProgram(p);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, tex);
        GLES30.glUniform1i(GLES30.glGetUniformLocation(p, "v"), 0);
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(p, "m"), 1, false, mx, 0);
        // nilai warna sama dengan pilihan Kuat/Ekstra di tempat lain
        int l = look;
        GLES30.glUniform2f(GLES30.glGetUniformLocation(p, "c"), l > 1 ? 1.6f : l > 0 ? 1.4f : 1, l > 1 ? 1.18f : l > 0 ? 1.12f : 1);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
    }

    private void draw() throws Exception {
        if (!got || win == EGL14.EGL_NO_SURFACE || w <= 0) return;
        need(EGL14.eglMakeCurrent(dpy, win, win, ctx), "layar");
        st.getTransformMatrix(mx);
        // terang rata-rata adegan, dihaluskan antar-frame supaya tidak berkedip
        GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glBlendColor(0, 0, 0, primed ? .12f : 1);
        GLES30.glBlendFunc(GLES30.GL_CONSTANT_ALPHA, GLES30.GL_ONE_MINUS_CONSTANT_ALPHA);
        pass(pAvg, avgFbo, 1, 1);
        GLES30.glDisable(GLES30.GL_BLEND);
        primed = true;
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, avgTex);
        GLES30.glUseProgram(pOut);
        GLES30.glUniform1i(GLES30.glGetUniformLocation(pOut, "a"), 1);
        pass(pOut, 0, w, h);
        long ts = st.getTimestamp();
        if (ts > 0) EGLExt.eglPresentationTimeANDROID(dpy, win, ts);
        if (!EGL14.eglSwapBuffers(dpy, win)) dropWin();
    }

    private void dropWin() {
        if (win == EGL14.EGL_NO_SURFACE) return;
        EGL14.eglMakeCurrent(dpy, pb, pb, ctx);
        EGL14.eglDestroySurface(dpy, win);
        win = EGL14.EGL_NO_SURFACE;
    }

    @Override public void surfaceCreated(SurfaceHolder x) {}

    @Override
    public void surfaceChanged(SurfaceHolder x, int f, int nw, int nh) {
        final Surface s = x.getSurface();
        gl.post(() -> guard(() -> {
            if (win == EGL14.EGL_NO_SURFACE) {
                if (!s.isValid()) return;
                win = EGL14.eglCreateWindowSurface(dpy, cfg, s, new int[]{EGL_GL_COLORSPACE, EGL_BT2020_PQ, EGL14.EGL_NONE}, 0);
                need(win != null && win != EGL14.EGL_NO_SURFACE, "permukaan HDR");
            }
            w = nw;
            h = nh;
            draw();
        }));
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder x) {
        // harus benar-benar dilepas sebelum Android membuang permukaannya
        java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1);
        if (!gl.post(() -> { try { dropWin(); } finally { l.countDown(); } })) return;
        try { l.await(1, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
    }

    /** Tangkapan adegan: gambar SDR biasa (dengan warna pilihan), bukan PQ yang akan terlihat pucat di galeri. */
    void shot(int vw, int vh, Shot cb) {
        gl.post(() -> guard(() -> {
            Bitmap b = null;
            if (got) {
                EGLSurface cur = win != EGL14.EGL_NO_SURFACE ? win : pb;
                EGL14.eglMakeCurrent(dpy, cur, cur, ctx);
                st.getTransformMatrix(mx);
                int[] t = new int[1];
                GLES30.glGenTextures(1, t, 0);
                GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
                int f = fbo(t[0], vw, vh);
                pass(pShot, f, vw, vh);
                ByteBuffer d = ByteBuffer.allocateDirect(vw * vh * 4);
                GLES30.glReadPixels(0, 0, vw, vh, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, d);
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
                GLES30.glDeleteFramebuffers(1, new int[]{f}, 0);
                GLES30.glDeleteTextures(1, t, 0);
                d.rewind();
                b = Bitmap.createBitmap(vw, vh, Bitmap.Config.ARGB_8888);
                b.copyPixelsFromBuffer(d);
            }
            final Bitmap r = b;
            ui.post(() -> cb.done(r));
        }));
    }

    void release() {
        dead = true;
        gl.post(() -> {
            try {
                dropWin();
                if (in != null) in.release();
                if (st != null) st.release();
                if (dpy != EGL14.EGL_NO_DISPLAY) {
                    EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
                    if (pb != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, pb);
                    if (ctx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, ctx);
                    EGL14.eglReleaseThread();
                }
            } catch (Exception ignored) {}
            th.quitSafely();
        });
    }

    // ---------- shader ----------
    private static final String VERT = "#version 300 es\n"
            + "uniform mat4 m;out vec2 u;out vec2 q;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));"
            + "q=p;u=(m*vec4(p,0.,1.)).xy;gl_Position=vec4(p*2.-1.,0.,1.);}";
    private static final String HEAD = "#version 300 es\n#extension GL_OES_EGL_image_external_essl3 : require\n"
            + "precision highp float;uniform samplerExternalOES v;uniform mat4 m;uniform vec2 c;in vec2 u;in vec2 q;out vec4 o;\n"
            + "const vec3 L=vec3(.2126,.7152,.0722);\n"
            + "vec3 look(vec3 x){x=mix(vec3(dot(x,L)),x,c.x);return clamp((x-.5)*c.y+.5,0.,1.);}\n";
    /** Rata-rata 12 x 8 titik. */
    private static final String AVG = "void main(){float s=0.;for(int i=0;i<96;i++){vec2 p=(vec2(float(i%12),float(i/12))+.5)/vec2(12.,8.);"
            + "s+=dot(texture(v,(m*vec4(p,0.,1.)).xy).rgb,L);}o=vec4(vec3(s/96.),1.);}";
    private static final String PASS = "void main(){o=vec4(look(texture(v,vec2(m*vec4(q.x,1.-q.y,0.,1.))).rgb),1.);}";
    private static final String OUT = "uniform sampler2D a;\n"
            + "vec3 pq(vec3 n){vec3 y=pow(clamp(n/10000.,0.,1.),vec3(.1593017578125));return pow((.8359375+18.8515625*y)/(1.+18.6875*y),vec3(78.84375));}\n"
            + "void main(){vec3 g=look(texture(v,u).rgb),l=pow(g,vec3(2.2));float s=texture(a,vec2(.5)).r;\n"
            // terang piksel: campuran luma dan kanal tertinggi, jadi warna menyala (api, sihir, lampu) ikut terangkat
            + "float y=mix(dot(g,L),max(g.r,max(g.g,g.b)),.35);\n"
            + "float top=mix(3.4,1.35,smoothstep(.3,.78,s));\n"
            + "float k=mix(1.,top,pow(smoothstep(.5,1.,y),2.2));\n"
            + "vec3 r=mat3(.627404,.069097,.016391,.329283,.919540,.088013,.043313,.011362,.895595)*(l*203.*k);\n"
            // derau setengah tingkat supaya gradasi langit tidak bergaris
            + "float d=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;o=vec4(pq(max(r,0.))+d/1023.,1.);}";
}

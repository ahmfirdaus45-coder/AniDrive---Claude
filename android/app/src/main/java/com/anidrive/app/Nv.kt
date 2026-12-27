package com.anidrive.app

import android.app.PictureInPictureParams
import android.graphics.Bitmap
import android.media.audiofx.LoudnessEnhancer
import android.os.SystemClock
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.Rational
import android.view.Gravity
import android.view.TextureView
import android.view.View
import android.widget.FrameLayout
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.session.MediaSession
import androidx.media3.ui.SubtitleView
import io.github.peerless2012.ass.media.AssHandler
import io.github.peerless2012.ass.media.AssHandlerConfig
import io.github.peerless2012.ass.media.kt.withAssMkvSupport
import io.github.peerless2012.ass.media.kt.withAssSupport
import io.github.peerless2012.ass.media.parser.AssSubtitleParserFactory
import io.github.peerless2012.ass.media.type.AssRenderType
import org.json.JSONArray
import org.json.JSONObject
import java.nio.ByteBuffer

/**
 * Pemutar utama 3.0: ExoPlayer menggambar video DI BAWAH halaman AniDrive. Tampilan pemutar (tombol, panel, gestur,
 * subtitel buatan halaman, Lewati Intro, episode berikutnya, dst.) tetap halaman yang sama persis; hanya gambar dan
 * suaranya yang dikerjakan ExoPlayer (decoder HP + FFmpeg), dan subtitel ASS bawaan file digambar libass (warna,
 * posisi, dan huruf aslinya).
 *
 * Halaman memperlakukan pemutar ini seperti elemen <video> biasa (lihat nvHook di index.html): perintah datang lewat
 * Bridge (t = "nv"), keadaan dikirim balik ke window.__aniNat.nv(...) 4x per detik dan tiap ada perubahan.
 * Gagal memutar -> halaman diberi tahu (gagal) dan memutar ulang lewat pemutar web di detik yang sama.
 */
@UnstableApi
object Nv {
    private const val TAG = "AniNv"
    /** penguat suara (mB): 5.1/7.1 yang diturunkan Android ke stereo +9 dB, stereo +3 dB */
    private const val LOUD_MULTI = 900
    private const val LOUD_STEREO = 300
    private val h = Handler(Looper.getMainLooper())
    private var act: MainActivity? = null
    private var root: FrameLayout? = null
    private var box: FrameLayout? = null
    private var tv: TextureView? = null
    private var subs: SubtitleView? = null
    private var player: ExoPlayer? = null
    private var ass: AssHandler? = null
    private var ses: MediaSession? = null
    private var ep = ""
    private var item: JSONObject? = null
    /** kotak video di layar (piksel), cara isi (contain/cover), terlihat atau tidak */
    private var rx = 0f; private var ry = 0f; private var rw = 0f; private var rh = 0f
    private var cover = false
    private var vis = false
    private var pip = false
    private var bg = 0xFF0F0C14.toInt()
    private var vw = 0; private var vh = 0; private var par = 1f
    /** subtitel yang digambar libass: id trek (nomor trek MKV atau "x..." untuk file .ass), null = mati */
    private var wantSub: String? = null
    private var tries = 0
    private var okAt = 0L
    private var lastJson = ""
    private var seekN = 0
    @Volatile private var playing = false

    @JvmStatic fun active() = player != null && vis

    @JvmStatic fun isPlaying() = playing

    @JvmStatic fun attach(a: MainActivity, r: FrameLayout) {
        act = a
        root = r
        val b = box ?: FrameLayout(a).also { f ->
            f.clipChildren = true
            f.visibility = View.GONE
            f.setBackgroundColor(Color.BLACK)
            val t = TextureView(a)
            f.addView(t, FrameLayout.LayoutParams(-1, -1, Gravity.CENTER))
            val s = SubtitleView(a)
            f.addView(s, FrameLayout.LayoutParams(-1, -1, Gravity.CENTER))
            tv = t; subs = s; filterK = ""
            box = f
        }
        (b.parent as? FrameLayout)?.removeView(b)
        r.addView(b, 0, FrameLayout.LayoutParams(0, 0))
        player?.setVideoTextureView(tv)
        layout()
    }

    /** WebView dibuat ulang (mesin tampilan mati): video tetap di bawah halaman. */
    @JvmStatic fun below() {
        val b = box ?: return
        val r = root ?: return
        r.removeView(b)
        r.addView(b, 0, b.layoutParams)
    }

    @JvmStatic fun detach(a: MainActivity) {
        if (act !== a) return
        stop(false)
        ses?.release(); ses = null
        try { loud?.release() } catch (e: Exception) {}
        loud = null; loudSes = 0; loudCh = -1
        ass?.release(); ass = null
        player?.release(); player = null
        (box?.parent as? FrameLayout)?.removeView(box)
        box = null; tv = null; subs = null; act = null; root = null
    }

    private fun make(a: MainActivity): ExoPlayer {
        player?.let { return it }
        val rf = DefaultRenderersFactory(a)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
            .setEnableDecoderFallback(true)
        // CUES: libass menggambar subtitel jadi gambar di SubtitleView, tanpa jalur efek video GL (lebih ringan; jalur
        // efek membuat HP virtual tanpa GPU mati dan menambah satu lintasan GPU per frame)
        val handler = AssHandler(AssRenderType.CUES, AssHandlerConfig())
        val pf = AssSubtitleParserFactory(handler)
        val msf = DefaultMediaSourceFactory({ PumpSource() }, DefaultExtractorsFactory().withAssMkvSupport(pf, handler))
        msf.setSubtitleParserFactory(pf)
        val p = ExoPlayer.Builder(a)
            .setMediaSourceFactory(msf)
            .setRenderersFactory(rf.withAssSupport(handler))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
            .setHandleAudioBecomingNoisy(true)
            // penyangga di memori dibatasi 96 MB (dulu 192 MB dan boleh lebih): mesin Telegram asli sudah menyimpan 48 MB
            // di depan posisi tonton di penyimpanan HP. Memori aplikasi yang besar ikut membuat Android mematikan mesin tampilan.
            // minimal 60 dtk di depan selalu diisi (dulu 30 dtk, berhenti di 96 MB); maks. 128 MB di memori
            // 3.4: maks. 64 MB di memori (3.3: 128 MB, 30 dtk mundur): bagian di depan posisi tonton sudah disimpan mesin
            // Telegram di penyimpanan HP (jendela 48 MB yang terus ditambah), jadi penyangga memori besar hanya menambah
            // tekanan memori aplikasi (laporan 25 Des: aplikasi 447 dari 512 MB)
            .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(40_000, 120_000, 1_000, 2_000)
                .setTargetBufferBytes(64 shl 20).setPrioritizeTimeOverSizeThresholds(false)
                .setBackBuffer(10_000, true).build())
            .build()
        subs?.withAssSupport(handler)
        handler.init(p)
        p.setVideoTextureView(tv)
        // subtitel teks (SRT, VTT, terjemahan) tetap digambar halaman; ExoPlayer hanya menggambar ASS lewat libass
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(st: Int) {
                if (st == Player.STATE_READY && okAt == 0L) okAt = System.currentTimeMillis()
                report(true)
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) { playing = isPlaying; pipParams(); report(true) }
            override fun onPlayWhenReadyChanged(pw: Boolean, reason: Int) { report(true) }
            override fun onPositionDiscontinuity(o: Player.PositionInfo, n: Player.PositionInfo, reason: Int) {
                if (reason == Player.DISCONTINUITY_REASON_SEEK) seekN++
                report(true)
            }
            override fun onVideoSizeChanged(v: VideoSize) {
                vw = v.width; vh = v.height; par = if (v.pixelWidthHeightRatio > 0) v.pixelWidthHeightRatio else 1f
                layout(); pipParams(); report(true)
            }
            override fun onTracksChanged(t: Tracks) { applySub(); sendTracks(t); boost(t) }
            override fun onAudioSessionIdChanged(id: Int) { boost(p.currentTracks) }
            override fun onCues(g: androidx.media3.common.text.CueGroup) { subs?.setCues(g.cues) }
            override fun onPlayerError(e: PlaybackException) { failed(e) }
        })
        ses = try { MediaSession.Builder(a, p).setId("nv").build() } catch (e: Exception) { null }
        ass = handler
        player = p
        return p
    }

    private var loud: LoudnessEnhancer? = null
    private var loudSes = 0
    private var loudCh = -1

    /**
     * Suara lebih keras (laporan Iyos 25 Des: "pelan banget padahal udah di full"). Audio 5.1/7.1 diturunkan Android ke
     * 2 kanal dengan dinormalkan, jadi dialog jauh lebih pelan daripada di pemutar web; stereo juga sedikit dinaikkan.
     * LoudnessEnhancer punya pembatas sendiri, jadi suara tidak pecah. Gagal dibuat = suara apa adanya.
     */
    private fun boost(t: Tracks) {
        val p = player ?: return
        var ch = 0
        for (g in t.groups) if (g.type == C.TRACK_TYPE_AUDIO && g.isSelected)
            for (i in 0 until g.length) if (g.isTrackSelected(i)) ch = g.getTrackFormat(i).channelCount
        val sid = p.audioSessionId
        if (sid == C.AUDIO_SESSION_ID_UNSET || ch <= 0) return
        if (loud != null && loudSes == sid && loudCh == ch) return
        try {
            if (loud == null || loudSes != sid) { loud?.release(); loud = LoudnessEnhancer(sid); loudSes = sid }
            loud?.setTargetGain(if (ch > 2) LOUD_MULTI else LOUD_STEREO)
            loud?.enabled = true
            loudCh = ch
        } catch (e: Exception) { Log.w(TAG, "penguat suara", e); try { loud?.release() } catch (x: Exception) {}; loud = null; loudSes = 0 }
    }

    // ---------------- perintah dari halaman ----------------
    @JvmStatic fun cmd(m: JSONObject) {
        val a = act ?: return
        try {
            when (m.optString("k")) {
                "load" -> load(a, m)
                "play" -> player?.play()
                "pause" -> player?.pause()
                "seek" -> player?.seekTo((m.optDouble("at", 0.0) * 1000).toLong().coerceAtLeast(0))
                "rate" -> player?.setPlaybackSpeed(m.optDouble("r", 1.0).toFloat().coerceIn(0.25f, 4f))
                "vol" -> player?.volume = if (m.optBoolean("m")) 0f else m.optDouble("v", 1.0).toFloat().coerceIn(0f, 1f)
                "rect" -> rect(m)
                "filter" -> filter(m.optString("f"), m.optBoolean("sr"))
                "sub" -> { wantSub = if (m.isNull("id")) null else m.optString("id").ifEmpty { null }; applySub() }
                "aud" -> pickAudio(m.optInt("i"))
                "stop" -> stop(true)
                "shot" -> shot(m.optString("name", "AniDrive"))
                "amb" -> amb(m.optInt("id"))
                "pip" -> enterPip()
            }
        } catch (e: Exception) { Log.w(TAG, "perintah " + m.optString("k"), e) }
    }

    private fun load(a: MainActivity, m: JSONObject) {
        val p = make(a)
        item = m
        ep = m.optString("ep")
        tries = 0; okAt = 0; seekN = 0; wantSub = null; vw = 0; vh = 0
        p.setMediaItem(media(m), (m.optDouble("at", 0.0) * 1000).toLong())
        p.setPlaybackSpeed(m.optDouble("rate", 1.0).toFloat())
        p.volume = if (m.optBoolean("mu")) 0f else m.optDouble("vol", 1.0).toFloat()
        p.prepare()
        p.playWhenReady = m.optBoolean("go", true)
        h.removeCallbacks(tick)
        h.post(tick)
    }

    private fun media(m: JSONObject): MediaItem {
        val b = MediaItem.Builder().setUri(PumpSource.wrap(m.optString("src")))
            .setMediaMetadata(androidx.media3.common.MediaMetadata.Builder().setTitle(m.optString("title")).setArtist("AniDrive").build())
        val ext = m.optJSONArray("ext") ?: JSONArray()
        val l = ArrayList<MediaItem.SubtitleConfiguration>()
        for (i in 0 until minOf(ext.length(), 8)) {
            val f = ext.optJSONObject(i) ?: continue
            if (f.optString("src").isEmpty()) continue
            l.add(MediaItem.SubtitleConfiguration.Builder(PumpSource.wrap(f.optString("src")))
                .setId(f.optString("id")).setMimeType(MimeTypes.TEXT_SSA)
                .setLabel(f.optString("label", "Subtitel")).setLanguage(f.optString("lang", "und")).build())
        }
        return b.setSubtitleConfigurations(l).build()
    }

    @JvmStatic fun stop(hide: Boolean) {
        h.removeCallbacks(tick)
        player?.stop()
        player?.clearMediaItems()
        playing = false
        ep = ""
        ambLast = null
        if (hide) { vis = false; layout() }
    }

    /** Gagal memutar: koneksi putus dicoba lagi beberapa kali, selain itu halaman memutar lewat pemutar web. */
    private fun failed(e: PlaybackException) {
        val why = e.toString() + " " + e.cause
        Log.w(TAG, "gagal: $why")
        val net = e.errorCode in 2000..2999 && !why.contains("HTTP 404") && !why.contains("HTTP 416")
        if (okAt > 0 && System.currentTimeMillis() - okAt > 60_000) tries = 0
        if (net && tries < 5) {
            val p = player ?: return
            h.postDelayed({ if (player === p && ep.isNotEmpty()) p.prepare() }, 700L shl tries++)
            return
        }
        val pos = player?.currentPosition ?: 0
        val e2 = ep
        stop(false)
        Web.call("nvFail", Web.q(e2) + "," + (pos / 1000.0) + "," + Web.q(e.errorCodeName + (if (why.contains("404")) " 404" else "")))
    }

    private val tick = object : Runnable {
        override fun run() {
            report(false)
            if (player != null && ep.isNotEmpty()) h.postDelayed(this, 250)
        }
    }

    private fun report(force: Boolean) {
        val p = player ?: return
        if (ep.isEmpty()) return
        val st = p.playbackState
        val d = p.duration
        val c = p.videoDecoderCounters
        val o = JSONObject()
            .put("ep", ep)
            .put("t", p.currentPosition / 1000.0)
            .put("d", if (d == C.TIME_UNSET) 0.0 else d / 1000.0)
            .put("p", !p.playWhenReady)
            .put("s", st)
            .put("b", st == Player.STATE_BUFFERING)
            .put("e", st == Player.STATE_ENDED)
            .put("w", if (par > 1f) Math.round(vw * par) else vw)
            .put("h", if (par in 0.01f..0.999f) Math.round(vh / par) else vh)
            .put("r", p.playbackParameters.speed.toDouble())
            .put("k", seekN)
            .put("bf", p.bufferedPosition / 1000.0)
            .put("sr", sharp)
        if (c != null) o.put("tf", c.renderedOutputBufferCount + c.droppedBufferCount).put("df", c.droppedBufferCount)
        val j = o.toString()
        if (!force && j == lastJson) return
        lastJson = j
        Web.call("nv", j)
    }

    private fun sendTracks(t: Tracks) {
        val a = JSONArray()
        for (g in t.groups) {
            if (g.type != C.TRACK_TYPE_AUDIO) continue
            for (i in 0 until g.length) {
                val f = g.getTrackFormat(i)
                a.put(JSONObject().put("l", f.label ?: "").put("lang", f.language ?: "").put("on", g.isTrackSelected(i)))
            }
        }
        Web.call("nvTracks", JSONObject().put("aud", a).toString())
    }

    private fun pickAudio(n: Int) {
        val p = player ?: return
        var k = 0
        for (g in p.currentTracks.groups) {
            if (g.type != C.TRACK_TYPE_AUDIO) continue
            for (i in 0 until g.length) {
                if (k++ == n) {
                    p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
                        .setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i)).build()
                    return
                }
            }
        }
    }

    /** Pilih trek subtitel ASS untuk libass. Nomor trek MKV dicocokkan dengan id format ExoPlayer (bisa berawalan "1:"). */
    private fun applySub() {
        val p = player ?: return
        val want = wantSub
        val b = p.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_TEXT)
        if (want == null) {
            p.trackSelectionParameters = b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
            return
        }
        if (BuildConfig.UJI) Log.i(TAG, "subtitel diminta $want, trek teks: " + p.currentTracks.groups.filter { it.type == C.TRACK_TYPE_TEXT }
            .joinToString { g -> (0 until g.length).joinToString { i -> g.getTrackFormat(i).let { f -> "${f.id}/${f.sampleMimeType}/${f.codecs}" } } })
        for (g in p.currentTracks.groups) {
            if (g.type != C.TRACK_TYPE_TEXT) continue
            for (i in 0 until g.length) {
                val id = g.getTrackFormat(i).id ?: continue
                if (id == want || id.endsWith(":$want")) {
                    p.trackSelectionParameters = b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                        .setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, i)).build()
                    subSay(want, true)
                    return
                }
            }
        }
        // treknya belum terbaca (MKV baru dibuka): dicoba lagi saat daftar trek berubah. Sudah terbaca tapi tak ada:
        // halaman yang menggambar subtitelnya sendiri
        if (!p.currentTracks.isEmpty) subSay(want, false)
    }

    private var subTold = ""
    private fun subSay(want: String, ok: Boolean) {
        val k = "$ep|$want|$ok"
        if (k == subTold) return
        subTold = k
        Web.call("nvSub", if (ok) "true" else "false")
    }

    // ---------------- tata letak ----------------
    private fun rect(m: JSONObject) {
        val d = m.optDouble("dpr", 1.0).toFloat()
        rx = m.optDouble("x").toFloat() * d; ry = m.optDouble("y").toFloat() * d
        rw = m.optDouble("w").toFloat() * d; rh = m.optDouble("h").toFloat() * d
        cover = m.optString("fit") == "cover"
        vis = m.optBoolean("vis") && ep.isNotEmpty()
        m.optString("bg").takeIf { it.startsWith("#") || it.startsWith("rgb") }?.let { parseColor(it)?.let { c -> bg = c } }
        layout()
    }

    private fun parseColor(s: String): Int? = try {
        if (s.startsWith("#")) Color.parseColor(if (s.length == 4) "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] else s)
        else {
            val n = Regex("[\\d.]+").findAll(s).map { it.value.toFloat() }.toList()
            if (n.size >= 3 && (n.size < 4 || n[3] > 0.5f)) Color.rgb(n[0].toInt(), n[1].toInt(), n[2].toInt()) else null
        }
    } catch (e: Exception) { null }

    private fun layout() {
        val b = box ?: return
        val r = root ?: return
        val w = Web.view
        val show = vis && player != null
        // warna latar diubah hanya kalau berubah: tiap panggilan membuat WebView menyusun ulang lapisannya
        val k = (if (show) 1L shl 32 else 0L) or (bg.toLong() and 0xFFFFFFFFL) or (System.identityHashCode(w).toLong() shl 33)
        if (k != bgK) {
            bgK = k
            if (show) {
                r.setBackgroundColor(bg)
                w?.setBackgroundColor(Color.TRANSPARENT)
            } else {
                w?.setBackgroundColor(0xFF0F0C14.toInt())
                r.setBackgroundColor(0xFF0F0C14.toInt())
            }
        }
        val vv = if (show) View.VISIBLE else View.GONE
        if (b.visibility != vv) b.visibility = vv
        if (!show) return
        val lp = b.layoutParams as FrameLayout.LayoutParams
        val bw: Int; val bh: Int
        if (pip) { bw = r.width; bh = r.height; b.translationX = 0f; b.translationY = 0f }
        else { bw = Math.round(rw); bh = Math.round(rh); b.translationX = rx; b.translationY = ry }
        if (lp.width != bw || lp.height != bh || lp.gravity != (Gravity.TOP or Gravity.START)) {
            lp.width = bw; lp.height = bh; lp.gravity = Gravity.TOP or Gravity.START
            b.layoutParams = lp
        }
        // isi kotak: utuh (contain) atau penuh terpotong (cover = zoom pemutar web), menurut ukuran video
        val t = tv ?: return
        val ar = if (vw > 0 && vh > 0) vw * par / vh else 16f / 9f
        var cw = bw.toFloat(); var ch = cw / ar
        val fill = cover && !pip
        if ((ch > bh) != fill) { ch = bh.toFloat(); cw = ch * ar }
        // subtitel tidak ikut diperbesar saat zoom (sama dengan #asub halaman): selalu seukuran video utuh di dalam kotak
        var sw = bw.toFloat(); var sh = sw / ar
        if (sh > bh) { sh = bh.toFloat(); sw = sh * ar }
        for ((v, fw, fh) in listOfNotNull(Triple(t, cw, ch), subs?.let { Triple(it, sw, sh) })) {
            val p = v.layoutParams as FrameLayout.LayoutParams
            val iw = Math.round(fw); val ih = Math.round(fh)
            if (p.width != iw || p.height != ih) { p.width = iw; p.height = ih; p.gravity = Gravity.CENTER; v.layoutParams = p }
        }
    }

    /** Filter warna yang sama dengan pemutar web (vivid selalu aktif, kecerahan dari geser kiri): brightness/saturate/contrast. */
    private var filterK = ""
    private var bgK = 0L

    /** pertajam (pilihan "Resolusi super" di halaman) sedang dipakai ExoPlayer */
    @Volatile private var sharp = false

    private fun filter(css: String, sr: Boolean = false) {
        val t = tv ?: return
        fun num(k: String): Float? = Regex("$k\\(([\\d.]+)\\)").find(css)?.groupValues?.get(1)?.toFloatOrNull()
        val br = num("brightness") ?: 1f
        val sa = num("saturate") ?: 1f
        val co = num("contrast") ?: 1f
        // lapisan GPU hanya dibuat ulang kalau nilainya berubah (gaya <video> berubah sering)
        val k = "$br|$sa|$co|$sr"
        if (k == filterK) return
        filterK = k
        val plain = br == 1f && sa == 1f && co == 1f
        // Android 13+: warna dan pertajam digambar GPU lewat RenderEffect pada TextureView, di resolusi layar (sama dengan
        // "Resolusi super" pemutar web, yang dulu tidak berlaku sama sekali untuk ExoPlayer: laporan Iyos 27 Des "kurang jernih")
        if (Build.VERSION.SDK_INT >= 33 && (sr || sharp)) {
            if (renderFx(t, if (plain) null else matrix(br, sa, co), sr)) return
        }
        if (Build.VERSION.SDK_INT >= 31) try { t.setRenderEffect(null) } catch (e: Throwable) {}
        sharp = false
        if (plain) { t.setLayerType(View.LAYER_TYPE_NONE, null); return }
        t.setLayerType(View.LAYER_TYPE_HARDWARE, Paint().apply { colorFilter = ColorMatrixColorFilter(matrix(br, sa, co)) })
    }

    private fun matrix(br: Float, sa: Float, co: Float): ColorMatrix {
        val m = ColorMatrix()
        m.setSaturation(sa)
        val off = (0.5f - 0.5f * co) * 255f
        m.postConcat(ColorMatrix(floatArrayOf(co, 0f, 0f, 0f, off, 0f, co, 0f, 0f, off, 0f, 0f, co, 0f, off, 0f, 0f, 0f, 1f, 0f)))
        m.postConcat(ColorMatrix(floatArrayOf(br, 0f, 0f, 0f, 0f, 0f, br, 0f, 0f, 0f, 0f, 0f, br, 0f, 0f, 0f, 0f, 0f, 1f, 0f)))
        return m
    }

    /**
     * Pertajam adaptif (seperti AMD CAS): tiap piksel dibandingkan 4 tetangganya, tepi dipertegas tanpa membuat garis putih
     * di sekelilingnya, bagian datar (langit, kulit) tidak diubah. Dijalankan di resolusi layar sesudah video diperbesar.
     */
    private const val CAS = """
uniform shader content;
uniform float amt;
half4 main(float2 p) {
    half4 c = content.eval(p);
    half3 n = content.eval(p + float2(0.0, -1.0)).rgb;
    half3 s = content.eval(p + float2(0.0, 1.0)).rgb;
    half3 e = content.eval(p + float2(1.0, 0.0)).rgb;
    half3 w = content.eval(p + float2(-1.0, 0.0)).rgb;
    half3 mn = min(c.rgb, min(min(n, s), min(e, w)));
    half3 mx = max(c.rgb, max(max(n, s), max(e, w)));
    half3 a = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, half3(0.0001)), 0.0, 1.0));
    half3 k = -a * half(amt);
    half3 r = (c.rgb + k * (n + s + e + w)) / (1.0 + 4.0 * k);
    return half4(clamp(r, 0.0, 1.0), c.a);
}
"""
    private var casShader: Any? = null

    @androidx.annotation.RequiresApi(33)
    private fun renderFx(t: TextureView, m: ColorMatrix?, sr: Boolean): Boolean = try {
        t.setLayerType(View.LAYER_TYPE_NONE, null)
        val col = m?.let { android.graphics.RenderEffect.createColorFilterEffect(ColorMatrixColorFilter(it)) }
        val fx = if (sr) {
            val sh = (casShader as? android.graphics.RuntimeShader) ?: android.graphics.RuntimeShader(CAS).also { casShader = it }
            sh.setFloatUniform("amt", 0.18f)
            val sharpFx = android.graphics.RenderEffect.createRuntimeShaderEffect(sh, "content")
            if (col != null) android.graphics.RenderEffect.createChainEffect(sharpFx, col) else sharpFx
        } else col
        t.setRenderEffect(fx)
        sharp = sr
        true
    } catch (e: Throwable) {
        Log.w(TAG, "pertajam", e)
        sharp = false
        try { t.setRenderEffect(null) } catch (x: Throwable) {}
        false
    }

    // ---------------- tangkap adegan & ambient ----------------
    private fun shot(name: String) {
        val t = tv ?: return
        if (vw <= 0) { Web.call("nvShotFail", ""); return }
        val bmp = t.getBitmap(vw, vh) ?: run { Web.call("nvShotFail", ""); return }
        val ctx = act?.applicationContext ?: return
        Thread { Shot.save(ctx, bmp, name) }.start()
    }

    /** 32x18 piksel gambar saat ini untuk mode ambient halaman (RGBA, dibalas biner). */
    private var ambBmp: Bitmap? = null
    private var ambAt = 0L
    private var ambLast: ByteArray? = null

    /** Cahaya ambient: gambar video 32x18, diambil paling sering tiap 0,9 detik (membaca piksel dari GPU itu mahal). */
    private fun amb(id: Int) {
        val now = SystemClock.elapsedRealtime()
        ambLast?.let { if (now - ambAt < 900) { Web.reply(id, 1, 0.0, it); return } }
        val t = tv
        if (t == null || vw <= 0 || !t.isAvailable) { Web.reply(id, 2, 404.0, "kosong".toByteArray()); return }
        val bmp = ambBmp ?: Bitmap.createBitmap(32, 18, Bitmap.Config.ARGB_8888).also { ambBmp = it }
        try { t.getBitmap(bmp) } catch (e: Exception) { Web.reply(id, 2, 500.0, "gagal".toByteArray()); return }
        val px = IntArray(32 * 18)
        bmp.getPixels(px, 0, 32, 0, 0, 32, 18)
        val out = ByteBuffer.allocate(px.size * 4)
        for (c in px) out.put((c shr 16 and 255).toByte()).put((c shr 8 and 255).toByte()).put((c and 255).toByte()).put(255.toByte())
        ambAt = now; ambLast = out.array()
        Web.reply(id, 1, 0.0, out.array())
    }

    // ---------------- jendela kecil ----------------
    private fun pipParams() {
        val a = act ?: return
        if (Build.VERSION.SDK_INT < 26) return
        try {
            val b = PictureInPictureParams.Builder().setAspectRatio(ratio())
            if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(playing && vis)
            a.setPictureInPictureParams(b.build())
        } catch (e: Exception) { Log.w(TAG, "pip", e) }
    }

    private fun ratio(): Rational {
        var ar = if (vw > 0 && vh > 0) vw * par / vh else 16f / 9f
        ar = ar.coerceIn(0.42f, 2.38f)
        return Rational(Math.round(ar * 1000), 1000)
    }

    @JvmStatic fun enterPip(): Boolean {
        val a = act ?: return false
        if (Build.VERSION.SDK_INT < 26 || !playing || !vis) return false
        return try { a.enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(ratio()).build()) } catch (e: Exception) { false }
    }

    /** Di jendela kecil hanya video yang tampil (tanpa tombol halaman), seperti pemutar asli. */
    @JvmStatic fun onPip(on: Boolean) {
        pip = on
        Web.view?.visibility = if (on && vis) View.INVISIBLE else View.VISIBLE
        layout()
    }
}

package com.anidrive.app

import android.app.AlertDialog
import android.content.Context
import android.os.Build
import android.os.StatFs
import android.os.SystemClock
import android.text.InputType
import android.util.Log
import android.widget.EditText
import android.widget.Toast
import dev.g000sha256.tdl.TdlClient
import dev.g000sha256.tdl.TdlResult
import dev.g000sha256.tdl.dto.AuthorizationState
import dev.g000sha256.tdl.dto.AuthorizationStateClosed
import dev.g000sha256.tdl.dto.AuthorizationStateReady
import dev.g000sha256.tdl.dto.AuthorizationStateWaitOtherDeviceConfirmation
import dev.g000sha256.tdl.dto.AuthorizationStateWaitPassword
import dev.g000sha256.tdl.dto.AuthorizationStateWaitPhoneNumber
import dev.g000sha256.tdl.dto.AuthorizationStateWaitTdlibParameters
import dev.g000sha256.tdl.dto.ChatList
import dev.g000sha256.tdl.dto.ChatListArchive
import dev.g000sha256.tdl.dto.ChatListMain
import dev.g000sha256.tdl.dto.File
import dev.g000sha256.tdl.dto.FileType
import dev.g000sha256.tdl.dto.MessageAnimation
import dev.g000sha256.tdl.dto.MessageAudio
import dev.g000sha256.tdl.dto.MessageDocument
import dev.g000sha256.tdl.dto.MessagePhoto
import dev.g000sha256.tdl.dto.MessageVideo
import dev.g000sha256.tdl.dto.Thumbnail
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap

/**
 * Mesin Telegram asli (TDLib, mesin C++ yang sama dengan aplikasi Telegram resmi) untuk mengambil isi file Awanku Drive:
 * video, gambar, subtitel. Dulu semua byte diambil oleh GramJS (JavaScript) di dalam WebView lalu dioper bolak-balik
 * halaman -> service worker -> aplikasi. Sekarang diambil langsung di sini: unduhan paralel, disimpan di penyimpanan HP,
 * dan tidak membebani tampilan.
 *
 * Login: sesi Telegram sendiri (perangkat "AniDrive Android"), disambungkan otomatis lewat sesi AniDrive yang sudah ada
 * dengan cara yang sama seperti scan QR (halaman menerima tautan login dan menyetujuinya lewat GramJS). Tidak pernah
 * meminta kode SMS. Daftar file, riwayat, dan semua tulisan tetap lewat GramJS seperti sebelumnya.
 *
 * Kalau mesin ini belum siap atau gagal, semua permintaan jatuh ke jalur lama (GramJS) tanpa terlihat pengguna.
 */
object Tg {
    private const val TAG = "AniTg"
    /** Jangkauan unduhan di depan posisi baca (dipindah lagi saat posisi baca mendekati ujungnya). */
    private const val WINDOW = 48L shl 20
    private const val REFILL = 16L shl 20
    private const val PIECE = 1L shl 20
    /**
     * Tak ada byte baru di posisi baca selama KICK ms: unduhan diminta ulang dari posisi itu (sering macet karena rentang
     * unduhan file itu sedang dipakai pembaca lain). Tetap tak ada byte selama STALL ms: menyerah (Awanku: 30 dtk).
     */
    private const val KICK = 5_000L
    private const val STALL = 25_000L
    private const val IMG_MAX = 2048

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val authLock = Mutex()
    @Volatile private var client: TdlClient? = null
    @Volatile private var ready = false
    @Volatile private var chatId = 0L
    @Volatile private var st = "off"
    private lateinit var app: Context

    /** id file halaman (awk_xxx) -> id pesan bagian-bagian file + jenis file, dikirim halaman. */
    private val map = ConcurrentHashMap<String, Pair<LongArray, String>>()
    private class F(val id: Int, val size: Long)
    private val files = ConcurrentHashMap<Long, F>()
    private val latest = ConcurrentHashMap<Int, File>()
    private class Dl(var off: Long = -1, var lim: Long = 0, var at: Long = 0)
    private val dls = ConcurrentHashMap<Int, Dl>()
    private val upd = MutableSharedFlow<Int>(extraBufferCapacity = 512)
    /** id file halaman yang baru saja gagal lewat mesin ini: sementara pakai jalur lama */
    private val bad = ConcurrentHashMap<String, Long>()
    /** MKV yang subtitel bawaannya tidak perlu dipindai halaman (tidak ada trek teks): bytenya tidak dioper ke halaman */
    private val noTap = ConcurrentHashMap<String, Long>()
    @Volatile private var qrLink: String? = null
    @Volatile private var nDirect = 0
    @Volatile private var nAsk = 0
    @Volatile private var nFall = 0
    @Volatile private var lastErr = ""
    @Volatile private var lastMiss = ""
    @Volatile private var paramsSent: TdlClient? = null
    /**
     * Pembaca berat (pemutar / halaman) yang sedang memegang tiap file. Begitu tak ada yang memegang, unduhan file itu
     * dibatalkan (seperti TdDataSource Awanku saat close): dulu unduhan 48 MB episode sebelumnya, posisi lama, dan
     * thumbnail terus jalan di prioritas tertinggi dan merebut jatah unduhan video yang baru dibuka (laporan Iyos 25 Des
     * 21.14: potongan pertama selalu lewat 7 detik).
     */
    private val holds = ConcurrentHashMap<Int, Int>()
    @Volatile private var warmId = 0
    @Volatile private var nCancel = 0
    /** catatan potongan pertama terakhir: "ms/unduhan lain yang aktif", "+" = lewat batas waktu */
    private val firstLog = java.util.ArrayDeque<String>()

    class Got(@JvmField val buf: ByteArray, @JvmField val size: Long)
    class Gone(msg: String) : IOException(msg)
    /** pembaca kecil (thumbnail/pratinjau) mengalah pada file yang sedang diputar: tidak jatuh ke jalur halaman */
    class Busy(msg: String) : IOException(msg)

    /**
     * Video dulu: selama video baru dibuka sampai potongan pertamanya tiba (+3 dtk), gambar, thumbnail, dan pratinjau
     * menunggu. Laporan Iyos 27 Des: potongan pertama 8 dtk saat 19 unduhan lain (sampul & thumbnail halaman judul yang
     * baru dibuka) jalan bersamaan, 2,4 dtk saat tidak ada.
     */
    @Volatile private var videoFirstUntil = 0L
    private suspend fun yieldToVideo() {
        val stop = SystemClock.elapsedRealtime() + 20_000
        while (true) {
            val now = SystemClock.elapsedRealtime()
            if (now >= videoFirstUntil || now >= stop) return
            delay(minOf(250L, videoFirstUntil - now))
        }
    }

    private fun prefs() = app.getSharedPreferences("tg", Context.MODE_PRIVATE)

    @JvmStatic fun init(c: Context) {
        app = c.applicationContext
        val p = prefs()
        // sudah pernah tersambung: mesin dinyalakan bersama aplikasi, tidak menunggu halaman
        // pustaka mesinnya ~15 MB: dimuat di utas latar, layar pembuka tidak ikut menunggu
        if (p.getBoolean("on", true) && p.getBoolean("authed", false) && p.getInt("apiId", 0) > 0) scope.launch { start() }
        else if (BuildConfig.UJI) selfTest()
    }

    @JvmStatic fun isReady() = ready

    /** Build uji (HP virtual di CI): pastikan pustaka mesin termuat dan menjawab sesudah dirampingkan R8. Tanpa akun. */
    private fun selfTest() = scope.launch {
        val f = java.io.File(app.filesDir, "uji-tg.txt")
        fun n(t: String) { Log.w(TAG, "uji mesin Telegram: $t"); try { f.appendText(t + "\n") } catch (ignored: Throwable) {} }
        try {
            f.delete()
            n("mulai")
            val c = TdlClient.create()
            n("klien dibuat")
            val st = scope.launch(start = CoroutineStart.UNDISPATCHED) {
                c.authorizationStateUpdates.collect { u -> n("status " + u.authorizationState.javaClass.simpleName) }
            }
            n("verbositas " + withTimeoutOrNull(15_000) { c.setLogVerbosityLevel(1) })
            n("awal " + withTimeoutOrNull(15_000) { c.getAuthorizationState() })
            val dir = java.io.File(app.cacheDir, "td-uji").apply { mkdirs() }
            n("parameter " + withTimeoutOrNull(15_000) {
                c.setTdlibParameters(false, dir.path, dir.path, ByteArray(0), false, false, false, false, 1, "uji", "id", "uji", "uji", "uji")
            })
            val r = withTimeoutOrNull(15_000) { c.getAuthorizationState() }
            n("AuthorizationState: " + ((r as? TdlResult.Success)?.result?.javaClass?.simpleName ?: "tanpa jawaban $r"))
            st.cancel()
            c.close()
        } catch (e: Throwable) { n("gagal " + Log.getStackTraceString(e)) }
    }

    /** Halaman: pengaturan API Awanku Drive, channel, dan izin pengguna (sakelar "Mesin Telegram asli"). */
    @JvmStatic fun configure(apiId: Int, apiHash: String, ch: String, on: Boolean) {
        if (!::app.isInitialized) return
        val e = prefs().edit()
        if (apiId > 0 && apiHash.isNotEmpty()) e.putInt("apiId", apiId).putString("apiHash", apiHash)
        if (ch.contains(':')) e.putString("ch", ch)
        e.putBoolean("on", on).apply()
        if (!on) { ready = false; say("off"); return }
        scope.launch { if (client == null) start() else refresh() }
    }

    @JvmStatic fun setMap(o: JSONObject) {
        val it = o.keys()
        while (it.hasNext()) {
            val k = it.next()
            val v = o.optJSONObject(k) ?: continue
            val g = v.optJSONArray("g") ?: continue
            val a = LongArray(g.length()) { i -> g.optLong(i) }
            if (a.isNotEmpty()) map[k] = Pair(a, v.optString("m"))
        }
    }

    /** Alamat /drive/awk_xxx yang bisa diambil mesin ini (null = jalur lama). */
    @JvmStatic fun gOf(src: String?): LongArray? {
        val id = idOf(src) ?: return null
        if (!ready) { lastMiss = "mesin belum siap ($st)"; return null }
        val t = bad[id]
        if (t != null && SystemClock.elapsedRealtime() - t < 120_000) { lastMiss = "baru gagal, jeda 2 menit"; return null }
        val g = map[id]?.first
        if (g == null) lastMiss = "file belum ada di daftar mesin (${map.size} file)"
        return g
    }

    /** Halaman: subtitel bawaan MKV ini perlu (on) atau tidak perlu (off) dipindai, jadi byte videonya dioper atau tidak. */
    @JvmStatic fun tap(id: String, on: Boolean) { if (id.isEmpty()) return; if (on) noTap.remove(id) else noTap[id] = SystemClock.elapsedRealtime() }

    /** Keadaan mesin untuk halaman (Pengaturan, laporan bug). */
    @JvmStatic fun info(): JSONObject {
        val o = JSONObject().put("st", st).put("ready", ready).put("files", map.size)
            .put("np", nDirect).put("na", nAsk).put("nf", nFall)
            .put("act", activeOther(emptySet())).put("cx", nCancel)
        synchronized(firstLog) { if (firstLog.isNotEmpty()) o.put("ft", firstLog.joinToString(" ")) }
        if (::app.isInitialized) { val p = prefs(); o.put("authed", p.getBoolean("authed", false)).put("on", p.getBoolean("on", true)) }
        if (lastErr.isNotEmpty()) o.put("err", lastErr)
        if (lastMiss.isNotEmpty()) o.put("miss", lastMiss)
        if (st == "qr" && qrLink != null) o.put("link", qrLink)
        return o
    }

    @JvmStatic fun mimeOf(src: String?): String? = idOf(src)?.let { map[it]?.second }?.takeIf { it.isNotEmpty() }

    private fun idOf(src: String?): String? {
        if (src == null) return null
        // ?dl=1&n=... (tombol Download) boleh, gambar kecil (?th=1) lewat jalur lama
        val q = src.indexOf('?')
        val qs = if (q >= 0) src.substring(q) else ""
        if (Regex("[?&]th=").containsMatchIn(qs)) return null
        // mkv=1: aliran untuk pemutar ExoPlayer. Halaman baru (&tap=1) menerima salinan bytenya untuk memindai subtitel
        // bawaan MKV, jadi videonya boleh diambil langsung di sini; halaman lama: lewat halaman seperti dulu
        if (Regex("[?&]mkv=").containsMatchIn(qs) && !Regex("[?&]tap=1").containsMatchIn(qs)) return null
        val path = if (q >= 0) src.substring(0, q) else src
        val i = path.indexOf("/drive/awk_")
        return if (i < 0) null else path.substring(i + 7).takeIf { Regex("awk_[\\w-]+").matches(it) }
    }

    @JvmStatic fun fail(src: String?) { idOf(src)?.let { bad[it] = SystemClock.elapsedRealtime() } }

    /** Keluar dari akun AniDrive: sesi mesin ini ikut dicabut dari server Telegram. */
    @JvmStatic fun logOut() {
        if (!::app.isInitialized) return
        ready = false
        prefs().edit().putBoolean("authed", false).apply()
        val c = client ?: return
        scope.launch { try { c.logOut() } catch (e: Throwable) { Log.w(TAG, "logout", e) } }
    }

    // ---------------- sambungan ----------------
    @Synchronized private fun start() {
        if (client != null) return
        val c = try { TdlClient.create() } catch (e: Throwable) {
            Log.w(TAG, "TDLib tidak bisa dimuat", e); App.note(app, "Mesin Telegram tidak bisa dimuat: $e"); return
        }
        client = c
        // pembaruan harus didengar sebelum permintaan pertama dikirim (tidak diulang)
        scope.launch(start = CoroutineStart.UNDISPATCHED) {
            c.fileUpdates.collect { u -> latest[u.file.id] = u.file; upd.tryEmit(u.file.id) }
        }
        // status login diproses berurutan di coroutine sendiri: pengumpul pembaruan tidak pernah ikut menunggu jawaban TDLib
        val q = Channel<AuthorizationState>(Channel.UNLIMITED)
        scope.launch(start = CoroutineStart.UNDISPATCHED) {
            c.authorizationStateUpdates.collect { u -> q.trySend(u.authorizationState) }
        }
        scope.launch { for (s in q) try { onAuth(c, s) } catch (e: Throwable) { Log.w(TAG, "status login", e) } }
        scope.launch {
            try { c.setLogVerbosityLevel(1) } catch (ignored: Throwable) {}
            val r = c.getAuthorizationState()
            if (r is TdlResult.Success) onAuth(c, r.result)
        }
    }

    private suspend fun refresh() {
        val c = client ?: return
        val r = c.getAuthorizationState()
        if (r is TdlResult.Success) onAuth(c, r.result)
    }

    private suspend fun onAuth(c: TdlClient, s: AuthorizationState) = authLock.withLock {
        val p = prefs()
        when (s) {
            is AuthorizationStateWaitTdlibParameters -> {
                // status awal datang dua kali (jawaban getAuthorizationState + pembaruan): parameter dikirim sekali saja
                if (paramsSent === c) return@withLock
                val id = p.getInt("apiId", 0)
                val hash = p.getString("apiHash", "") ?: ""
                if (id <= 0 || hash.isEmpty()) { say("cfg"); return@withLock }
                val db = java.io.File(app.filesDir, "td/db").apply { mkdirs() }
                val fs = java.io.File(app.cacheDir, "td-files").apply { mkdirs() }
                val r = c.setTdlibParameters(false, db.path, fs.path, ByteArray(0), true, true, true, false, id, hash,
                    "id", "AniDrive Android (" + Build.MODEL + ")", "Android " + Build.VERSION.RELEASE, BuildConfig.VERSION_NAME)
                if (r is TdlResult.Failure) { Log.w(TAG, "parameter: ${r.message}"); if (!r.message.contains("Unexpected")) say("err", r.message) }
                else paramsSent = c
            }
            is AuthorizationStateWaitPhoneNumber -> {
                ready = false
                if (p.getBoolean("authed", false)) {
                    // sesi mesin ini dicabut (mis. lewat Telegram > Perangkat): jangan disambung lagi diam-diam
                    p.edit().putBoolean("authed", false).putBoolean("on", false).apply()
                    say("revoked")
                    return@withLock
                }
                if (!p.getBoolean("on", true)) { say("off"); return@withLock }
                val r = c.requestQrCodeAuthentication(LongArray(0))
                if (r is TdlResult.Failure) say("err", r.message)
            }
            is AuthorizationStateWaitOtherDeviceConfirmation -> {
                if (p.getBoolean("on", true)) say("qr", s.link)
            }
            is AuthorizationStateWaitPassword -> askPassword(c, s.passwordHint)
            is AuthorizationStateReady -> {
                p.edit().putBoolean("authed", true).apply()
                val first = !p.getBoolean("told", false)
                if (findChat(c)) {
                    ready = p.getBoolean("on", true)
                    say(if (ready) "ready" else "off")
                    if (first && ready) {
                        p.edit().putBoolean("told", true).apply()
                        Web.main.post { Toast.makeText(app, "Mesin Telegram asli AniDrive aktif", Toast.LENGTH_SHORT).show() }
                    }
                    tidy(c)
                } else say("err", "Channel Awanku Drive belum ketemu")
            }
            is AuthorizationStateClosed -> {
                ready = false
                synchronized(this) { if (client === c) client = null }
                say("off")
            }
            else -> say("wait", s.javaClass.simpleName)
        }
    }

    /** Verifikasi dua langkah: sandi diminta sekali lewat kotak dialog aplikasi (tidak disimpan di mana pun). */
    private fun askPassword(c: TdlClient, hint: String?) {
        if (prefs().getLong("pwNo", 0) > System.currentTimeMillis() - 3 * 86_400_000L) { say("pw"); return }
        Web.main.post {
            val a = Web.act ?: return@post
            val box = EditText(a)
            box.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            box.hint = if (hint.isNullOrEmpty()) "Sandi Telegram" else "Petunjuk: $hint"
            val pad = (20 * a.resources.displayMetrics.density).toInt()
            val wrap = android.widget.FrameLayout(a).apply { setPadding(pad, pad / 2, pad, 0); addView(box) }
            AlertDialog.Builder(a)
                .setTitle("Sandi verifikasi dua langkah")
                .setMessage("Mesin Telegram AniDrive butuh sandi verifikasi dua langkah Telegram-mu, sekali saja. Sandinya langsung dikirim ke Telegram, tidak disimpan.")
                .setView(wrap)
                .setPositiveButton("Lanjut") { _, _ ->
                    val pw = box.text.toString()
                    scope.launch {
                        val r = c.checkAuthenticationPassword(pw)
                        if (r is TdlResult.Failure) Web.main.post { Toast.makeText(app, "Sandi salah, coba lagi", Toast.LENGTH_SHORT).show(); askPassword(c, hint) }
                    }
                }
                .setNegativeButton("Nanti") { _, _ ->
                    prefs().edit().putLong("pwNo", System.currentTimeMillis()).apply()
                    say("pw")
                }
                .setCancelable(false)
                .show()
        }
    }

    private suspend fun findChat(c: TdlClient): Boolean {
        val ch = prefs().getString("ch", "") ?: ""
        val sg = ch.substringBefore(':').toLongOrNull() ?: return false
        val cid = -1000000000000L - sg
        if (c.getChat(cid) is TdlResult.Success) { chatId = cid; return true }
        c.getSupergroup(sg)
        c.createSupergroupChat(sg, false)
        if (c.getChat(cid) is TdlResult.Success) { chatId = cid; return true }
        // daftar chat dimuat sampai channel-nya ketemu (juga di Arsip)
        for (list in listOf<ChatList>(ChatListMain(), ChatListArchive())) {
            for (i in 0 until 40) {
                val r = c.loadChats(list, 100)
                if (c.getChat(cid) is TdlResult.Success) { chatId = cid; return true }
                if (r is TdlResult.Failure) break
            }
        }
        return false
    }

    /**
     * Cache video di HP (bagian video yang sudah diambil mesin ini; mundur / lanjut tonton / tonton ulang tidak mengambil
     * ulang dari Telegram): maks. 3 GB pilihan Iyos (25 Des), tidak lebih dari separuh ruang kosong; yang paling lama
     * tidak dibuka dibuang lebih dulu, dan file yang 30 hari tidak dibuka.
     */
    private const val CACHE_MAX = 3L shl 30
    @Volatile private var tidyAt = 0L
    /** Sesudah video ditutup, paling sering tiap 15 menit: dulu hanya saat aplikasi dinyalakan, jadi nonton lama melewati batas. */
    private fun tidySoon(c: TdlClient) {
        val now = SystemClock.elapsedRealtime()
        if (now - tidyAt > 15 * 60_000) tidy(c)
    }
    private fun tidy(c: TdlClient) {
        tidyAt = SystemClock.elapsedRealtime()
        scope.launch {
            try {
                val free = StatFs(app.cacheDir.path).availableBytes
                val lim = minOf(CACHE_MAX, maxOf(256L shl 20, (free + used()) / 2))
                c.optimizeStorage(lim, 30 * 86_400, -1, -1, arrayOf<FileType>(), LongArray(0), LongArray(0), false, 0)
            } catch (e: Throwable) { Log.w(TAG, "rapikan cache", e) }
        }
    }

    /**
     * Ruang yang benar-benar terpakai (sama dengan hitungan TDLib). File yang diunduh sebagian itu berlubang: length() memberi
     * ukuran penuh film, jadi dulu tampil 21 GB padahal batas 3 GB, dan batas untuk HP yang hampir penuh ikut salah.
     */
    private fun real(f: java.io.File): Long = try { android.system.Os.stat(f.path).st_blocks * 512 } catch (e: Exception) { 0L }
    private fun used(): Long = java.io.File(app.cacheDir, "td-files").walkTopDown().filter { it.isFile }.sumOf { real(it) }

    /** Pengaturan: ukuran cache video mesin ini (byte) lewat panggilan balik halaman. */
    @JvmStatic fun cacheSize(cb: Int) {
        scope.launch { val n = try { used() } catch (e: Throwable) { -1L }; Web.cb(cb, JSONObject().put("ok", true).put("size", n).put("max", CACHE_MAX)) }
    }

    /** Pengaturan: kosongkan cache video (file yang sedang diputar ikut dibuang; diambil ulang saat perlu). */
    @JvmStatic fun cacheClear(cb: Int) {
        scope.launch {
            try {
                val c = client
                if (c != null) c.optimizeStorage(0, 0, 0, 0, arrayOf<FileType>(), LongArray(0), LongArray(0), false, 0)
                else java.io.File(app.cacheDir, "td-files").walkBottomUp().filter { it.isFile }.forEach { it.delete() }
                files.clear(); dls.clear()
            } catch (e: Throwable) { Log.w(TAG, "kosongkan cache", e) }
            cacheSize(cb)
        }
    }

    /** Baca duluan 4 MB pertama episode berikutnya (prioritas rendah) selagi menonton: pindah episode langsung jalan. */
    @JvmStatic fun warm(id: String) {
        val g = if (ready) map[id]?.first else null
        if (g == null || g.isEmpty()) return
        scope.launch {
            try {
                val c = client ?: return@launch
                val f = fileOf(c, g[0])
                if (dls[f.id]?.off == 0L) return@launch
                warmId = f.id
                c.downloadFile(f.id, 2, 0, minOf(4L shl 20, f.size), false)
            } catch (e: Throwable) { Log.w(TAG, "baca duluan", e) }
        }
    }

    /**
     * Halaman judul dibuka: bagian yang pasti dibaca pemutar saat episode itu diputar disiapkan duluan ke cache HP, satu per
     * satu dengan prioritas rendah: awal file (header), ujung file (indeks Cues MKV / moov MP4), dan sekitar posisi lanjut
     * tonton. Saat Putar diketuk, tiga bukaan pertama ExoPlayer langsung terjawab dari HP, tidak menunggu Telegram tiga kali
     * (permintaan Iyos 27 Des: "penyiapan awalnya dipercepat lagi"). Dulu yang disiapkan hanya cache GramJS halaman, yang
     * tidak dipakai ExoPlayer. Berhenti begitu ada video yang diputar.
     */
    private val preAt = ConcurrentHashMap<String, Long>()
    @JvmStatic fun prewarm(id: String, frac: Double) {
        val g = if (ready) map[id]?.first else null
        if (g == null || g.isEmpty() || holds.isNotEmpty()) return
        val now = SystemClock.elapsedRealtime()
        val k = id + "@" + Math.round(frac * 100)
        if (now - (preAt[k] ?: 0L) < 10 * 60_000) return
        preAt[k] = now
        scope.launch {
            try {
                val c = client ?: return@launch
                val fs = g.map { fileOf(c, it) }
                val total = fs.sumOf { it.size }
                if (total <= 0) return@launch
                val pos = if (frac in 0.01..0.98) (total * frac).toLong() else -1L
                // [mulai, panjang] di file gabungan
                val want = mutableListOf(0L to minOf(3L shl 20, total), maxOf(0L, total - (2L shl 20)) to minOf(2L shl 20, total))
                if (pos > (3L shl 20)) want.add(maxOf(0L, pos - (2L shl 20)) to minOf(6L shl 20, total - maxOf(0L, pos - (2L shl 20))))
                for ((st, n) in want) {
                    var base = 0L
                    for (f in fs) {
                        val a = maxOf(st, base); val e = minOf(st + n, base + f.size)
                        if (a < e) {
                            // video lain mulai diputar, atau file ini dibuka pemutar (pemutar yang memegang unduhannya): berhenti
                            if (holds.isNotEmpty()) return@launch
                            if (c.getFileDownloadedPrefixSize(f.id, a - base).ok().size < e - a)
                                withTimeoutOrNull(30_000) { c.downloadFile(f.id, 2, a - base, e - a, true) }
                        }
                        base += f.size
                    }
                }
            } catch (e: Throwable) { Log.w(TAG, "siapkan duluan", e) }
        }
    }

    private fun say(s: String, x: String? = null) {
        st = s
        if (s == "qr") qrLink = x
        if (s == "err" && x != null) lastErr = x
        val o = info()
        if (s != "qr" && x != null) o.put("msg", x)
        Web.call("tgSt", o.toString())
    }

    @JvmStatic fun status(): String = st

    // ---------------- isi file ----------------
    private fun <T> TdlResult<T>.ok(): T = when (this) {
        is TdlResult.Success -> result
        is TdlResult.Failure -> throw if (code == 404 || code == 400 && message.contains("not found", true)) Gone(message) else IOException("Telegram: $message")
    }

    private suspend fun fileOf(c: TdlClient, msgId: Long): F {
        files[msgId]?.let { return it }
        val m = c.getMessage(chatId, msgId shl 20).ok()
        val f: File = when (val x = m.content) {
            is MessageDocument -> x.document.document
            is MessageVideo -> x.video.video
            is MessageAudio -> x.audio.audio
            is MessageAnimation -> x.animation.animation
            is MessagePhoto -> x.photo.sizes.maxByOrNull { it.width * it.height }?.photo ?: throw Gone("foto kosong")
            else -> throw Gone("bukan file")
        }
        val r = F(f.id, if (f.size > 0) f.size else f.expectedSize)
        files[msgId] = r
        latest[f.id] = f
        return r
    }

    /** Byte [start, end] (inklusif) dari gabungan bagian-bagian file. */
    private suspend fun read(g: LongArray, start: Long, end: Long, prio: Int, win: Boolean = true): Got {
        val c = client ?: throw IOException("Mesin Telegram belum siap")
        val fs = g.map { fileOf(c, it) }
        val total = fs.sumOf { it.size }
        if (start >= total) return Got(ByteArray(0), total)
        val last = minOf(end, total - 1, start + (8L shl 20) - 1)
        val out = ByteArrayOutputStream((last - start + 1).toInt())
        var pos = start
        var base = 0L
        for (f in fs) {
            val pEnd = base + f.size - 1
            if (pos in base..pEnd && pos <= last) {
                val n = minOf(last, pEnd) - pos + 1
                val b = part(c, f, pos - base, n, prio, win)
                out.write(b)
                pos += b.size
                if (b.size.toLong() < n) break
            }
            base += f.size
        }
        return Got(out.toByteArray(), total)
    }

    private suspend fun part(c: TdlClient, f: F, off: Long, n: Long, prio: Int, win: Boolean = true): ByteArray {
        val want = minOf(n, f.size - off)
        if (want <= 0) return ByteArray(0)
        val t0 = SystemClock.elapsedRealtime()
        val until = t0 + 120_000
        var have = 0L
        // Seperti TdDataSource Awanku: ditunggu selama data di posisi ini masih bertambah. Kemajuan dihitung dari byte di
        // posisi baca saja (dulu ukuran seluruh file: kalau TDLib sedang mengunduh rentang lain di file yang sama, misalnya
        // thumbnail, pemutar menunggu 45 dtk tanpa sadar macet). Diam KICK ms -> minta ulang dari sini; diam STALL ms -> menyerah.
        var seen = -1L
        var seenAt = t0
        var kickAt = t0
        val light = !win
        while (true) {
            have = c.getFileDownloadedPrefixSize(f.id, off).ok().size
            if (have >= want) break
            val now = SystemClock.elapsedRealtime()
            if (have != seen) { seen = have; seenAt = now; kickAt = now }
            else if (now - seenAt > STALL) throw IOException("Telegram berhenti mengirim data")
            // pembaca kecil di file yang sedang diputar: tidak memindah rentang unduhan pemutar (TDLib hanya mengunduh satu
            // rentang per file); hanya memakai yang sudah ada, menyerah sebentar kemudian
            val busy = light && holds.containsKey(f.id)
            if (busy) { if (now - t0 > 3_000) throw Busy("file sedang diputar") }
            else {
                // diminta ulang hanya kalau TDLib tidak sedang mengunduh di sekitar posisi ini (rentangnya direbut pembaca lain
                // atau berhenti), atau sekali sesudah 12 dtk diam; unduhan yang sedang menyambung tidak diputus tiap 5 dtk
                val lf = latest[f.id]?.local
                val there = lf != null && lf.isDownloadingActive && lf.downloadOffset <= off && off - lf.downloadOffset < WINDOW
                if (now - kickAt > (if (there) 12_000L else KICK)) {
                    kickAt = now
                    c.cancelDownloadFile(f.id, false)
                    dls.remove(f.id)
                }
                steer(c, f, off, prio, if (win) WINDOW else minOf(f.size - off, maxOf(want, PIECE)), win)
            }
            withTimeoutOrNull(400) { upd.first { it == f.id } }
            if (now > until) throw IOException("Telegram tidak mengirim data")
        }
        if (win) ahead(c, f, off, have, prio)
        // Dibaca langsung dari file sementara TDLib (byte di posisi yang sama dengan file aslinya). readFilePart sering
        // menjawab "Failed to read the file" walau bagian itu sudah terunduh (laporan Iyos 25 Des).
        direct(c, f, off, want)?.let { return it }
        // cadangan: readFilePart, lalu bagian itu diunduh ulang sekali
        val r = c.readFilePart(f.id, off, want)
        if (r is TdlResult.Success && r.result.data.isNotEmpty()) return r.result.data
        c.downloadFile(f.id, prio, off, want, true)
        return c.readFilePart(f.id, off, want).ok().data
    }

    /**
     * Isi di depan posisi baca terus ditambah selagi masih ada data: dulu mesin berhenti mengunduh begitu 48 MB di depan
     * terkumpul dan baru mulai lagi saat pemutar menyentuh ujungnya, jadi video sering jeda (laporan Iyos 25 Des).
     */
    private suspend fun ahead(c: TdlClient, f: F, off: Long, have: Long, prio: Int) {
        if (have >= WINDOW - REFILL || off + have >= f.size) return
        val d = dls.getOrPut(f.id) { Dl() }
        val now = SystemClock.elapsedRealtime()
        val lim: Long
        synchronized(d) {
            if (latest[f.id]?.local?.isDownloadingActive == true && now - d.at < 3000) return
            if (now - d.at < 700) return
            lim = minOf(WINDOW, f.size - off - have)
            d.off = off; d.lim = have + lim; d.at = now
        }
        val r = c.downloadFile(f.id, prio, off + have, lim, false)
        if (r is TdlResult.Success) latest[f.id] = r.result
    }

    private suspend fun direct(c: TdlClient, f: F, off: Long, want: Long): ByteArray? {
        return try {
            var path = latest[f.id]?.local?.path ?: ""
            if (path.isEmpty()) { val g = c.getFile(f.id); if (g is TdlResult.Success) { latest[f.id] = g.result; path = g.result.local.path } }
            if (path.isEmpty()) return null
            java.io.RandomAccessFile(path, "r").use { raf ->
                if (raf.length() < off + want) return null
                val b = ByteArray(want.toInt())
                raf.seek(off); raf.readFully(b)
                b
            }
        } catch (e: IOException) { null }
    }

    /**
     * TDLib hanya mengunduh satu rentang per file sekaligus, jadi rentangnya digeser mengikuti yang dibaca: kalau posisi
     * baca masih di dalam rentang yang sedang diunduh, biarkan; kalau mendekati ujungnya, rentang digeser maju;
     * kalau di luar (lompat waktu), pindah ke sana. Dua pembaca di file yang sama tidak saling rebut tiap saat.
     */
    private suspend fun steer(c: TdlClient, f: F, off: Long, prio: Int, want: Long = WINDOW, win: Boolean = true) {
        val d = dls.getOrPut(f.id) { Dl() }
        val now = SystemClock.elapsedRealtime()
        val active = latest[f.id]?.local?.isDownloadingActive == true
        val lim: Long
        if (!win) {
            // pembaca kecil: hanya rentangnya sendiri, tidak mengubah catatan jendela pemutar
            // rentangnya dicatat: pemutar yang membuka file ini sesudahnya tahu unduhan sedang di tempat lain dan memindahkannya
            synchronized(d) { if (active && now - d.at < 900) return; d.off = off; d.lim = want; d.at = now }
            val r = c.downloadFile(f.id, prio, off, want, false)
            if (r is TdlResult.Success) latest[f.id] = r.result
            else if (r is TdlResult.Failure) { delay(300); throw IOException("Telegram: ${r.message}") }
            return
        }
        synchronized(d) {
            val inside = d.off >= 0 && off >= d.off && off < d.off + d.lim
            if (inside && active && off < d.off + d.lim - REFILL) return
            // pembaca lain baru saja memindah rentangnya: tunggu sebentar saja (dulu 900 ms tiap bukaan baru; pembaca yang sudah
            // ditutup pemutar kini dihentikan, jadi tak ada lagi yang menarik rentangnya kembali)
            if (!inside && active && now - d.at < 200) return
            if (inside && active && now - d.at < 300) return
            lim = minOf(WINDOW, f.size - off)
            d.off = off; d.lim = lim; d.at = now
        }
        val r = c.downloadFile(f.id, prio, off, lim, false)
        if (r is TdlResult.Success) latest[f.id] = r.result
        else if (r is TdlResult.Failure) { delay(300); throw IOException("Telegram: ${r.message}") }
    }

    /** Jumlah file lain (bukan [mine]) yang sedang diunduh mesin ini. */
    private fun activeOther(mine: Set<Int>): Int = latest.values.count { it.local.isDownloadingActive && it.id !in mine }

    private fun hold(ids: List<Int>) { for (i in ids) holds.merge(i, 1) { a, b -> a + b } }

    /** Lepas pegangan; file yang tak dipegang lagi sesudah [grace] ms berhenti diunduh. */
    private fun release(ids: List<Int>, grace: Long) {
        for (i in ids) holds.computeIfPresent(i) { _, n -> if (n <= 1) null else n - 1 }
        scope.launch {
            delay(grace)
            val c = client ?: return@launch
            for (i in ids) if (!holds.containsKey(i) && i != warmId) stop(c, i)
            if (grace <= 3_000) tidySoon(c)
        }
    }

    private suspend fun stop(c: TdlClient, id: Int) {
        if (latest[id]?.local?.isDownloadingActive != true) { dls.remove(id); return }
        c.cancelDownloadFile(id, false)
        dls.remove(id)
        nCancel++
    }

    /** Video baru dibuka: unduhan file lain yang tidak dipegang siapa pun (sisa episode/posisi lama, thumbnail) dihentikan. */
    private suspend fun sweep(c: TdlClient, mine: Set<Int>) {
        for (f in latest.values.toList()) {
            if (f.id in mine || f.id == warmId || holds.containsKey(f.id) || !f.local.isDownloadingActive) continue
            stop(c, f.id)
        }
    }

    private fun logFirst(t: String) = synchronized(firstLog) { firstLog.addLast(t); while (firstLog.size > 6) firstLog.removeFirst() }

    private suspend fun whole(c: TdlClient, f: File, prio: Int): ByteArray {
        if (f.local.isDownloadingCompleted) {
            val r = c.readFilePart(f.id, 0, 0)
            if (r is TdlResult.Success && r.result.data.isNotEmpty()) return r.result.data
        }
        val got = c.downloadFile(f.id, prio, 0, 0, true).ok()
        if (!got.local.isDownloadingCompleted) throw IOException("gambar belum terunduh")
        return c.readFilePart(got.id, 0, 0).ok().data
    }

    private fun thumbOf(t: Thumbnail?): File? = t?.file

    /** Gambar kecil video/dokumen, atau foto pesan tm (sampul). */
    private suspend fun thumb(g: LongArray, tm: Long): Got {
        val c = client ?: throw IOException("Mesin Telegram belum siap")
        if (tm > 0) {
            val m = c.getMessage(chatId, tm shl 20)
            if (m is TdlResult.Success) {
                val ph = (m.result.content as? MessagePhoto)?.photo?.sizes?.maxByOrNull { it.width * it.height }?.photo
                if (ph != null) { val b = whole(c, ph, 8); if (b.isNotEmpty()) return Got(b, b.size.toLong()) }
            }
        }
        val m = c.getMessage(chatId, g[0] shl 20).ok()
        val t = when (val x = m.content) {
            is MessageDocument -> thumbOf(x.document.thumbnail)
            is MessageVideo -> thumbOf(x.video.thumbnail)
            is MessageAudio -> thumbOf(x.audio.albumCoverThumbnail)
            is MessageAnimation -> thumbOf(x.animation.thumbnail)
            else -> null
        } ?: throw Gone("Tidak ada gambar kecil")
        val b = whole(c, t, 8)
        return Got(b, b.size.toLong())
    }

    /**
     * Gambar utuh (sampul, banner) diperkecil di sini: sisi terpanjang maks. 1280 px, JPEG. Poster besar (mis. 3000x4500)
     * dulu sampai utuh ke mesin tampilan dan memakan puluhan MB memori per gambar. Gambar yang sudah kecil dikirim apa adanya.
     */
    /** gambar dikerjakan maks. 2 sekaligus dengan prioritas rendah: video tidak ikut antre di belakang ratusan sampul */
    private val imgGate = kotlinx.coroutines.sync.Semaphore(2)
    private suspend fun image(g: LongArray, w: Int): Got { yieldToVideo(); return imgGate.withPermit { imageNow(g, w) } }
    /** thumbnail juga dibatasi 3 sekaligus (dulu tanpa batas: puluhan unduhan saat halaman judul dibuka) */
    private val thumbGate = kotlinx.coroutines.sync.Semaphore(3)
    private suspend fun imageNow(g: LongArray, w: Int): Got {
        val first = read(g, 0, (8L shl 20) - 1, 4)
        if (first.size > 24L shl 20) throw IOException("gambar terlalu besar")
        val out = ByteArrayOutputStream(first.size.toInt())
        out.write(first.buf)
        var pos = first.buf.size.toLong()
        while (pos < first.size) {
            val r = read(g, pos, minOf(first.size - 1, pos + (8L shl 20) - 1), 4)
            if (r.buf.isEmpty()) throw IOException("data kosong")
            out.write(r.buf); pos += r.buf.size
        }
        val raw = out.toByteArray()
        val o = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
        android.graphics.BitmapFactory.decodeByteArray(raw, 0, raw.size, o)
        val big = maxOf(o.outWidth, o.outHeight)
        if (big <= 0) throw IOException("bukan gambar")
        // w: lebar kartu (px layar); tanpa w: sisi terpanjang maks. IMG_MAX (banner tetap tajam)
        val lim = if (w in 64..IMG_MAX) maxOf(w, (w.toLong() * o.outHeight / maxOf(1, o.outWidth)).toInt()).coerceAtMost(IMG_MAX) else IMG_MAX
        if (big <= lim && raw.size <= 600 shl 10) return Got(raw, raw.size.toLong())
        var ss = 1
        while (big / (ss * 2) >= lim) ss *= 2
        val bm = android.graphics.BitmapFactory.decodeByteArray(raw, 0, raw.size,
            android.graphics.BitmapFactory.Options().apply { inSampleSize = ss }) ?: throw IOException("gambar rusak")
        // gambar tembus pandang (PNG logo) tidak dijadikan JPEG: latarnya akan jadi hitam
        if (bm.hasAlpha() && o.outMimeType != "image/jpeg") { bm.recycle(); return Got(raw, raw.size.toLong()) }
        val k = lim.toFloat() / maxOf(bm.width, bm.height)
        val sc = if (k < 1f) android.graphics.Bitmap.createScaledBitmap(bm, maxOf(1, (bm.width * k).toInt()), maxOf(1, (bm.height * k).toInt()), true) else bm
        val jo = ByteArrayOutputStream()
        sc.compress(android.graphics.Bitmap.CompressFormat.JPEG, 90, jo)
        if (sc !== bm) sc.recycle()
        bm.recycle()
        val b = jo.toByteArray()
        return if (b.size < raw.size) Got(b, b.size.toLong()) else Got(raw, raw.size.toLong())
    }

    // ---------------- dipakai dari Java ----------------
    /** Blocking (dipanggil dari utas pembaca ExoPlayer / pompa). */
    @JvmStatic @Throws(IOException::class)
    fun get(g: LongArray, start: Long, end: Long, prio: Int): Got = runBlocking(Dispatchers.IO) { read(g, start, end, prio) }

    /**
     * Permintaan dari halaman (service worker -> halaman -> sini). Jawaban dikirim balik sebagai byte langsung
     * (WebView 113+) lewat Web.reply. th = gambar kecil.
     */
    @JvmStatic fun ask(id: Int, g: LongArray, start: Long, end: Long, th: Boolean, tm: Long, img: Boolean, w: Int) {
        scope.launch {
            try {
                if (!ready) throw IOException("Mesin Telegram belum siap")
                val r = if (th) { yieldToVideo(); thumbGate.withPermit { thumb(g, tm) } } else if (img) image(g, w) else {
                    val c = client ?: throw IOException("Mesin Telegram belum siap")
                    val ids = g.map { fileOf(c, it).id }
                    hold(ids)
                    // halaman membaca berurutan per ~1 MB: jeda 20 dtk sebelum unduhannya dihentikan
                    try { read(g, start, end, 24) } finally { release(ids, 20_000) }
                }
                nAsk++
                Web.reply(id, 1, r.size.toDouble(), r.buf)
            } catch (e: Throwable) {
                if (e !is Gone) lastErr = e.message ?: e.toString()
                Web.reply(id, 2, if (e is Gone) 404.0 else 502.0, (e.message ?: e.toString()).toByteArray())
            }
        }
    }

    /**
     * Pompa untuk pemutar asli, thumbnail, cast: byte langsung dari mesin ini ke antrean Pump, tanpa lewat halaman.
     * Gagal sebelum ada data -> jatuh ke jalur lama (halaman).
     */
    @JvmStatic fun pump(p: Pump, src: String, g: LongArray, start: Long, end: Long, light: Boolean) {
        val aid = idOf(src)
        val tee = aid != null && Regex("[?&]tap=1").containsMatchIn(src)
        fun send(off: Long, b: ByteArray) {
            val a = aid ?: return
            if (tee && b.isNotEmpty() && !noTap.containsKey(a)) Web.tap(p.id, a, off, b)
        }
        val job = scope.launch {
            var head = false
            var ids: List<Int> = emptyList()
            val prio = if (light) 8 else 32
            try {
                var others = 0
                if (!light) {
                    videoFirstUntil = SystemClock.elapsedRealtime() + 20_000
                    val c = client ?: throw IOException("Mesin Telegram belum siap")
                    ids = g.map { fileOf(c, it).id }
                    hold(ids)
                    // episode yang dibaca duluan kini diputar: sesudah ditutup unduhannya ikut dihentikan seperti yang lain
                    if (warmId in ids) warmId = 0
                    // dihitung sebelum dihentikan: berapa unduhan lain yang jalan saat video dibuka
                    others = activeOther(ids.toSet())
                    sweep(c, ids.toSet())
                } else yieldToVideo()
                val t0 = SystemClock.elapsedRealtime()
                val firstEnd = if (end >= 0) minOf(end, start + (256L shl 10) - 1) else start + (256L shl 10) - 1
                // potongan pertama: part() menunggu selama data bertambah, minta ulang kalau diam 5 dtk, menyerah kalau diam 25 dtk
                val first = try { withTimeoutOrNull(80_000) { read(g, start, firstEnd, prio, !light) } }
                    catch (e: IOException) { if (!light && e !is Gone) logFirst("gagal/$others"); throw e }
                if (!light) {
                    logFirst(if (first == null) "80000+/$others" else "${SystemClock.elapsedRealtime() - t0}/$others")
                    // gambar & thumbnail boleh jalan lagi 3 dtk sesudah potongan pertama
                    videoFirstUntil = SystemClock.elapsedRealtime() + 3_000
                }
                if (first == null) throw IOException("Telegram lambat mengirim potongan pertama")
                val total = first.size
                if (start >= total) { Pump.onHead(p.id, 416, total, null); Pump.onEnd(p.id, ""); return@launch }
                head = true
                if (!light) nDirect++
                Pump.onHead(p.id, 206, total, mimeOf(src))
                val last = if (end >= 0) minOf(end, total - 1) else total - 1
                var pos = start + first.buf.size
                if (first.buf.isNotEmpty()) { Pump.offerRaw(p.id, first.buf); send(start, first.buf) }
                while (pos <= last) {
                    // salinan untuk halaman yang belum terbaca ikut menahan laju (dulu menumpuk di memori aplikasi)
                    while (Pump.backlog(p.id) > 12 || (tee && Web.tapPending() > 6)) { if (!Pump.alive(p.id)) return@launch; delay(40) }
                    if (!Pump.alive(p.id)) return@launch
                    // potongan berikutnya: macet (diam 25 dtk walau sudah diminta ulang) -> berhenti, pemutar menyambung lagi
                    val r = withTimeoutOrNull(80_000) { read(g, pos, minOf(last, pos + PIECE - 1), prio, !light) } ?: throw IOException("Telegram berhenti mengirim data")
                    if (r.buf.isEmpty()) throw IOException("data kosong")
                    Pump.offerRaw(p.id, r.buf)
                    send(pos, r.buf)
                    pos += r.buf.size
                }
                Pump.onEnd(p.id, "")
            } catch (e: Throwable) {
                // ditutup pemutar (lompat ke indeks/posisi lain): berhenti diam-diam, bukan gagal
                if (e is kotlinx.coroutines.CancellationException) throw e
                Log.w(TAG, "pompa", e)
                // thumbnail/pratinjau yang gagal tidak membuat video itu dijeda dari mesin ini
                if (e !is Gone && !light) { lastErr = e.message ?: e.toString(); fail(src) }
                if (!light && videoFirstUntil > SystemClock.elapsedRealtime() + 3_000) videoFirstUntil = 0
                if (!head && e !is Gone && e !is Busy) { if (!light) nFall++; Pump.viaPage(p, src, start, end) }
                else Pump.onEnd(p.id, e.message ?: e.toString())
            } finally {
                if (ids.isNotEmpty()) release(ids, 3_000)
            }
        }
        pumps[p.id] = job
        job.invokeOnCompletion { pumps.remove(p.id) }
    }

    /**
     * Pemutar menutup alirannya (mis. membaca header di awal file lalu lompat ke indeks di ujung, lalu ke posisi lanjut
     * tonton): pembacanya dihentikan saat itu juga, seperti TdDataSource Awanku yang membatalkan unduhan saat close. Dulu
     * pembaca lama terus menunggu potongannya dan tiap 0,9 dtk menarik rentang unduhan file kembali ke posisinya, jadi
     * bukaan baru menunggu tanpa ada data yang mengalir (laporan Iyos 27 Des: jaringan cuma beberapa KB/s saat menyiapkan).
     */
    private val pumps = ConcurrentHashMap<Int, kotlinx.coroutines.Job>()
    @JvmStatic fun closed(id: Int) { pumps.remove(id)?.cancel() }
}

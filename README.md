# AniDrive

Aplikasi streaming pribadi ala Netflix yang memutar video langsung dari folder **AniDrive di Awanku Drive** (Telegram), atau dari folder Google Drive (sumber lama, masih bisa dipilih).
Live: https://layarku-ani-drive.vercel.app

## Rilis ke Vercel (dikumpulkan)

Merge ke `main` tidak langsung membangun situs. Perubahan dikumpulkan lalu dirilis sekali jalan sekitar pukul
**09.00 dan 15.00 WIB** (workflow `Rilis ke Vercel`), supaya batas 100 deployment per hari tidak cepat habis.
Kalau perlu cepat: tab **Actions > Rilis ke Vercel > Run workflow**. Branch dan Pull Request tidak dibangun di Vercel.

## Isi repo
- `index.html`: seluruh aplikasi (HTML, CSS, JS dalam satu file)
- `sw.js`: service worker yang meneruskan `/drive/<id>` ke Google Drive API pakai token login, memutar file unduhan offline, dan menyimpan kerangka aplikasi
- `tg-worker.js`: Web Worker pembaca Awanku Drive (GramJS + `tgsrc/`). Dibangun dengan `cd tgsrc && npm ci && npm run build`, jangan diedit langsung
- `tgsrc/`: sumber `tg-worker.js` (`awkindex.mjs` membaca daftar file dari pesan channel, dites di `tests/awkindex.test.mjs`)
- `mkvsub.js`: pembaca subtitel teks (ASS/SSA/SRT) yang tertanam di file `.mkv`. Dipakai `sw.js`: byte video yang sedang diputar diperiksa saat lewat (tanpa unduhan tambahan), lalu subtitelnya digambar sendiri di atas video sehingga posisinya tetap saat video di-zoom/dicubit
- `manifest.webmanifest`, `ad-192.png`, `ad-512.png`, `ad-maskable-512.png`, `icon-64.png`, `apple-touch-icon.png`, `logo-96.png`: ikon dan manifest supaya bisa dipasang sebagai aplikasi (PWA)
- `api/`: fungsi server Vercel (`tmdb.js` keterangan kategori Sex, `asisten.js` dan `admin.js` asisten AI, `_ai.js` bagian bersama)
- `vercel.json`: header keamanan (CSP) dan cache. Layanan luar baru yang dipanggil dari browser wajib ditambahkan ke `connect-src`, kalau tidak akan diblokir. Yang dipanggil lewat `api/` tidak perlu.
- `tests/`: tes otomatis tanpa dependensi (lihat bagian Tes)
- `android/`, `rilis/`: aplikasi Android (APK)
- `scripts/`: robot ekstrak subtitle (lihat `scripts/README-subtitle.md`)

## Tes
Jalankan `npm test` (Node 18 ke atas, tanpa `npm install`). Tes juga jalan otomatis di GitHub Actions untuk setiap Pull Request. Yang dicek:
- semua skrip di `index.html`, `sw.js`, dan `api/` bisa diparse (tidak ada salah ketik yang bikin aplikasi kosong)
- pembacaan nomor season/episode dari nama file, pencocokan subtitel, escape teks, format durasi
- potongan file offline di service worker sesuai permintaan Range
- subtitel bawaan MKV: trek dan blok subtitel terbaca dari aliran (dari awal maupun dari tengah file), byte video tetap utuh, gaya dan tag ASS dibaca benar
- saat internet putus di tengah video, pemutar menampilkan pesan koneksi (bukan pesan codec) dan lanjut sendiri dari posisi terakhir
- setiap host yang dipanggil dari browser ada di CSP, dan file yang dirujuk `index.html`, manifest, serta README benar-benar ada

## Sumber konten: Awanku Drive
- AniDrive membaca folder bernama **AniDrive** di Awanku Drive (channel Telegram "Awanku Drive"). Susunan isinya sama dengan folder Drive di bawah.
- Login: sekali masuk dengan akun Telegram yang sama (nomor HP + kode, plus kata sandi verifikasi dua langkah kalau ada) di layar **Sambungkan Awanku Drive** atau menu Akun. Login ini khusus AniDrive, hanya tersimpan di perangkat, dan bisa dicabut di Telegram > Pengaturan > Perangkat. Tidak ada sesi atau token Telegram di kode atau server.
- `api_id`/`api_hash` aplikasi Telegram diambil dari `https://awanku-drive.vercel.app/api/anidrive` (hanya untuk domain AniDrive).
- Video, gambar, subtitel, dan unduhan offline tetap lewat `/drive/<id>` di service worker. Id file Awanku diawali `awk_`; potongan byte diminta ke halaman lalu ke `tg-worker.js` (mendukung Range/lompat waktu dan file > 2 GB yang terpecah).
- Riwayat tonton, Daftarku, nilai, klip, dan thumbnail episode disimpan di folder **AniDrive Data** di Awanku Drive (file riwayat anidrive-state.json dan thumb-<id episode>.jpg). Saat pindah dari Google Drive, riwayat dan thumbnail lama disalin (yang di Google Drive tidak dihapus) dan id-nya dipetakan lewat kategori + judul + nama file.
- Folder banner boleh ditaruh di dalam folder AniDrive sebagai `Banner/`.
- Menu Akun > Sumber konten: **Pakai Google Drive lagi** untuk kembali ke sumber lama.

## Struktur folder Drive
- Folder kategori (misalnya `Anime/`, `Hentai/`) berisi satu subfolder per judul; tiap subfolder berisi file video (episode), `cover.jpg`, dan `info.txt` opsional untuk sinopsis.
- Folder `Sex/` langsung berisi video (satu video = satu judul), cover 16:9 opsional dengan nama file yang sama.
- Folder `ASMR/` berisi audio (m4a, mp3, dan lainnya). Kalau tidak ada `cover.jpg`, sampul yang tertanam di file audio (m4a/mp3) dipakai otomatis; dibaca sekali dan disimpan di perangkat, tidak ditulis ke Drive.
- Subtitel `.srt`/`.vtt`/`.ass` dengan nama yang sama seperti videonya. Subtitel teks yang tertanam di file `.mkv` dipakai otomatis (subtitel gambar PGS/VobSub dan hardsub tidak bisa).
- Folder banner terpisah untuk gambar banner dan kartu "Tonton Klip".

Riwayat tonton, Daftarku, nilai, dan klip disinkronkan ke folder data aplikasi (tersembunyi) di Google Drive.

## Aplikasi Android (APK)
Sejak 2.0 folder `android/` berisi aplikasi Android asli (Java):
- Tampilan tetap situs AniDrive yang dibuka di WebView (fitur web baru langsung masuk tanpa APK baru). Halaman mendapat jembatan `window.AniNative` (hanya untuk alamat AniDrive sendiri, bukan iframe), kodenya di blok `<native-glue>` di `index.html`.
- **Pemutar asli** (ExoPlayer + decoder FFmpeg `org.jellyfin.media3:media3-ffmpeg-decoder`): dipakai otomatis untuk file yang codec-nya tidak didukung browser (audio DTS, Dolby TrueHD, E-AC3, video HEVC tertentu), atau untuk semua video kalau "Selalu pakai pemutar asli" dinyalakan di Pengaturan Aplikasi. File tidak diubah. Data video diambil halaman lewat `fetch('/drive/...')` (service worker & jalur Awanku yang sama) lalu dialirkan ke aplikasi per potongan.
- **Thumbnail** dibuat aplikasi (MediaMetadataRetriever) dan tetap jalan saat AniDrive ditutup (layanan latar + notifikasi). Unduhan (tombol Download) disimpan ke folder Download HP.
- **Layar penuh** diatur aplikasi, jadi tidak ada lagi notifikasi Chrome "Untuk keluar dari layar penuh, tarik dari bagian atas".
- **2.1:** notifikasi episode baru (JobScheduler tiap ~2 jam membuka halaman tanpa layar `?bgcheck=1` kalau aplikasi tertutup), Unduhan Pintar (`natSmart`: episode berikutnya dari Lanjutkan Menonton disimpan di cache offline, yang sudah ditonton dihapus), cast ke TV (server HTTP kecil di HP mengalirkan video ke Chromecast/Android TV lewat Default Media Receiver; DTS tidak didukung TV), widget "Lanjutkan Menonton" (`?resume=<id>`), tangkap adegan ke galeri.
- **3.1:** ExoPlayer mengambil MKV langsung dari `Tg.kt` (`?mkv=1&tap=1`); salinan bytenya dioper ke halaman (`Web.tap`, pesan biner jenis 3) dan dipindai `mkvsub.js` di halaman (`natTap`). Gambar utuh Awanku diperkecil di aplikasi (`img:1`, maks 1280 px). Cache video TDLib maks 3 GB (`Tg.cacheSize/cacheClear`), baca duluan episode berikutnya (`Tg.warm`). Laporan bug: `engText`/`memText`.
- **3.0:** mesin Telegram asli (`Tg.kt`, TDLib lewat `dev.g000sha256:tdl-coroutines`) mengambil isi Awanku Drive (`/drive/awk_*`) langsung tanpa lewat service worker & GramJS; login dengan kode QR yang disetujui sesi GramJS halaman (`acceptLogin`, tanpa login ulang), jalur lama tetap cadangan (sakelar "Mesin Telegram asli"). ExoPlayer jadi pemutar utama (`Nv.kt`): video digambar di TextureView di bawah WebView yang dibuat tembus, tombol & panel pemutar tetap halaman (`<video>` dibelokkan ke ExoPlayer di blok "3.0: ExoPlayer sebagai pemutar utama"), subtitel ASS tanpa terjemahan digambar libass (`io.github.peerless2012:ass-media`), SRT/VTT/terjemahan digambar halaman di `#vcue`; gagal memutar -> pemutar web di detik yang sama (sakelar "Pemutar ExoPlayer"). Resolusi super & SDR ke HDR (WebGL) hanya ada di pemutar web.
- **Cek update** di Pengaturan Aplikasi: membaca rilis terbaru di GitHub, mengunduh APK, memastikan paket & tanda tangan sama, lalu memasangnya lewat dialog Android.

Build: GitHub Actions (`.github/workflows/android-apk.yml`) membuat APK belum ditandatangani (draft release `apk-unsigned`). Tanda tangani di luar CI dengan `python3 scripts/apk-sign.py <unsigned.apk> rilis/AniDrive-X.Y.apk <anidrive.keystore> <sandi.txt>` (v1 + v2, kunci sama dengan 1.3-1.5), naikkan `versionCode`/`versionName` di `android/app/build.gradle` tiap rilis. Kunci tanda tangan sengaja tidak disimpan di repo. APK baru di `rilis/` otomatis jadi GitHub Release (`rilis.yml`).

## Pintasan keyboard di pemutar
- `Spasi` / `K`: putar atau jeda
- `←` / `J` dan `→` / `L`: mundur atau maju 10 detik (juga saat bilah posisi sedang dipilih)
- `F`: layar penuh, `M`: bisukan suara, `N`: episode berikutnya, `Esc`: tutup pemutar
- Kombinasi dengan Ctrl/Cmd/Alt dibiarkan untuk browser (misalnya Ctrl+F tidak lagi membuka layar penuh)

## Timer tidur di pemutar video
Tombol **Kecepatan** di pemutar juga berisi timer tidur: jeda video setelah 15/30/45/60 menit, atau di akhir episode yang sedang diputar (episode berikutnya tidak diputar otomatis). Sisa waktunya tampil di tombol itu. Menutup pemutar mematikan timer.

## Asisten AI
Tombol bintang di header membuka panel obrolan (muncul hanya kalau kunci AI terpasang dan akunnya diizinkan).
- **Asisten** (`api/asisten.js`): bantu cari judul, rekomendasi, sinopsis, dan buka/putar episode. Hanya membaca katalog.
- **Admin** (`api/admin.js`, khusus `ANIDRIVE_ADMIN_EMAIL`): AI mengubah `index.html`, `manifest.webmanifest`, atau `README.md` lewat branch `ai/admin-*` dan Pull Request. PR hanya bisa digabung dari aplikasi kalau status build Vercel commit itu lolos. Login, token, service worker, CSP, folder `api/`, workflow, dan Android tidak bisa diubah dari sini.

Environment variable di Vercel: `ANTHROPIC_API_KEY`, `ANIDRIVE_ADMIN_EMAIL`, `ANIDRIVE_GITHUB_TOKEN` (fine-grained, hanya repo ini: Contents read/write, Pull requests read/write, Commit statuses read). Opsional: `ANIDRIVE_ALLOWED_EMAILS`, `ANIDRIVE_AI_MODEL`, `ANIDRIVE_GITHUB_REPO`, batas pemakaian `ANIDRIVE_AI_LIMIT_JAM`/`_HARI` dan `ANIDRIVE_ADMIN_LIMIT_JAM`/`_HARI`.

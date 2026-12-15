# AniDrive

Aplikasi streaming pribadi ala Netflix yang memutar video langsung dari folder Google Drive.
Live: https://layarku-mocha.vercel.app

## Isi repo
- `index.html` — seluruh aplikasi (HTML, CSS, JS dalam satu file)
- `sw.js` — service worker yang meneruskan `/drive/<id>` ke Google Drive API pakai token login
- `manifest.webmanifest`, `icon-*.png`, `icon.svg` — supaya bisa dipasang sebagai aplikasi (PWA)
- `vercel.json` — header cache untuk Vercel

## Struktur folder Drive
- Folder kategori (misalnya `Anime/`, `Hentai/`) berisi satu subfolder per judul; tiap subfolder berisi file video (episode), `cover.jpg`, dan `info.txt` opsional untuk sinopsis.
- Folder `Sex/` langsung berisi video (satu video = satu judul), cover 16:9 opsional dengan nama file yang sama.
- Subtitel `.srt`/`.vtt` dengan nama yang sama seperti videonya.
- Folder banner terpisah untuk gambar banner dan kartu "Tonton Klip".

Riwayat tonton, Daftarku, nilai, dan klip disinkronkan ke folder data aplikasi (tersembunyi) di Google Drive.

## Aplikasi Android (APK)
Folder `android/` berisi project Trusted Web Activity yang membuka situs AniDrive di Chrome sebagai aplikasi (layar penuh, tanpa address bar). Verifikasi situs ada di `.well-known/assetlinks.json`. Kunci tanda tangan (`anidrive.keystore`) sengaja tidak disimpan di repo.

Build: `cd android && ANIDRIVE_KS_PASS=<sandi> gradle assembleRelease` (butuh Android SDK, `sdk.dir` di `local.properties`, dan `anidrive.keystore` di folder `android/`).

## Pintasan keyboard di pemutar
- `Spasi` / `K`: putar atau jeda
- `←` / `J` dan `→` / `L`: mundur atau maju 10 detik (juga saat bilah posisi sedang dipilih)
- `F`: layar penuh, `M`: bisukan suara, `N`: episode berikutnya, `Esc`: tutup pemutar
- Kombinasi dengan Ctrl/Cmd/Alt dibiarkan untuk browser (misalnya Ctrl+F tidak lagi membuka layar penuh)

## Asisten AI
Tombol bintang di header membuka panel obrolan (muncul hanya kalau kunci AI terpasang dan akunnya diizinkan).
- **Asisten** (`api/asisten.js`): bantu cari judul, rekomendasi, sinopsis, dan buka/putar episode. Hanya membaca katalog.
- **Admin** (`api/admin.js`, khusus `ANIDRIVE_ADMIN_EMAIL`): AI mengubah `index.html`, `manifest.webmanifest`, atau `README.md` lewat branch `ai/admin-*` dan Pull Request. PR hanya bisa digabung dari aplikasi kalau status build Vercel commit itu lolos. Login, token, service worker, CSP, folder `api/`, workflow, dan Android tidak bisa diubah dari sini.

Environment variable di Vercel: `ANTHROPIC_API_KEY`, `ANIDRIVE_ADMIN_EMAIL`, `ANIDRIVE_GITHUB_TOKEN` (fine-grained, hanya repo ini: Contents read/write, Pull requests read/write, Commit statuses read). Opsional: `ANIDRIVE_ALLOWED_EMAILS`, `ANIDRIVE_AI_MODEL`, `ANIDRIVE_GITHUB_REPO`, batas pemakaian `ANIDRIVE_AI_LIMIT_JAM`/`_HARI` dan `ANIDRIVE_ADMIN_LIMIT_JAM`/`_HARI`.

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

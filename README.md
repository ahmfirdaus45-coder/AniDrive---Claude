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

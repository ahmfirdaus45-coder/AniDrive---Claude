# AniDrive: yang perlu diketahui pemeriksa

Aplikasi streaming pribadi. Hampir semua tampilan ada di satu file `index.html` (JavaScript polos, baris panjang memang disengaja).
`sw.js` = service worker, `android/` = aplikasi Android (WebView + ExoPlayer + TDLib), `tests/` = tes.

Aturan pemilik (pelanggaran = penting):

- Belakang logo dan ikon di bagian atas harus transparan, juga saat digulir.
- Trailer tidak diputar di banner Beranda, hanya di halaman judul dan Klip.
- Mode aman menyembunyikan ASMR, Hentai, dan Sex. Ecchi tetap tampil.
- Sampul: gambar di folder dulu, baru AniList. Sampul musik kotak.
- Video selalu kualitas asli. Episode yang sudah diunduh dibaca dari HP.
- Sistem login dan pembatasan akses tidak boleh diubah.
- Kunci, sandi, token, dan nomor telepon tidak boleh masuk repo atau log.
- `git.deploymentEnabled` di `vercel.json` hanya diubah oleh workflow rilis.

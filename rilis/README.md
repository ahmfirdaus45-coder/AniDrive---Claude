# Rilis aplikasi Android AniDrive

| Versi | File | Ukuran | SHA-256 file |
|---|---|---|---|
| 3.0 (terbaru) | [AniDrive-3.0.apk](AniDrive-3.0.apk) | 35,6 MB | `fec33462e14f3db798fb3620578ae5bad525e2bd08daf330225fa1a77dfa87bb` |
| 2.9 | [AniDrive-2.9.apk](AniDrive-2.9.apk) | 7,1 MB | `a4b98a93a5224fa8ae22290b98e9056b893158ec11af3721db1f902b7f8e5dbe` |
| 2.8 | [AniDrive-2.8.apk](AniDrive-2.8.apk) | 11,4 MB | `bd916c8004d3ef2b6ed8c2e53d77d177a796ffc1c73aeb5ca752961f9c5a9340` |
| 2.7 | [AniDrive-2.7.apk](AniDrive-2.7.apk) | 10,9 MB | `a4fd4d9a0488aa31f1bfdaa9c57389ee4e941ccb8750529963aab73f4a18152b` |
| 2.6 | [AniDrive-2.6.apk](AniDrive-2.6.apk) | 10,4 MB | `b4cbca02de6f2cfc1263667985778f8c509c84efebc79609f77f3a3beef09ab0` |
| 2.4 | [AniDrive-2.4.apk](AniDrive-2.4.apk) | 10,4 MB | `a5f207b1a78d29971e519f74d20fbf68b8e9b924ca417bf3fdd0487d83a7bef4` |
| 2.3 | [AniDrive-2.3.apk](AniDrive-2.3.apk) | 10,4 MB | `c479f2fcbb4e658e077f372210585f7d32e0807e147bce2a7a50c4d2f3812f38` |
| 2.2 | [AniDrive-2.2.apk](AniDrive-2.2.apk) | 10,4 MB | `17030e16c1f5905c31be445e752b1bc8c5efd46b240c7b48ec0e6914d199245b` |
| 2.1 | [AniDrive-2.1.apk](AniDrive-2.1.apk) | 10,4 MB | `de98f7bb58bbf9b98fd88c0535f62d2e6a21971a11618941d6a335dead999906` |
| 2.0 | [AniDrive-2.0.apk](AniDrive-2.0.apk) | 7,5 MB | `73ce8bd99d16aab860454df564d88a145530e0abdfc6d93a2c2797ae86182cdd` |
| 1.5 | [AniDrive-1.5.apk](AniDrive-1.5.apk) | 1,9 MB | `7103f8dc95349a4d2735857b3b37c6d2a896dca70a16dec12c01c15fe84bb898` |
| 1.4 | [AniDrive-1.4.apk](AniDrive-1.4.apk) | 1,9 MB | `f3d759383721643dcdc6f505fcf55781180c69e5dba1e8ca689be8f3f7fd5568` |
| 1.3 | [AniDrive-1.3.apk](AniDrive-1.3.apk) | 2,0 MB | `30b6eed649be2fe91c56c935fbf7685ca229c5045bdfff593ec70a3829617fb3` |
| 1.1 | [AniDrive-1.1.apk](AniDrive-1.1.apk) | 1,7 MB | `f7cf08deb052372359e250712fa0efef5893e15282cc18281850ea3145605507` |

**Pasang:** unduh `AniDrive-3.0.apk` dari folder ini (buka file → **Download raw file**) atau dari [Releases](https://github.com/ahmfirdaus45-coder/AniDrive---Claude/releases/latest) → buka file di HP → izinkan pemasangan dari sumber ini. Mulai 2.0, versi berikutnya cukup lewat **Pengaturan Aplikasi → Cek update**.

**Dari 1.3/1.4/1.5 ke 2.x:** langsung pasang di atas aplikasi lama (kuncinya sama). 2.x adalah aplikasi asli (bukan Chrome lagi), jadi login Telegram/Awanku Drive perlu diulang sekali di aplikasi; riwayat, progres, dan thumbnail tersimpan di Awanku Drive jadi kembali sendiri.

**Dari 1.3/1.4 ke 1.5:** langsung pasang di atas aplikasi lama, tidak perlu dihapus (kuncinya sama). 1.4 ke bawah masih membuka alamat lama (layarku-mocha.vercel.app) yang sudah tidak dipakai, jadi perlu 1.5.

**Dari 1.1 ke 1.5:** hapus dulu aplikasi AniDrive lama sekali, baru pasang 1.5. Sejak 1.3 aplikasi ditandatangani dengan kunci baru (kunci 1.1 sudah tidak ada), jadi Android tidak mau memasangnya sebagai pembaruan. Login dan riwayat tonton tersimpan di Chrome dan Google Drive, bukan di APK.

- Paket `com.anidrive.app`, layar penuh otomatis. Versi 3.0: mesin Telegram asli (TDLib) mengambil isi Awanku Drive langsung dari aplikasi (jalur lama tetap jadi cadangan; sekali muncul perangkat baru "AniDrive Android" di Telegram, disetujui otomatis dari sesi AniDrive, tanpa login ulang), ExoPlayer jadi pemutar utama di bawah tampilan pemutar yang sama (gagal memutar -> otomatis pemutar web di detik yang sama), subtitel ASS digambar libass dengan warna, posisi, dan font aslinya, buffer video lebih besar. APK lebih besar karena membawa mesin Telegram, libass, dan FFmpeg. Versi 2.9: lebih lancar: potongan video dikirim sebagai data biner dan dibongkar di luar utas tampilan, layar 90/120 Hz dipakai kalau HP mendukung, APK lebih kecil (R8 + profil bawaan), dan efek hias turun otomatis saat HP keteteran. Versi 2.8: pemutar aplikasi menyambung lagi sendiri sampai 5 kali kalau sinyal putus sebentar, video yang gagal tampil sebagai galat dan subtitel tidak ikut dimatikan, tombol pemutar tidak muncul di jendela kecil, dan geseran kecerahan pertama tidak lompat ke 100%. Versi 2.7: lebih kokoh: tampilan yang macet dimulai ulang tanpa menutup aplikasi, layar pembuka dan layar gagal sendiri, pemutar menyambung lagi otomatis, tombol headset dan kontrol di layar kunci, satu pemutar untuk jendela kecil, ikon asli, dan alasan berhenti ikut di laporan bug. Versi 2.6: video SDR dijadikan HDR asli di pemutar aplikasi (tombol HDR di pemutar; HP yang tidak mendukung kembali ke warna biasa), plus semua isi 2.5 yang tidak dirilis terpisah: Lewati Intro/Rekap/Outro, gestur volume dan kecerahan, ketuk dua kali untuk maju/mundur, tahan untuk 2x, gaya subtitel. Versi 2.4: subtitel terpisah (.ass/.srt) dan warna lebih kuat di pemutar aplikasi, pengingat tayang muncul tepat waktu. Versi 2.3: layar penuh pemutar memutar layar HP sungguhan (bilah status & tarikan notifikasi ikut landscape), tombol pemutar lebih rapi, Cek update tidak lagi salah menolak tanda tangan (2.1/2.2 perlu pasang 2.3 manual sekali). Versi 2.2: tanpa garis gulir (scrollbar) di mana pun. Versi 2.1: notifikasi episode baru (dicek tiap ~2 jam walau ditutup), Unduhan Pintar (episode berikutnya diunduh otomatis untuk offline), cast ke TV (Chromecast/Android TV), widget layar utama Lanjutkan Menonton, tangkap adegan ke galeri. Versi 2.0: aplikasi Android asli (WebView + pemutar ExoPlayer/FFmpeg untuk audio DTS/TrueHD/E-AC3), thumbnail tetap dibuat saat aplikasi ditutup, tanpa notifikasi layar penuh Chrome, tombol Cek update; butuh Android 6 ke atas. Versi 1.5: alamat baru https://layarku-ani-drive.vercel.app (isi sama dengan 1.4, hanya alamat). Versi 1.4: ikon & logo baru (gambar utuh). Versi 1.3: ikon baru. Butuh Android 7 ke atas.
- Sertifikat penandatangan 1.3-3.0 (SHA-256): `C7:72:D4:5C:84:F0:17:9D:D1:32:11:5A:CB:29:88:51:F9:69:98:08:13:E5:CB:B2:99:E2:74:0E:25:C5:A8:3D`
- Sertifikat penandatangan 1.1 (SHA-256): `AE:4C:42:BF:2D:89:F9:56:5B:8D:D3:AA:14:E5:35:C9:B7:81:30:18:B4:7A:A5:17:81:D3:BA:B8:F2:32:BB:A2`
- Isi aplikasi diambil langsung dari https://layarku-ani-drive.vercel.app, jadi fitur dan perbaikan terbaru masuk otomatis tanpa APK baru. APK baru hanya perlu kalau bagian aplikasi asli (pemutar, layanan latar, ikon) berubah.
- File kunci penandatanganan sengaja **tidak** disimpan di repo.

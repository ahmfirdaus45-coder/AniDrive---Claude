# Robot subtitle AniDrive

Robot ini (GitHub Actions `Ekstrak subtitle`) berjalan tiap 6 jam, atau manual lewat tab **Actions → Ekstrak subtitle → Run workflow**.
Ia mencari video di Drive AniDrive yang belum punya file subtitel terpisah, mengeluarkan subtitel teks
(ASS/SSA/SRT) dari dalam video, lalu mengunggahnya ke folder yang sama, mis. `Episode 1.eng.ass`.
Subtitel berbentuk gambar (PGS/VobSub) dan hardsub tidak bisa dikeluarkan.

## Persiapan (sekali saja, ±10 menit)

Robot butuh izin menulis ke Drive atas nama akunmu. Pakai project Google Cloud yang sama dengan Client ID AniDrive.

1. **Jadikan aplikasi "In production"** — Google Cloud Console → *APIs & Services* → *OAuth consent screen* (atau *Google Auth Platform → Audience*) → **Publish app**.
   Tanpa ini, izin robot kedaluwarsa tiap 7 hari. Peringatan "aplikasi belum diverifikasi" boleh diabaikan untuk pemakaian pribadi.
2. **Buat OAuth client khusus robot** — *Credentials* → *Create credentials* → *OAuth client ID* → jenis **Web application**,
   isi *Authorized redirect URIs* dengan `https://developers.google.com/oauthplayground` → **Create**. Catat **Client ID** dan **Client secret**.
3. **Ambil refresh token** — buka https://developers.google.com/oauthplayground
   - ikon ⚙️ kanan atas → centang **Use your own OAuth credentials** → tempel Client ID & Client secret dari langkah 2.
   - di kolom kiri ketik `https://www.googleapis.com/auth/drive` → **Authorize APIs** → masuk dengan akun Drive AniDrive → izinkan.
   - **Exchange authorization code for tokens** → salin **Refresh token**.
4. **Simpan di GitHub** — repo ini → *Settings* → *Secrets and variables* → *Actions* → *New repository secret*, buat tiga:
   - `GDRIVE_CLIENT_ID`
   - `GDRIVE_CLIENT_SECRET`
   - `GDRIVE_REFRESH_TOKEN`
5. **Jalankan** — tab *Actions* → **Ekstrak subtitle** → **Run workflow**. Lihat log untuk daftar file yang diunggah.
6. Di AniDrive: **? → Sinkron ulang dari Drive**, lalu pilih subtitel di **Audio & Subtitle**.

Video yang sudah diperiksa ditandai di Drive (properti tersembunyi), jadi tidak diunduh ulang.

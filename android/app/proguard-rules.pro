# Nama kelas dibiarkan asli supaya catatan "Laporkan bug" tetap terbaca
-dontobfuscate
-keepattributes SourceFile,LineNumberTable
# dipanggil lewat nama (manifest / refleksi)
-keep class com.anidrive.app.CastOptions { *; }
-keep class androidx.media3.decoder.ffmpeg.** { *; }
-dontwarn org.checkerframework.**

#!/usr/bin/env bash
# Dipakai oleh .github/workflows/uji-android.yml. Gagal = aplikasi mati sendiri di salah satu langkah.
set -u
P=com.anidrive.app; O=hasil-uji; mkdir -p $O; bad=0
# satu perintah yang macet tidak boleh menggantung seluruh uji
adb(){ timeout -k 5 "${T:-45}" "$(type -P adb)" "$@"; local r=$?; [ $r -ge 124 ] && echo "(adb macet: $*)" | cut -c1-120 >&2; return $r; }
adb root >/dev/null; adb wait-for-device; sleep 3
T=180 adb install -r -g android/app/build/outputs/apk/uji/app-uji.apk || exit 1
foto(){ echo "$(date +%T) $1"; adb exec-out screencap -p > "$O/$1.png"; }
pid(){ adb shell pidof $P | tr -d '\r'; }
cek(){ local n; n=$(pid); if [ -n "$n" ] && [ "$n" = "${A:-$n}" ]; then echo "LOLOS $1 (pid $n)"; else echo "GAGAL $1 (pid '${A:-}' -> '$n')"; bad=1; fi; foto "$1"; A=$(pid); }
buka(){ adb shell am start -n $P/.MainActivity >/dev/null; }
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1
adb logcat -c
# 1. dibuka pertama kali tanpa internet: harus ada layar AniDrive sendiri, lalu pulih saat internet kembali
adb shell svc wifi disable; adb shell svc data disable; sleep 4
buka; sleep 12; A=$(pid); cek 1-tanpa-internet
adb shell svc wifi enable; adb shell svc data enable; sleep 30; cek 2-internet-kembali
adb logcat -d -v time | grep 'uji mesin Telegram' > $O/mesin-telegram.txt
# 2. mesin tampilan dimatikan paksa (seperti saat memori HP habis)
for i in 1 2; do
  R=$(adb shell 'pgrep -f sandboxed_process' | tr -d '\r' | tr '\n' ' ')
  echo "mesin tampilan: ${R:-tidak ketemu}"; [ -z "$R" ] && bad=1
  for r in $R; do adb shell kill -9 "$r" 2>/dev/null; done; sleep 1; foto "3-saat-mati-$i"; sleep 20; cek "3-mesin-mati-$i"
done
# 3. pemutar aplikasi dengan alamat yang tidak ada: menyambung lagi lalu menampilkan galat, tidak mati
adb shell "am start -n $P/.PlayerActivity --es item '{\"t\":\"play\",\"src\":\"https://layarku-ani-drive.vercel.app/tidak-ada.mp4\",\"title\":\"Uji\",\"ep\":\"uji\",\"look\":1,\"hdr\":true}'" >/dev/null
sleep 6; cek 4-pemutar
W=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); echo "layar $W"
adb shell input tap 1100 500; sleep 1; foto 5-kontrol
adb shell input swipe 1700 800 1700 350 400; sleep 0.3; foto 6-volume
adb shell input swipe 500 350 500 800 400; sleep 0.3; foto 7-kecerahan
sleep 25; cek 8-pemutar-galat
adb shell input keyevent KEYCODE_BACK; sleep 3; cek 9-kembali
# 3b. video sungguhan
T=520 timeout 520 python3 scripts/uji-putar.py || bad=1
buka; sleep 3; A=$(pid)
# 4. ditinggal lalu dibuka lagi, layar diputar, sentuhan acak
for i in 1 2 3; do adb shell input keyevent KEYCODE_HOME; sleep 1; buka; sleep 1; done; cek 10-bolak-balik
T=300 adb shell monkey -p $P --pct-syskeys 0 --pct-appswitch 5 --throttle 90 -s 7 1500 > $O/monkey.txt 2>&1; tail -3 $O/monkey.txt
# HP virtual tanpa GPU kadang macet di penggambaran bawaan Android (syncAndDrawFrame); itu bukan galat aplikasi
macetgpu=0; grep -q "NOT RESPONDING" $O/monkey.txt && grep -A6 '^"main" prio' $O/monkey.txt | head -14 | grep -q "native:" && grep -q "syncAndDrawFrame" $O/monkey.txt && macetgpu=1
echo "macet penggambaran HP virtual: $macetgpu"
grep -q "// CRASH: $P" $O/monkey.txt || { [ $macetgpu = 0 ] && grep -q "NOT RESPONDING: $P" $O/monkey.txt; } && { echo "GAGAL sentuhan acak"; bad=1; }
buka; sleep 3; A=$(pid); cek 11-sesudah-acak
adb logcat -d -v time > $O/logcat.txt
echo "mesin dimulai ulang: $(grep -c 'mesin tampilan mati' $O/logcat.txt)x"; grep -q 'mesin tampilan mati' $O/logcat.txt || bad=1
adb shell cat /data/data/$P/files/catatan-mati.txt
cat $O/mesin-telegram.txt; grep -q 'uji mesin Telegram: AuthorizationState' $O/mesin-telegram.txt $O/logcat.txt || { echo "GAGAL mesin Telegram tidak termuat"; bad=1; }
grep -n "FATAL EXCEPTION\|ANR in $P\|Fatal signal" -A12 $O/logcat.txt | grep -v "^--$" | head -60 | tee $O/galat.txt
grep -q "FATAL EXCEPTION" $O/galat.txt && bad=1; [ $macetgpu = 0 ] && grep -q "ANR in $P" $O/galat.txt && bad=1
# 5. 3.0: ExoPlayer pemutar utama (paling akhir: emulator tanpa GPU kadang mati sendiri saat menggambar video di
# TextureView di bawah halaman, galat "ColorBuffer" milik emulator; HP yang hilang dari adb = emulator mati, bukan aplikasi)
adb logcat -c
T=480 timeout 480 env UJI_NV=1 python3 scripts/uji-putar.py; r=$?
sleep 8; hidup=$(timeout 15 "$(type -P adb)" shell echo hidup 2>/dev/null | tr -d '\r')
if [ "$hidup" != hidup ]; then echo "DILEWATI sisa uji ExoPlayer utama: emulator mati (galat GPU emulator)"
elif [ $r != 0 ]; then echo "GAGAL ExoPlayer utama"; bad=1; fi
adb logcat -d -v time 2>/dev/null | grep -A14 "FATAL EXCEPTION" | head -40 | tee $O/galat-nv.txt; [ -s $O/galat-nv.txt ] && bad=1
echo "hasil: $bad"; exit $bad

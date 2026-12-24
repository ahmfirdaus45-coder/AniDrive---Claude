O=hasil-uji; mkdir -p $O
adb root; adb wait-for-device; sleep 3; adb install -r -g android/app/build/outputs/apk/uji/app-uji.apk
adb logcat -G 8M; adb logcat -c
timeout 500 python3 scripts/diag.py
timeout 60 adb logcat -d -v time > $O/logcat.txt
grep -E "AniDrive|chromium|AndroidRuntime|ExoPlayer" $O/logcat.txt | cut -c1-300 | head -150

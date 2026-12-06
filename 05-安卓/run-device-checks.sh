#!/usr/bin/env bash
set -euo pipefail
mkdir -p android-delivery/device-checks
collect() {
  status=$?
  timeout 15s adb logcat -d > android-delivery/logcat.txt || true
  timeout 15s adb shell dumpsys webviewupdate > android-delivery/webview-provider.txt || true
  timeout 15s adb pull /sdcard/Android/data/com.koibunny.cozycatpuzzle.debug/files/smoke/. android-delivery/device-checks/ || true
  exit "$status"
}
trap collect EXIT
adb shell svc wifi disable
adb shell svc data disable
gradle -p 05-安卓 :app:connectedDebugAndroidTest --stacktrace 2>&1 | tee android-delivery/native-test.log
adb install -r android-delivery/cozy-cat-puzzle-v0.3.0-android.apk
adb shell am start -n com.koibunny.cozycatpuzzle/.MainActivity
sleep 8
adb exec-out screencap -p > android-delivery/release-start.png

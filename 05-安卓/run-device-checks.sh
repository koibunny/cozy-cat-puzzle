#!/usr/bin/env bash
set -euo pipefail
scope="${1:-full}"
game_version=$(node -p "require('./04-可玩原型/package.json').version")
mkdir -p android-delivery/device-checks
collect() {
  status=$?
  timeout 15s adb logcat -d > android-delivery/logcat.txt || true
  timeout 15s adb shell dumpsys webviewupdate > android-delivery/webview-provider.txt || true
  timeout 15s adb pull /sdcard/Android/data/com.koibunny.cozycatpuzzle.debug/files/smoke/. android-delivery/device-checks/ || true
  exit "$status"
}
trap collect EXIT
# Keep a record even if the emulator disconnects before the EXIT trap.
adb logcat -v threadtime -b crash -b system -b main '*:W' > android-delivery/device-live.log 2>&1 &
# Use a phone-sized WebView with a smaller software rendering surface.
adb shell wm size 720x1280
adb shell wm density 300
adb shell svc wifi disable
adb shell svc data disable
adb install -r 05-安卓/app/build/outputs/apk/debug/app-debug.apk
adb install -r 05-安卓/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
if [ "$scope" = export ]; then
  adb shell am instrument -w -r -e class com.koibunny.cozycatpuzzle.GameSmokeTest#zExportRecordsThroughSystemPicker com.koibunny.cozycatpuzzle.debug.test/androidx.test.runner.AndroidJUnitRunner | tee android-delivery/native-test.log
elif [ "$scope" = audio ]; then
  adb shell am instrument -w -r -e class com.koibunny.cozycatpuzzle.GameSmokeTest#audioControlsAndLifecycle com.koibunny.cozycatpuzzle.debug.test/androidx.test.runner.AndroidJUnitRunner | tee android-delivery/native-test.log
else
  adb shell am instrument -w -r com.koibunny.cozycatpuzzle.debug.test/androidx.test.runner.AndroidJUnitRunner | tee android-delivery/native-test.log
fi
adb pull /sdcard/Android/data/com.koibunny.cozycatpuzzle.debug/files/smoke/. android-delivery/device-checks/
if [ "$scope" != audio ]; then
  node -e "const r=require('./android-delivery/device-checks/android-export.json');if(!r.passed||!r.jsonReadBack)process.exit(1);console.log('System document export passed: '+r.recordsWrittenAndRead+' records');"
fi
if [ "$scope" != export ]; then
  node -e "const r=require('./android-delivery/device-checks/android-audio.json');if(!r.passed)process.exit(1);console.log('Native music controls and lifecycle passed');"
fi
if [ "$scope" = full ]; then
  node -e "const r=require('./android-delivery/device-checks/android-smoke.json');if(!r.passed||r.completed.length!==20||r.backgrounds.length<20||new Set(r.backgrounds.map(b=>b.theme)).size!==4||r.backgrounds.some(b=>!b.allLoaded||!b.transparent))process.exit(1);console.log('Native Android touch checks passed: '+r.completed.length+' levels and all four backgrounds');"
fi
if [ -n "${COZY_UPDATE_FROM:-}" ]; then
  mkdir -p release-update-input
  gh release download "v$COZY_UPDATE_FROM" --repo "$GITHUB_REPOSITORY" --pattern "cozy-cat-puzzle-v$COZY_UPDATE_FROM-android.apk" --dir release-update-input
  adb install -r "release-update-input/cozy-cat-puzzle-v$COZY_UPDATE_FROM-android.apk" | tee android-delivery/release-update-install.txt
fi
adb install -r "android-delivery/cozy-cat-puzzle-v$game_version-android.apk"
COZY_CURRENT_VERSION="$game_version" node -e "const fs=require('fs');fs.writeFileSync('android-delivery/release-update.json',JSON.stringify({previousVersion:process.env.COZY_UPDATE_FROM||null,version:process.env.COZY_CURRENT_VERSION,installed:true,updatedWithoutUninstall:!!process.env.COZY_UPDATE_FROM,scope:'Android 15 emulator; signed APK installation/update; not a physical phone'},null,2));"
adb shell am start -n com.koibunny.cozycatpuzzle/.MainActivity
sleep 60
adb exec-out screencap -p > android-delivery/release-start.png
adb shell pidof com.koibunny.cozycatpuzzle > android-delivery/release-pid.txt

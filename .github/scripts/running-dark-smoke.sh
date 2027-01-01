#!/usr/bin/env bash
# Installs the test APK, plays into the first night by tapping what is on screen, and fails on a crash.
set -euo pipefail
app=tech.projectbase.runningdark
mkdir -p smoke
adb install -r running-dark-test.apk
adb logcat -c
adb shell am start -W -n "$app/.MainActivity" | tee smoke/start.txt
sleep 12
shot() { adb exec-out screencap -p > "smoke/$1.png"; }
# Taps the button whose text starts with $1, found the way a screen reader would
tap() {
  for _ in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    adb shell cat /sdcard/ui.xml > smoke/ui.xml || true
    spot=$(python3 - "$1" <<'PY'
import re, sys
for node in re.findall(r"<node [^>]*>", open("smoke/ui.xml", errors="replace").read()):
    text = re.search(r' text="([^"]*)"', node)
    box = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if text and box and text[1].startswith(sys.argv[1]):
        a, b, c, d = map(int, box.groups())
        print((a + c) // 2, (b + d) // 2)
        break
PY
)
    if [ -n "$spot" ]; then adb shell input tap $spot; sleep 3; return 0; fi
    sleep 3
  done
  echo "No button called $1"; shot missing; return 1
}
shot 1-title
tap "Take the job"; shot 2-how-rough
tap "Fair"; shot 3-cargo
tap "Crude oil"; shot 4-chart
tap "Hint"; sleep 5; shot 5-hint
tap "Sail"; sleep 6; shot 6-at-sea
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
sleep 4; shot 7-sideways
adb shell dumpsys gfxinfo "$app" > smoke/frames.txt || true
adb logcat -d > smoke/logcat.txt
if grep -E "FATAL EXCEPTION|ANR in $app|Uncaught (Type|Reference|Syntax)Error" smoke/logcat.txt; then exit 1; fi
adb shell pidof "$app"

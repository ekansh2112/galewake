#!/usr/bin/env bash
# Installs the test APK, plays into the first night by tapping what is on screen, and fails on a crash.
set -euo pipefail
app=tech.projectbase.runningdark
mkdir -p smoke
# Whatever happens, the log ends with pictures of the run, and with the reason if the app stopped
report() {
  code=$?
  set +e
  if [ $code -ne 0 ]; then
    adb exec-out screencap -p > smoke/9-last.png
    echo "REASON: window in front:"; adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp"
    echo "REASON: app process: $(adb shell pidof "$app")"
    adb shell dumpsys activity exit-info "$app" | head -30 | sed "s/^/REASON /"
    adb logcat -d -b all | grep -aE "$app|chromium|Capacitor|libc  |DEBUG  |lowmemorykiller|lmkd|am_(kill|proc_died|anr|crash)|ANR in" | tail -70 | cut -c1-230 | sed "s/^/REASON /"
  fi
  # Small copies in the log, so the run can be looked at without downloading anything
  python3 -m pip install -q --disable-pip-version-check pillow 2>/dev/null || python3 -m pip install -q --user --break-system-packages pillow
  python3 - <<'PY'
import base64, glob, io
from PIL import Image
pictures = [Image.open(f).convert("RGB") for f in sorted(glob.glob("smoke/*.png"))]
for p in pictures:
    p.thumbnail((260, 560))
sheet = Image.new("RGB", (sum(p.width + 6 for p in pictures), max(p.height for p in pictures)))
x = 0
for p in pictures:
    sheet.paste(p, (x, 0))
    x += p.width + 6
out = io.BytesIO()
sheet.save(out, "JPEG", quality=70)
text = base64.b64encode(out.getvalue()).decode()
for i in range(0, len(text), 4000):
    print("PICTURE", text[i:i + 4000])
PY
}
trap report EXIT
adb install -r running-dark-test.apk
adb logcat -c
adb shell am start -W -n "$app/.MainActivity" | tee smoke/start.txt
sleep 12
# Who is holding on to Google's font provider, if anyone
for who in "" "$app"; do adb shell dumpsys activity providers $who | grep -aiE -A14 "fonts.provider" | sed "s/^/TIE /" | head -30; done || true
adb logcat -d | grep -aiE "font|emoji" | head -20 | cut -c1-220 | sed "s/^/TIE /" || true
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
tap "Calm"; shot 3-guide
# A fresh emulator has never played, so the first-run card always shows
tap "Start the job"; shot 3-cargo
tap "Crude oil"; shot 4-chart
for _ in 1 2 3 4; do tap "Hint" || break; sleep 4; done; shot 5-hint
tap "Sail"; sleep 6; shot 6-at-sea
# Back must not lose the night: the same game is there, paused, on return
before=$(adb shell pidof "$app"); adb shell input keyevent 4; sleep 3
adb shell am start -n "$app/.MainActivity" >/dev/null; sleep 3
[ "$before" = "$(adb shell pidof "$app")" ] || { echo "Back closed the game"; exit 1; }
tap "Keep going"; shot 6a-back-again
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
sleep 4; shot 7-sideways
# Two thousand random taps and swipes, upright and sideways. Any crash or freeze ends it with an error.
adb shell settings put system user_rotation 0
adb shell monkey -p "$app" --pct-touch 75 --pct-motion 20 --pct-rotation 5 --throttle 60 -s 7 2000 > smoke/monkey.txt 2>&1 || true
tail -3 smoke/monkey.txt
if grep -qE "CRASH|NOT RESPONDING|aborted" smoke/monkey.txt; then grep -E -A12 "CRASH|NOT RESPONDING" smoke/monkey.txt | head -40; fi
echo "Why the app has stopped before, if it has:"; adb shell dumpsys activity exit-info "$app" | grep -E "reason=|description=" | head || true
adb shell dumpsys gfxinfo "$app" > smoke/frames.txt || true
adb logcat -d > smoke/logcat.txt
if grep -E "Process: $app|ANR in $app|Uncaught (Type|Reference|Syntax)Error" smoke/logcat.txt; then exit 1; fi
# Nothing may tie the app to another app's life
if grep -aE "Killing .*$app.*depends on provider" smoke/logcat.txt; then exit 1; fi

if ! adb shell pidof "$app"; then
  echo "The app is no longer running. The end of the phone's log:"
  adb shell dumpsys activity exit-info "$app" | head -40 || true
  grep -aE "$app|chromium|crash|DEBUG|lowmemory|lmkd|ActivityManager: (Kill|Process)|WIN DEATH" smoke/logcat.txt | tail -60 | cut -c1-240
  exit 1
fi

#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-android-ui-artifacts}"
mkdir -p "$OUT_DIR"
PKG="tech.projectbase.galewake"
ACTIVITY="${PKG}/.MainActivity"

adb wait-for-device
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell settings put system accelerometer_rotation 0
adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell pm clear "$PKG"

current_focus() {
  adb shell dumpsys window | tr -d '\r' | grep 'mCurrentFocus=' | head -n 1 || true
}

resumed_activity() {
  adb shell dumpsys activity activities | tr -d '\r' | grep -E 'topResumedActivity=|mResumedActivity:' | head -n 1 || true
}

screen_shows_game() {
  local shot="/tmp/galewake-foreground.png"
  adb exec-out screencap -p > "$shot" || return 1
  python3 - "$shot" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
if w <= h:
    raise SystemExit(1)
left = im.getpixel((2, h // 2))
right = im.getpixel((w - 3, h // 2))
# Landscape Galewake is letterboxed on this emulator.
if sum(left) < 50 or sum(right) < 50:
    raise SystemExit(0)
raise SystemExit(1)
PY
}

game_is_foreground() {
  local focus resumed
  focus="$(current_focus)"
  resumed="$(resumed_activity)"
  echo "focus: ${focus:-<none>}"
  echo "resumed: ${resumed:-<none>}"
  if echo "$focus" | grep -Eq 'ImmersiveModeConfirmation|Not Responding|Application Not Responding|ANR'; then
    return 1
  fi
  if echo "$focus" | grep -q "$PKG"; then
    return 0
  fi
  if echo "$resumed" | grep -q "$PKG"; then
    return 0
  fi
  if screen_shows_game; then
    echo "Galewake is visible even though window focus is elsewhere."
    return 0
  fi
  return 1
}

launch_game() {
  adb shell am start -W -n "$ACTIVITY"
}

bring_game_forward() {
  if screen_shows_game; then
    launch_game || true
    return 0
  fi
  echo "SAFETY NET: Galewake is not visible; force-stopping and relaunching."
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  launch_game || true
}

save_failure_evidence() {
  adb exec-out screencap -p > "$OUT_DIR/screen1-android-failure.png" || true
  adb logcat -d -t 200 > "$OUT_DIR/logcat.txt" || true
}

launch_game
sleep 8

dismiss_blockers() {
  local dump="/tmp/uidump.xml"
  local focus
  for _ in $(seq 1 10); do
    if game_is_foreground; then
      return 0
    fi
    focus="$(current_focus)"
    if ! echo "$focus" | grep -Eq 'ImmersiveModeConfirmation|Not Responding|Application Not Responding|ANR|Dialog'; then
      echo "SAFETY NET: Galewake is not focused; relaunching."
      bring_game_forward
      sleep 3
      continue
    fi
    if ! adb shell uiautomator dump /sdcard/uidump.xml >/tmp/uidump.log 2>&1; then
      echo "uiautomator dump failed"
      cat /tmp/uidump.log || true
      sleep 1
      continue
    fi
    adb pull /sdcard/uidump.xml "$dump" >/dev/null
    if python3 - "$dump" <<'PY'
import re
import subprocess
import sys

text = open(sys.argv[1], encoding="utf-8", errors="ignore").read()

def nodes():
    for node in re.findall(r"<node\b[^>]*>", text):
        label = re.search(r'(?:text|content-desc)="([^"]*)"', node)
        bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
        if label and bounds and label.group(1):
            x1, y1, x2, y2 = map(int, bounds.groups())
            yield label.group(1), (x1 + x2) // 2, (y1 + y2) // 2

found = {label: (x, y) for label, x, y in nodes()}
labels = " | ".join(found)
print(f"ui: {labels}")
choice = None
lower = text.lower()
if "responding" in lower:
    choice = found.get("Close app") or found.get("Wait")
else:
    choice = found.get("Got it") or found.get("OK") or found.get("GOT IT")
if choice is None:
    sys.exit(2)
print(f"dismiss tap {choice[0]} {choice[1]}")
subprocess.check_call(["adb", "shell", "input", "tap", str(choice[0]), str(choice[1])])
PY
    then
      sleep 1
    else
      sleep 1
    fi
  done
  return 1
}

dismiss_blockers || true
echo "focus after launch: $(current_focus)"

landscape_size() {
  local size width height
  size="$(adb shell wm size | tr -d '\r' | awk -F': ' '{print $2}' | tail -n1)"
  width="${size%x*}"
  height="${size#*x}"
  if [ "$width" -lt "$height" ]; then
    echo "$height $width"
  else
    echo "$width $height"
  fi
}

for _ in $(seq 1 20); do
  read -r WIDTH HEIGHT <<<"$(landscape_size)"
  SHOT_SIZE="$(adb exec-out screencap -p | python3 -c 'import sys; data=sys.stdin.buffer.read(); print(int.from_bytes(data[16:20],"big"), int.from_bytes(data[20:24],"big"))')"
  SHOT_W="${SHOT_SIZE% *}"
  SHOT_H="${SHOT_SIZE#* }"
  if [ "$SHOT_W" -gt "$SHOT_H" ]; then
    WIDTH="$SHOT_W"
    HEIGHT="$SHOT_H"
    break
  fi
  adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
  sleep 1
done

if [ "${SHOT_W:-0}" -le "${SHOT_H:-1}" ]; then
  echo "Emulator stayed in portrait (${SHOT_W}x${SHOT_H}); Screen 1 needs landscape." >&2
  exit 1
fi

dismiss_blockers || {
  echo "Galewake is not in the foreground." >&2
  current_focus >&2 || true
  save_failure_evidence
  exit 1
}

adb exec-out screencap -p > "$OUT_DIR/screen1-android-title.png"
read -r CANVAS_LEFT CANVAS_TOP CANVAS_RIGHT CANVAS_BOTTOM <<<"$(python3 - "$OUT_DIR/screen1-android-title.png" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()

def differs(color, ref):
    return abs(color[0] - ref[0]) + abs(color[1] - ref[1]) + abs(color[2] - ref[2]) > 36

left_ref = px[2, h // 2]
right_ref = px[w - 3, h // 2]
top_ref = px[w // 2, 2]
bottom_ref = px[w // 2, h - 3]
letterbox = px[2, h // 2]

def is_letterbox(color):
    return sum(color) < 90 and differs(color, (255, 255, 255))

left = 0
if is_letterbox(left_ref):
    left = next((x for x in range(w) if differs(px[x, h // 2], left_ref)), 0)
right = w - 1
if is_letterbox(right_ref):
    right = next((x for x in range(w - 1, -1, -1) if differs(px[x, h // 2], right_ref)), w - 1)
top = 0
if is_letterbox(top_ref) and is_letterbox(letterbox):
    top = next((y for y in range(h) if differs(px[w // 2, y], top_ref)), 0)
bottom = h - 1
if is_letterbox(bottom_ref) and is_letterbox(letterbox):
    bottom = next((y for y in range(h - 1, -1, -1) if differs(px[w // 2, y], bottom_ref)), h - 1)
if right - left < w * 0.4 or bottom - top < h * 0.4:
    raise SystemExit(f"could not find game canvas in {w}x{h} title screenshot")
print(left, top, right, bottom)
PY
)"
echo "canvas ${CANVAS_LEFT},${CANVAS_TOP} ${CANVAS_RIGHT},${CANVAS_BOTTOM}"

map_x() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_RIGHT" <<'PY'
import sys
gx, left, right = map(float, sys.argv[1:])
print(int(round(left + gx * ((right - left + 1.0) / 1280.0))))
PY
}

map_y() {
  python3 - "$1" "$CANVAS_TOP" "$CANVAS_BOTTOM" <<'PY'
import sys
gy, top, bottom = map(float, sys.argv[1:])
print(int(round(top + gy * ((bottom - top + 1.0) / 720.0))))
PY
}

NEW_X="$(map_x 640)"
NEW_Y="$(map_y 245)"
CANNON_X="$(map_x 1174)"
CANNON_Y="$(map_y 590)"
DASH_X="$(map_x 1062)"
DASH_Y="$(map_y 622)"

knob_pixels() {
  python3 - "$1" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()
n = 0
for y in range(int(h * 0.55), h):
    for x in range(int(w * 0.02), int(w * 0.40)):
        r, g, b = px[x, y]
        if r > 220 and g > 200 and 150 < b < 215 and r - b > 20:
            n += 1
print(n)
PY
}

reached_sea=0
for attempt in 1 2 3 4; do
  dismiss_blockers || true
  echo "NEW VOYAGE attempt ${attempt} at ${NEW_X},${NEW_Y}"
  adb shell input tap "$NEW_X" "$NEW_Y"
  sleep 4
  adb exec-out screencap -p > "$OUT_DIR/screen1-android-idle.png"
  KNOBS="$(knob_pixels "$OUT_DIR/screen1-android-idle.png")"
  echo "idle knob pixels: ${KNOBS}"
  if [ "$KNOBS" -ge 30 ]; then
    reached_sea=1
    break
  fi
done

if [ "$reached_sea" -ne 1 ]; then
  echo "Screen 1 did not show the joystick after NEW VOYAGE." >&2
  current_focus >&2 || true
  save_failure_evidence
  exit 1
fi

read -r JOY_X JOY_Y <<<"$(python3 - "$OUT_DIR/screen1-android-idle.png" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()
sx = sy = n = 0
for y in range(int(h * 0.55), h):
    for x in range(int(w * 0.02), int(w * 0.40)):
        r, g, b = px[x, y]
        if r > 220 and g > 200 and 150 < b < 215 and r - b > 20:
            sx += x
            sy += y
            n += 1
if n < 30:
    raise SystemExit("idle joystick knob not found")
print(int(round(sx / n)), int(round(sy / n)))
PY
)"
DRAG_X=$((JOY_X + 42))
DRAG_Y=$((JOY_Y + 28))
echo "joystick drag ${JOY_X},${JOY_Y} -> ${DRAG_X},${DRAG_Y}"

adb shell screenrecord --time-limit 12 --bit-rate 4000000 /sdcard/screen1-open-sea.mp4 &
RECORD_PID=$!
sleep 1

adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
sleep 0.15
held_moved=0
for attempt in 1 2 3; do
  adb shell input motionevent MOVE "$DRAG_X" "$DRAG_Y"
  for _ in $(seq 1 12); do
    sleep 0.2
    adb exec-out screencap -p > "$OUT_DIR/screen1-android-joystick-held.png"
    if python3 - "$OUT_DIR/screen1-android-idle.png" "$OUT_DIR/screen1-android-joystick-held.png" <<'PY'
import sys
from PIL import Image

def centroid(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    sx = sy = n = 0
    for y in range(int(h * 0.55), int(h * 0.99)):
        for x in range(int(w * 0.02), int(w * 0.40)):
            r, g, b = px[x, y]
            if r > 220 and g > 200 and 150 < b < 215 and r - b > 20:
                sx += x
                sy += y
                n += 1
    if n < 30:
        raise SystemExit(1)
    return sx / n, sy / n

idle = centroid(sys.argv[1])
held = centroid(sys.argv[2])
raise SystemExit(0 if held[0] - idle[0] >= 12 and held[1] - idle[1] >= 8 else 1)
PY
    then
      held_moved=1
      break
    fi
  done
  if [ "$held_moved" -eq 1 ]; then
    break
  fi
  echo "joystick knob had not moved yet; sending the drag again"
done
if [ "$held_moved" -ne 1 ]; then
  echo "Joystick knob did not move while the drag was held." >&2
fi
adb shell input motionevent UP "$DRAG_X" "$DRAG_Y"
returned=0
for _ in $(seq 1 15); do
  sleep 0.2
  adb exec-out screencap -p > "$OUT_DIR/screen1-android-joystick-released.png"
  if python3 - "$OUT_DIR/screen1-android-idle.png" "$OUT_DIR/screen1-android-joystick-released.png" <<'PY'
import sys
from PIL import Image

def centroid(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    sx = sy = n = 0
    for y in range(int(h * 0.55), int(h * 0.99)):
        for x in range(int(w * 0.02), int(w * 0.40)):
            r, g, b = px[x, y]
            if r > 220 and g > 200 and 150 < b < 215 and r - b > 20:
                sx += x
                sy += y
                n += 1
    if n < 30:
        raise SystemExit(1)
    return sx / n, sy / n

idle = centroid(sys.argv[1])
released = centroid(sys.argv[2])
dist = ((released[0] - idle[0]) ** 2 + (released[1] - idle[1]) ** 2) ** 0.5
print(f"release settle distance {dist:.2f}")
raise SystemExit(0 if dist <= 12 else 1)
PY
  then
    returned=1
    break
  fi
done
if [ "$returned" -ne 1 ]; then
  echo "Joystick knob had not returned before the release screenshot." >&2
fi

adb shell input tap "$CANNON_X" "$CANNON_Y"
sleep 0.3
adb shell input tap "$DASH_X" "$DASH_Y"
sleep 1.2

wait "$RECORD_PID" || true
adb pull /sdcard/screen1-open-sea.mp4 "$OUT_DIR/screen1-open-sea.mp4"
adb shell rm -f /sdcard/screen1-open-sea.mp4
adb logcat -d -t 80 > "$OUT_DIR/logcat.txt" || true

python3 - "$OUT_DIR" <<'PY'
import sys
from pathlib import Path
from PIL import Image

out = Path(sys.argv[1])

def centroid(path: Path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    if w <= h:
        raise SystemExit(f"{path.name}: expected landscape screenshot, got {w}x{h}")
    px = im.load()
    x0, y0, x1, y1 = int(w * 0.02), int(h * 0.55), int(w * 0.40), int(h * 0.99)
    sx = sy = n = 0
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = px[x, y]
            if r > 220 and g > 200 and 150 < b < 215 and r - b > 20:
                sx += x
                sy += y
                n += 1
    if n < 30:
        raise SystemExit(f"{path.name}: joystick knob pixels missing ({n})")
    return sx / n, sy / n, n

idle = centroid(out / "screen1-android-idle.png")
held = centroid(out / "screen1-android-joystick-held.png")
released = centroid(out / "screen1-android-joystick-released.png")
print({"idle": idle, "held": held, "released": released})
if held[0] - idle[0] < 12 or held[1] - idle[1] < 8:
    raise SystemExit(f"Android joystick knob did not move down-right: idle={idle} held={held}")
if ((released[0] - idle[0]) ** 2 + (released[1] - idle[1]) ** 2) ** 0.5 > 12:
    raise SystemExit(f"Android joystick knob did not return to center: idle={idle} released={released}")
PY

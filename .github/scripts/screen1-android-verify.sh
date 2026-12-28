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

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell pm clear "$PKG"
adb shell am start -W -n "$ACTIVITY"
sleep 10

for _ in $(seq 1 20); do
  FOCUS="$(adb shell dumpsys window | tr -d '\r' | grep -E 'mCurrentFocus|mFocusedApp' | head -n 4 || true)"
  echo "$FOCUS"
  if echo "$FOCUS" | grep -q "$PKG"; then
    break
  fi
  adb shell am start -W -n "$ACTIVITY" >/dev/null
  sleep 1
done
if ! adb shell dumpsys window | tr -d '\r' | grep -E 'mCurrentFocus|mFocusedApp' | grep -q "$PKG"; then
  echo "Galewake did not reach the foreground." >&2
  exit 1
fi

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

map_x() {
  python3 - "$1" "$WIDTH" "$HEIGHT" <<'PY'
import sys
gx, width, height = map(float, sys.argv[1:])
scale = min(width / 1280.0, height / 720.0)
canvas_w = 1280.0 * scale
left = (width - canvas_w) / 2.0
print(int(round(left + gx * scale)))
PY
}

map_y() {
  python3 - "$1" "$WIDTH" "$HEIGHT" <<'PY'
import sys
gy, width, height = map(float, sys.argv[1:])
scale = min(width / 1280.0, height / 720.0)
canvas_h = 720.0 * scale
top = (height - canvas_h) / 2.0
print(int(round(top + gy * scale)))
PY
}

NEW_X="$(map_x 640)"
NEW_Y="$(map_y 245)"
JOY_X="$(map_x 128)"
JOY_Y="$(map_y 592)"
DRAG_X="$(map_x 173)"
DRAG_Y="$(map_y 617)"
CANNON_X="$(map_x 1174)"
CANNON_Y="$(map_y 590)"
DASH_X="$(map_x 1062)"
DASH_Y="$(map_y 622)"

adb shell input tap "$NEW_X" "$NEW_Y"
sleep 5

adb exec-out screencap -p > "$OUT_DIR/screen1-android-idle.png"

adb shell screenrecord --time-limit 12 --bit-rate 4000000 /sdcard/screen1-open-sea.mp4 &
RECORD_PID=$!
sleep 1

adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
sleep 0.15
adb shell input motionevent MOVE "$DRAG_X" "$DRAG_Y"
sleep 0.45
adb exec-out screencap -p > "$OUT_DIR/screen1-android-joystick-held.png"
adb shell input motionevent UP "$DRAG_X" "$DRAG_Y"
sleep 0.5
adb exec-out screencap -p > "$OUT_DIR/screen1-android-joystick-released.png"

adb shell input tap "$CANNON_X" "$CANNON_Y"
sleep 0.3
adb shell input tap "$DASH_X" "$DASH_Y"
sleep 1.2

wait "$RECORD_PID" || true
adb pull /sdcard/screen1-open-sea.mp4 "$OUT_DIR/screen1-open-sea.mp4"
adb shell rm -f /sdcard/screen1-open-sea.mp4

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
if held[0] - idle[0] < 8:
    raise SystemExit(f"Android joystick knob did not move right: idle={idle} held={held}")
if ((released[0] - idle[0]) ** 2 + (released[1] - idle[1]) ** 2) ** 0.5 > 12:
    raise SystemExit(f"Android joystick knob did not return to center: idle={idle} released={released}")
PY

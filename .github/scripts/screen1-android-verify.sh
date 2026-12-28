#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-android-ui-artifacts}"
mkdir -p "$OUT_DIR"

adb wait-for-device
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true

# Give the WebView time to boot into the title screen in landscape.
sleep 4

SIZE="$(adb shell wm size | tr -d '\r' | awk -F': ' '{print $2}' | tail -n1)"
WIDTH="${SIZE%x*}"
HEIGHT="${SIZE#*x}"
if [ "$WIDTH" -lt "$HEIGHT" ]; then
  TMP="$WIDTH"
  WIDTH="$HEIGHT"
  HEIGHT="$TMP"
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
sleep 2

adb exec-out screencap -p > "$OUT_DIR/screen1-android-idle.png"

adb shell screenrecord --time-limit 12 --bit-rate 4000000 /sdcard/screen1-open-sea.mp4 >/dev/null 2>&1 &
RECORD_PID=$!
sleep 1

adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
sleep 0.15
adb shell input motionevent MOVE "$DRAG_X" "$DRAG_Y"
sleep 0.35
adb exec-out screencap -p > "$OUT_DIR/screen1-android-joystick-held.png"
adb shell input motionevent UP "$DRAG_X" "$DRAG_Y"
sleep 0.4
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

try:
    from PIL import Image
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "pillow"])
    from PIL import Image

out = Path(sys.argv[1])

def centroid(path: Path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    x0, y0, x1, y1 = int(w * 0.02), int(h * 0.62), int(w * 0.34), int(h * 0.99)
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
if ((released[0] - idle[0]) ** 2 + (released[1] - idle[1]) ** 2) ** 0.5 > 10:
    raise SystemExit(f"Android joystick knob did not return to center: idle={idle} released={released}")
PY

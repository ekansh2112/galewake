#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-android-ui-artifacts}"
mkdir -p "$OUT_DIR"
PKG="tech.projectbase.galewake"
ACTIVITY="${PKG}/.MainActivity"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LOG="$OUT_DIR/speed-check-speeds.txt"
: > "$LOG"

adb wait-for-device
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell settings put system accelerometer_rotation 0
adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
timeout 60 adb shell pm clear "$PKG" || true

save_failure_evidence() {
  adb exec-out screencap -p > "$OUT_DIR/speed-check-failure.png" || true
  adb logcat -d -t 200 > "$OUT_DIR/speed-check-logcat.txt" || true
}

launch_game() {
  echo "Speed check launch requested"
  timeout 25 adb shell am start -n "$ACTIVITY" || echo "Speed check am start did not return"
}

game_frame_ready() {
  local shot="/tmp/galewake-speed-frame.png"
  timeout 20 adb exec-out screencap -p > "$shot" || return 1
  python3 - "$shot" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
if w <= h:
    raise SystemExit(1)
left = im.getpixel((2, h // 2))
right = im.getpixel((w - 3, h // 2))
if sum(left) >= 90 or sum(right) >= 90:
    raise SystemExit(1)

def differs(color, ref):
    return abs(color[0] - ref[0]) + abs(color[1] - ref[1]) + abs(color[2] - ref[2]) > 36

inset = next((x for x in range(40, w - 40) if differs(im.getpixel((x, h // 2)), left)), None)
if inset is None or inset < 40 or inset > w * 0.35:
    raise SystemExit(1)
raise SystemExit(0)
PY
}

wait_for_title_frame() {
  local attempt
  for attempt in $(seq 1 420); do
    if game_frame_ready; then
      echo "Speed check title frame ready on attempt ${attempt}"
      return 0
    fi
    adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
    if [ "$attempt" -eq 360 ] || [ "$attempt" -eq 400 ]; then
      echo "Speed check still blank on attempt ${attempt}; force-stopping and relaunching"
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      sleep 1
      launch_game
    fi
    sleep 2
  done
  return 1
}

cdp_eval() {
  node "$ROOT/.github/scripts/screen3-cdp.mjs" eval "$1"
}

detect_canvas() {
  python3 - "$1" <<'PY'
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
if not is_letterbox(left_ref) or not is_letterbox(right_ref):
    raise SystemExit(f"title screenshot is not letterboxed game content in {w}x{h}")
if left < 40 or right > w - 40 or right - left > w * 0.95 or right - left < w * 0.5:
    raise SystemExit(f"could not find inset game canvas in {w}x{h} title screenshot")
if right - left < w * 0.4 or bottom - top < h * 0.4:
    raise SystemExit(f"could not find game canvas in {w}x{h} title screenshot")
print(left, top, right, bottom)
PY
}

CANVAS_LEFT=""
CANVAS_TOP=""
CANVAS_RIGHT=""
CANVAS_BOTTOM=""
for attempt in $(seq 1 8); do
  launch_game
  if ! wait_for_title_frame; then
    echo "Speed check title frame missing on launch ${attempt}" >&2
    continue
  fi
  # The first painted frame can drop back to a blank window while the WebView
  # finishes the cold start after Screen 3. Recheck the saved title shot.
  sleep 0.8
  adb exec-out screencap -p > "$OUT_DIR/speed-check-title.png"
  if CANVAS_LINE="$(detect_canvas "$OUT_DIR/speed-check-title.png")"; then
    read -r CANVAS_LEFT CANVAS_TOP CANVAS_RIGHT CANVAS_BOTTOM <<<"$CANVAS_LINE"
    break
  fi
  echo "Speed check title shot was not letterboxed on launch ${attempt}; relaunching"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
done
if [ -z "$CANVAS_LEFT" ] || [ -z "$CANVAS_RIGHT" ]; then
  echo "Speed check never showed the letterboxed title screen." >&2
  save_failure_evidence
  exit 1
fi
echo "canvas ${CANVAS_LEFT},${CANVAS_TOP} ${CANVAS_RIGHT},${CANVAS_BOTTOM}"
CANVAS_W=$((CANVAS_RIGHT - CANVAS_LEFT + 1))
DEVICE_SCALE="$(python3 - "$CANVAS_W" <<'PY'
import sys
print(float(sys.argv[1]) / 1280.0)
PY
)"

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
INTERACT_X="$(map_x 1148)"
INTERACT_Y="$(map_y 428)"

scene_kind() {
  python3 - "$1" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()
green = water = navy = redbar = 0
for y in range(int(h * 0.18), int(h * 0.85), 3):
    for x in range(int(w * 0.22), int(w * 0.82), 3):
        r, g, b = px[x, y]
        if g > r + 20 and g > b + 10 and g > 70:
            green += 1
        if b > r + 20 and b > 90 and g > 70:
            water += 1
        if r < 40 and g < 50 and 20 < b < 80:
            navy += 1
        if r > 150 and g < 80 and b < 90:
            redbar += 1
if water >= 12000 and green < 8000:
    print("sea")
elif navy >= 8000:
    print("panel")
elif redbar >= 80 and green < 4000:
    print("boss")
elif green >= 8000:
    print("island")
else:
    print("unknown")
PY
}

dock_button_pixels() {
  python3 - "$1" "$INTERACT_X" "$INTERACT_Y" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
cx, cy = int(sys.argv[2]), int(sys.argv[3])
px = im.load()
w, h = im.size
n = 0
for y in range(max(0, cy - 55), min(h, cy + 55)):
    for x in range(max(0, cx - 55), min(w, cx + 55)):
        r, g, b = px[x, y]
        if r > 170 and g > 110 and b < 160 and r - b > 40:
            n += 1
print(n)
PY
}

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
  echo "NEW VOYAGE attempt ${attempt} at ${NEW_X},${NEW_Y}"
  adb shell input tap "$NEW_X" "$NEW_Y"
  sleep 4
  adb exec-out screencap -p > "$OUT_DIR/speed-check-sea.png"
  KNOBS="$(knob_pixels "$OUT_DIR/speed-check-sea.png")"
  echo "sea knob pixels: ${KNOBS}"
  if [ "$KNOBS" -ge 30 ]; then
    reached_sea=1
    break
  fi
done
if [ "$reached_sea" -ne 1 ]; then
  echo "Speed check did not reach Open Sea." >&2
  save_failure_evidence
  exit 1
fi

read -r JOY_X JOY_Y <<<"$(python3 - "$OUT_DIR/speed-check-sea.png" <<'PY'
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
    raise SystemExit("joystick knob not found")
print(int(round(sx / n)), int(round(sy / n)))
PY
)"
echo "joystick ${JOY_X},${JOY_Y}"

cdp_ready=0
for _ in 1 2 3 4 5; do
  if SCENE="$(cdp_eval 'window.__galewake?.scene ?? ""' 2>/tmp/speed-cdp.err)"; then
    echo "cdp scene ${SCENE}"
    if [ "$SCENE" = "sea" ]; then
      cdp_ready=1
      break
    fi
  fi
  sleep 0.6
done
if [ "$cdp_ready" -ne 1 ]; then
  echo "Speed check could not read the WebView debug bridge." >&2
  save_failure_evidence
  exit 1
fi

adb shell screenrecord --time-limit 180 --bit-rate 4000000 /sdcard/speed-check.mp4 &
RECORD_PID=$!
sleep 1

read_pose() {
  cdp_eval 'JSON.stringify({t: performance.now(), fps: window.__galewakeGame?.loop?.actualFps ?? null, scene: window.__galewake?.scene ?? "", ship: window.__GALEWAKE_DEBUG__?.ship ?? null, player: window.__GALEWAKE_DEBUG__?.player ?? null, echo: window.__GALEWAKE_DEBUG__?.echoSockets ?? null, texts: window.__GALEWAKE_DEBUG__?.texts ?? [], scrollX: window.__galewakeGame?.scene?.getScene?.("sea")?.cameras?.main?.scrollX ?? window.__galewakeGame?.scene?.getScene?.("island")?.cameras?.main?.scrollX ?? null, scrollY: window.__galewakeGame?.scene?.getScene?.("sea")?.cameras?.main?.scrollY ?? window.__galewakeGame?.scene?.getScene?.("island")?.cameras?.main?.scrollY ?? null})'
}

# Hold the stick, let the ship reach speed, then time both poses with the WebView's own
# clock. Host-side timers also counted adb latency, which is not the player's experience.
adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
adb shell input motionevent MOVE "$((JOY_X + 56))" "$JOY_Y"
sleep 0.6
SAIL_BEFORE="$(read_pose)"
echo "sail before ${SAIL_BEFORE}"
sleep 3.0
SAIL_AFTER="$(read_pose)"
echo "sail after ${SAIL_AFTER}"
adb shell input motionevent UP "$((JOY_X + 56))" "$JOY_Y"
adb exec-out screencap -p > "$OUT_DIR/speed-check-sea-sail.png"

python3 - "$SAIL_BEFORE" "$SAIL_AFTER" "$DEVICE_SCALE" "$LOG" <<'PY'
import json, sys
before = json.loads(sys.argv[1])
after = json.loads(sys.argv[2])
dt = max(0.001, (after["t"] - before["t"]) / 1000.0)
scale = float(sys.argv[3])
log_path = sys.argv[4]
dx = after["ship"]["x"] - before["ship"]["x"]
dy = after["ship"]["y"] - before["ship"]["y"]
dist = (dx * dx + dy * dy) ** 0.5
game_speed = dist / dt
device_speed = game_speed * scale
scroll = 0.0
if before.get("scrollX") is not None and after.get("scrollX") is not None:
    sdx = after["scrollX"] - before["scrollX"]
    sdy = (after.get("scrollY") or 0) - (before.get("scrollY") or 0)
    scroll = ((sdx * sdx + sdy * sdy) ** 0.5) / dt
line = (
    f"ship full-stick: {dist:.1f} game px in {dt:.2f}s = {game_speed:.1f} game px/s, "
    f"{device_speed:.1f} on-screen px/s, camera scroll {scroll:.1f} game px/s, "
    f"{after.get('fps') or 0:.1f} fps"
)
print(line)
with open(log_path, "a", encoding="utf8") as fh:
    fh.write(line + "\n")
# SEA_MAX_SPEED is 360; three quarters of it in real time means no slow motion.
if game_speed < 270:
    raise SystemExit("ship speed is still too slow")
PY

docked=0
for attempt in $(seq 1 20); do
  adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
  adb shell input motionevent MOVE "$((JOY_X - 8))" "$((JOY_Y - 46))"
  sleep 0.30
  adb shell input motionevent UP "$((JOY_X - 8))" "$((JOY_Y - 46))"
  sleep 0.30
  adb exec-out screencap -p > /tmp/speed-seek-dock.png
  GOLD="$(dock_button_pixels /tmp/speed-seek-dock.png)"
  echo "dock seek ${attempt}: dock button pixels ${GOLD}"
  if [ "$GOLD" -ge 80 ]; then
    adb shell input tap "$INTERACT_X" "$INTERACT_Y"
    for _ in $(seq 1 8); do
      sleep 0.4
      adb exec-out screencap -p > "$OUT_DIR/speed-check-island.png"
      KIND="$(scene_kind "$OUT_DIR/speed-check-island.png")"
      echo "dock result kind=${KIND}"
      if [ "$KIND" = "island" ]; then
        docked=1
        break
      fi
    done
    if [ "$docked" -eq 1 ]; then
      break
    fi
  fi
done
if [ "$docked" -ne 1 ]; then
  echo "Speed check failed to dock onto Lantern Quay." >&2
  save_failure_evidence
  exit 1
fi

sleep 0.4
ISLAND_POSE="$(read_pose)"
echo "island pose ${ISLAND_POSE}"
python3 - "$ISLAND_POSE" "$LOG" <<'PY'
import json, sys
pose = json.loads(sys.argv[1])
texts = "\n".join(pose.get("texts") or [])
echo = pose.get("echo")
line = f"locked echo before boss: sockets={echo} hud_locked={'ECHO: LOCKED' in texts} tempest_visible={'TEMPEST BLADE' in texts}"
print(line)
with open(sys.argv[2], "a", encoding="utf8") as fh:
    fh.write(line + "\n")
if echo != [None, None] or "ECHO: LOCKED" not in texts or "TEMPEST BLADE" in texts:
    raise SystemExit("Tempest Blade was visible before Harbor Reeve fell")
PY
adb exec-out screencap -p > "$OUT_DIR/speed-check-locked-echo.png"

cdp_eval 'window.__galewake?.placeAt(260, 468)' >/dev/null
sleep 0.25
adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
adb shell input motionevent MOVE "$((JOY_X + 56))" "$JOY_Y"
sleep 0.3
WALK_BEFORE="$(read_pose)"
echo "walk before ${WALK_BEFORE}"
sleep 1.6
WALK_AFTER="$(read_pose)"
echo "walk after ${WALK_AFTER}"
adb shell input motionevent UP "$((JOY_X + 56))" "$JOY_Y"
adb exec-out screencap -p > "$OUT_DIR/speed-check-quay-walk.png"

python3 - "$WALK_BEFORE" "$WALK_AFTER" "$DEVICE_SCALE" "$LOG" <<'PY'
import json, sys
before = json.loads(sys.argv[1])
after = json.loads(sys.argv[2])
dt = max(0.001, (after["t"] - before["t"]) / 1000.0)
scale = float(sys.argv[3])
dx = after["player"]["x"] - before["player"]["x"]
dy = after["player"]["y"] - before["player"]["y"]
dist = (dx * dx + dy * dy) ** 0.5
game_speed = dist / dt
device_speed = game_speed * scale
line = (
    f"captain full-stick: {dist:.1f} game px in {dt:.2f}s = {game_speed:.1f} game px/s, "
    f"{device_speed:.1f} on-screen px/s, {after.get('fps') or 0:.1f} fps"
)
print(line)
with open(sys.argv[4], "a", encoding="utf8") as fh:
    fh.write(line + "\n")
# FOOT_WALK_SPEED is 470; three quarters of it in real time means no slow motion.
if game_speed < 352:
    raise SystemExit("captain walk speed is still too slow")
PY

cdp_eval 'window.__galewake?.placeAt(1184, 200)' >/dev/null
sleep 0.3
adb shell input tap "$INTERACT_X" "$INTERACT_Y"
sleep 1.0
BOSS_SCENE="$(cdp_eval 'String(window.__galewake?.scene ?? "")')"
echo "boss scene ${BOSS_SCENE}"
if [ "$BOSS_SCENE" != "boss" ]; then
  cdp_eval 'window.__galewake?.enterBoss()' >/dev/null || true
  sleep 1.0
  BOSS_SCENE="$(cdp_eval 'String(window.__galewake?.scene ?? "")')"
fi
if [ "$BOSS_SCENE" != "boss" ]; then
  echo "Speed check did not enter the boss arena." >&2
  save_failure_evidence
  exit 1
fi
adb exec-out screencap -p > "$OUT_DIR/speed-check-boss-locked-echo.png"
BOSS_POSE="$(read_pose)"
python3 - "$BOSS_POSE" "$LOG" <<'PY'
import json, sys
pose = json.loads(sys.argv[1])
texts = "\n".join(pose.get("texts") or [])
echo = pose.get("echo")
line = f"locked echo in boss arena: sockets={echo} hud_locked={'ECHO: LOCKED' in texts}"
print(line)
with open(sys.argv[2], "a", encoding="utf8") as fh:
    fh.write(line + "\n")
if echo != [None, None] or "ECHO: LOCKED" not in texts:
    raise SystemExit("Boss arena showed an unlocked echo slot")
PY

wait "$RECORD_PID" || true
adb pull /sdcard/speed-check.mp4 "$OUT_DIR/speed-check.mp4"
adb shell rm -f /sdcard/speed-check.mp4
adb logcat -d -t 80 > "$OUT_DIR/speed-check-logcat.txt" || true

for required in \
  speed-check.mp4 \
  speed-check-speeds.txt \
  speed-check-sea-sail.png \
  speed-check-island.png \
  speed-check-locked-echo.png \
  speed-check-quay-walk.png \
  speed-check-boss-locked-echo.png
do
  if [ ! -s "$OUT_DIR/$required" ]; then
    echo "Missing speed-check artifact ${required}" >&2
    exit 1
  fi
done
echo "Speed check Android verification passed."
cat "$LOG"

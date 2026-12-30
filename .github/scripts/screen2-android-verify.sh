#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-android-ui-artifacts}"
mkdir -p "$OUT_DIR"
PKG="tech.projectbase.galewake"
ACTIVITY="${PKG}/.MainActivity"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

cdp_eval() {
  node "$ROOT/.github/scripts/screen3-cdp.mjs" eval "$1"
}

adb wait-for-device
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell settings put system accelerometer_rotation 0
adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
timeout 60 adb shell pm clear "$PKG" || true

current_focus() {
  adb shell dumpsys window | tr -d '\r' | grep 'mCurrentFocus=' | head -n 1 || true
}

launch_game() {
  echo "Screen 2 launch requested"
  timeout 25 adb shell am start -n "$ACTIVITY" || echo "Screen 2 am start did not return"
}

game_frame_ready() {
  local shot="/tmp/galewake-screen2-frame.png"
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

# A blank launch window is uniform letterbox navy. The title paints a canvas
# inset from both edges.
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
      echo "Screen 2 title frame ready on attempt ${attempt}"
      return 0
    fi
    adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
    if [ "$attempt" -eq 360 ] || [ "$attempt" -eq 400 ]; then
      echo "Screen 2 still blank on attempt ${attempt}; force-stopping and relaunching"
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      sleep 1
      launch_game
    fi
    sleep 2
  done
  return 1
}

save_failure_evidence() {
  adb exec-out screencap -p > "$OUT_DIR/screen2-android-failure.png" || true
  adb logcat -d -t 200 > "$OUT_DIR/screen2-logcat.txt" || true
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
    echo "Screen 2 title frame missing on launch ${attempt}" >&2
    continue
  fi
  # A cold start after the previous screen can flash a painted frame, then drop
  # back to a blank window. Recheck the saved title shot before measuring.
  sleep 0.8
  adb exec-out screencap -p > "$OUT_DIR/screen2-android-title.png"
  if CANVAS_LINE="$(detect_canvas "$OUT_DIR/screen2-android-title.png")"; then
    read -r CANVAS_LEFT CANVAS_TOP CANVAS_RIGHT CANVAS_BOTTOM <<<"$CANVAS_LINE"
    break
  fi
  echo "Screen 2 title shot was not letterboxed on launch ${attempt}; relaunching"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
done
if [ -z "$CANVAS_LEFT" ] || [ -z "$CANVAS_RIGHT" ]; then
  echo "Screen 2 never showed the letterboxed title screen." >&2
  save_failure_evidence
  exit 1
fi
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
INTERACT_X="$(map_x 1148)"
INTERACT_Y="$(map_y 428)"
CLOSE_X="$(map_x 1056)"
CLOSE_Y="$(map_y 434)"
RETRY_X="$(map_x 640)"
RETRY_Y="$(map_y 436)"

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

harbor_water_pixels() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()
water = 0
fog = 0
x0 = left + 6
x1 = left + int((right - left) * 0.05)
y0 = top + int((bottom - top) * 0.32)
y1 = top + int((bottom - top) * 0.72)
for y in range(y0, y1, 2):
    for x in range(x0, x1, 2):
        r, g, b = px[x, y]
        if r + g + b < 100:
            fog += 1
        if b > r + 20 and b > 100 and g > 70:
            water += 1
print(water if water > fog else 0)
PY
}

scene_kind() {
  python3 - "$1" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()
green = water = navy = 0
for y in range(int(h * 0.25), int(h * 0.85), 3):
    for x in range(int(w * 0.25), int(w * 0.80), 3):
        r, g, b = px[x, y]
        if g > r + 20 and g > b + 10 and g > 70:
            green += 1
        if b > r + 20 and b > 90 and g > 70:
            water += 1
        if r < 40 and g < 50 and 20 < b < 80:
            navy += 1
if water >= 12000 and green < 8000:
    print("sea")
elif navy >= 8000:
    print("dialogue")
elif green >= 8000:
    print("island")
else:
    print("unknown")
PY
}

on_island() {
  local shot="$1"
  local kind water
  kind="$(scene_kind "$shot")"
  water="$(harbor_water_pixels "$shot")"
  echo "island detect kind=${kind} edge water=${water}"
  [ "$kind" = "island" ] || [ "$kind" = "dialogue" ] || [ "$water" -ge 80 ]
}

on_sea() {
  local shot="$1"
  local kind
  kind="$(scene_kind "$shot")"
  echo "sea detect kind=${kind}"
  [ "$kind" = "sea" ]
}

dialogue_navy_pixels() {
  python3 - "$1" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()
n = 0
for y in range(int(h * 0.52), int(h * 0.92)):
    for x in range(int(w * 0.22), int(w * 0.78)):
        r, g, b = px[x, y]
        if r < 40 and g < 50 and 20 < b < 80:
            n += 1
print(n)
PY
}

captain_centroid() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_RIGHT" <<'PY'
import sys
from PIL import Image

path, left, right = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
im = Image.open(path).convert("RGB")
w, h = im.size
px = im.load()
sx = sy = n = 0
# Skip the harbor water strip. Teal wave pixels there swamp the captain coat.
# Search the rest of the canvas so a camera-follow walk can still find the
# captain at the right or bottom edge.
x0 = left + int((right - left) * 0.18)
x1 = min(w - 1, right)
for y in range(int(h * 0.22), h - 1):
    for x in range(max(0, x0), min(w, x1 + 1)):
        r, g, b = px[x, y]
        if 10 < r < 70 and 150 < g < 220 and 170 < b < 240 and b > r + 80:
            sx += x
            sy += y
            n += 1
if n < 12:
    raise SystemExit(f"captain teal pixels missing ({n})")
print(f"{sx / n:.2f} {sy / n:.2f} {n}")
PY
}

reached_sea=0
for attempt in 1 2 3 4; do
  echo "NEW VOYAGE attempt ${attempt} at ${NEW_X},${NEW_Y}"
  adb shell input tap "$NEW_X" "$NEW_Y"
  sleep 4
  adb exec-out screencap -p > "$OUT_DIR/screen2-android-sea.png"
  KNOBS="$(knob_pixels "$OUT_DIR/screen2-android-sea.png")"
  echo "sea knob pixels: ${KNOBS}"
  if [ "$KNOBS" -ge 30 ]; then
    reached_sea=1
    break
  fi
done
if [ "$reached_sea" -ne 1 ]; then
  echo "Screen 2 did not reach Open Sea." >&2
  save_failure_evidence
  exit 1
fi

read -r JOY_X JOY_Y <<<"$(python3 - "$OUT_DIR/screen2-android-sea.png" <<'PY'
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

adb shell screenrecord --time-limit 90 --bit-rate 4000000 /sdcard/screen2-island-walking.mp4 &
RECORD_PID=$!
sleep 1

docked=0
for attempt in $(seq 1 16); do
  adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
  adb shell input motionevent MOVE "$((JOY_X - 8))" "$((JOY_Y - 46))"
  sleep 0.30
  adb shell input motionevent UP "$((JOY_X - 8))" "$((JOY_Y - 46))"
  sleep 0.35
  adb exec-out screencap -p > /tmp/screen2-seek-dock.png
  GOLD="$(dock_button_pixels /tmp/screen2-seek-dock.png)"
  echo "dock seek ${attempt}: dock button pixels ${GOLD}"
  if [ "$GOLD" -ge 80 ]; then
    adb shell input tap "$INTERACT_X" "$INTERACT_Y"
    for _ in $(seq 1 8); do
      sleep 0.4
      adb exec-out screencap -p > "$OUT_DIR/screen2-android-island-idle.png"
      if on_island "$OUT_DIR/screen2-android-island-idle.png"; then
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
  echo "Failed to dock onto Lantern Quay." >&2
  save_failure_evidence
  exit 1
fi

python3 - "$OUT_DIR/screen2-android-island-idle.png" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()

def game_pixel(gx, gy):
    x = int(round(left + gx * ((right - left + 1) / 1280.0)))
    y = int(round(top + gy * ((bottom - top + 1) / 720.0)))
    return px[x, y]

water_samples = [game_pixel(36, 250), game_pixel(42, 540), game_pixel(70, 250)]
land = game_pixel(420, 520)
print({"ship_water": water_samples, "land": land})
if not all(sample[2] > sample[0] + 20 and sample[2] > 90 and sample[1] > 70 for sample in water_samples):
    raise SystemExit(f"ship is not sitting in water: {water_samples}")
if not (land[1] > land[0] + 15 and land[1] > land[2] + 10):
    raise SystemExit(f"captain spawn area is not land: {land}")
PY

read -r IDLE_CX IDLE_CY IDLE_CN <<<"$(captain_centroid "$OUT_DIR/screen2-android-island-idle.png")"
echo "idle captain ${IDLE_CX},${IDLE_CY} n=${IDLE_CN}"
IDLE_WATER="$(harbor_water_pixels "$OUT_DIR/screen2-android-island-idle.png")"
echo "idle harbor water ${IDLE_WATER}"

adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
sleep 0.15
held_moved=0
WALK_X=$((JOY_X + 48))
WALK_Y="$JOY_Y"
for attempt in 1 2 3; do
  adb shell input motionevent MOVE "$WALK_X" "$WALK_Y"
  for _ in $(seq 1 10); do
    sleep 0.2
    adb exec-out screencap -p > "$OUT_DIR/screen2-android-joystick-walk.png"
    if python3 - "$OUT_DIR/screen2-android-island-idle.png" "$OUT_DIR/screen2-android-joystick-walk.png" "$IDLE_CX" "$JOY_X" "$JOY_Y" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" "$IDLE_WATER" <<'PY'
import sys
from PIL import Image

idle_path, walk_path = sys.argv[1], sys.argv[2]
idle_cap = float(sys.argv[3])
joy_x, joy_y = int(sys.argv[4]), int(sys.argv[5])
left, top, right, bottom = map(int, sys.argv[6:10])
idle_water = int(sys.argv[10])

def knob(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    sx = sy = n = 0
    # Sample only around the stick. After a camera-follow walk, sand and path
    # pixels enter the lower-left and pull a full-region cream centroid left.
    rad = 90
    for y in range(max(0, joy_y - rad), min(h, joy_y + rad)):
        for x in range(max(0, joy_x - rad), min(w, joy_x + rad)):
            r, g, b = px[x, y]
            if r > 220 and g > 200 and 140 < b < 220 and r - b > 15:
                sx += x
                sy += y
                n += 1
    if n < 30:
        raise SystemExit(1)
    return sx / n, sy / n

def captain(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    sx = n = 0
    x0 = left + int((right - left) * 0.18)
    x1 = min(w - 1, right)
    for y in range(int(h * 0.22), h - 1):
        for x in range(max(0, x0), min(w, x1 + 1)):
            r, g, b = px[x, y]
            if 10 < r < 70 and 150 < g < 220 and 170 < b < 240 and b > r + 80:
                sx += x
                n += 1
    if n < 12:
        return None
    return sx / n

def harbor_water(path):
    im = Image.open(path).convert("RGB")
    px = im.load()
    water = fog = 0
    x0 = left + 6
    x1 = left + int((right - left) * 0.05)
    y0 = top + int((bottom - top) * 0.32)
    y1 = top + int((bottom - top) * 0.72)
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            r, g, b = px[x, y]
            if r + g + b < 100:
                fog += 1
            if b > r + 20 and b > 100 and g > 70:
                water += 1
    return water if water > fog else 0

idle_knob = knob(idle_path)
held_knob = knob(walk_path)
held_cap = captain(walk_path)
walk_water = harbor_water(walk_path)
knob_ok = held_knob[0] - idle_knob[0] >= 12
captain_ok = held_cap is not None and held_cap - idle_cap >= 10
# Camera follow can keep the captain near the same screen x while the harbor
# water scrolls off the left edge.
camera_ok = idle_water >= 80 and walk_water <= idle_water * 0.45
print(
    f"walk check knob {idle_knob[0]:.1f}->{held_knob[0]:.1f} "
    f"captain {idle_cap:.1f}->{held_cap} water {idle_water}->{walk_water}"
)
raise SystemExit(0 if knob_ok and (captain_ok or camera_ok) else 1)
PY
    then
      held_moved=1
      break
    fi
  done
  if [ "$held_moved" -eq 1 ]; then
    break
  fi
  echo "joystick walk had not moved yet; sending the drag again"
done
adb shell input motionevent UP "$WALK_X" "$WALK_Y"
sleep 0.4
if [ "$held_moved" -ne 1 ]; then
  echo "Island joystick did not displace the knob and walk the captain." >&2
  save_failure_evidence
  exit 1
fi

talked=0
# Steer by the captain's world position (read from the game), not by screen pixels:
# the camera follows the captain, so screen x says nothing about where the NPC is.
for attempt in $(seq 1 30); do
  POSE="$(cdp_eval 'JSON.stringify({x: window.__GALEWAKE_DEBUG__?.player?.x ?? null, y: window.__GALEWAKE_DEBUG__?.player?.y ?? null, target: window.__GALEWAKE_DEBUG__?.interactTarget ?? "", overlay: window.__galewake?.overlay ?? ""})' 2>/dev/null || echo '{}')"
  echo "npc seek ${attempt}: pose=${POSE}"
  read -r TARGET DX DY <<<"$(python3 - "$POSE" <<'PY'
import json, math, sys
pose = json.loads(sys.argv[1] or "{}")
target = (pose.get("target") or "").replace(" ", "_") or "-"
# Lantern Quay's Dockmother Sera stands at (560, 404); talk range is 70.
x, y = pose.get("x"), pose.get("y")
if x is None or y is None:
    print(target, 0, 0)
    raise SystemExit(0)
dx, dy = 560 - x, 404 - y
dist = math.hypot(dx, dy) or 1.0
reach = 36 if dist > 200 else 20
print(target, int(round(dx / dist * reach)), int(round(dy / dist * reach)))
PY
)"
  if [[ "$TARGET" == TALK:* ]]; then
    adb shell input tap "$INTERACT_X" "$INTERACT_Y"
    sleep 0.8
    adb exec-out screencap -p > "$OUT_DIR/screen2-android-npc-dialogue.png"
    NAVY="$(dialogue_navy_pixels "$OUT_DIR/screen2-android-npc-dialogue.png")"
    OVERLAY="$(cdp_eval 'String(window.__galewake?.overlay ?? "")' 2>/dev/null || echo "")"
    echo "dialogue overlay=${OVERLAY} navy pixels: ${NAVY}"
    if [ "$OVERLAY" = "dialogue" ]; then
      talked=1
      break
    fi
    continue
  fi
  adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
  adb shell input motionevent MOVE "$((JOY_X + DX))" "$((JOY_Y + DY))"
  sleep 0.2
  adb shell input motionevent UP "$((JOY_X + DX))" "$((JOY_Y + DY))"
  sleep 0.25
done
if [ "$talked" -ne 1 ]; then
  echo "NPC dialogue did not open." >&2
  save_failure_evidence
  exit 1
fi

adb shell input tap "$CLOSE_X" "$CLOSE_Y"
sleep 0.7
adb exec-out screencap -p > "$OUT_DIR/screen2-android-dialogue-closed.png"
NAVY_AFTER="$(dialogue_navy_pixels "$OUT_DIR/screen2-android-dialogue-closed.png")"
echo "navy after close: ${NAVY_AFTER} (open was ${NAVY})"
# Open dialogue fills this region with dark navy. Closed quay still has a few
# thousand dark pixels from water shadows and HUD, so require a large drop.
if [ "$NAVY_AFTER" -ge 20000 ] || [ "$NAVY_AFTER" -ge $((NAVY / 8)) ]; then
  echo "Dialogue panel stayed open after CLOSE." >&2
  save_failure_evidence
  exit 1
fi

sailed=0
for attempt in $(seq 1 48); do
  adb exec-out screencap -p > /tmp/screen2-seek-sail.png
  KIND="$(scene_kind /tmp/screen2-seek-sail.png)"
  POSE="$(cdp_eval 'JSON.stringify({scene: window.__galewake?.scene ?? "", overlay: window.__GALEWAKE_DEBUG__?.overlay ?? "", x: window.__GALEWAKE_DEBUG__?.player?.x ?? null, y: window.__GALEWAKE_DEBUG__?.player?.y ?? null, target: window.__GALEWAKE_DEBUG__?.interactTarget ?? ""})' 2>/dev/null || echo '{}')"
  echo "sail seek ${attempt}: kind=${KIND} pose=${POSE}"
  if [ "$KIND" = "sea" ] || python3 - "$POSE" <<'PY'
import json, sys
pose = json.loads(sys.argv[1] or "{}")
raise SystemExit(0 if pose.get("scene") == "sea" else 1)
PY
  then
    cp /tmp/screen2-seek-sail.png "$OUT_DIR/screen2-android-undocked.png"
    sailed=1
    break
  fi
  OVERLAY="$(python3 - "$POSE" <<'PY'
import json, sys
print(json.loads(sys.argv[1] or "{}").get("overlay") or "")
PY
)"
  if [ "$OVERLAY" = "defeat" ]; then
    echo "sail seek captain downed; retrying"
    cdp_eval 'window.__galewake?.retryDefeat()' >/dev/null || true
    adb shell input tap "$RETRY_X" "$RETRY_Y"
    sleep 1.0
    continue
  fi
  if [ "$OVERLAY" = "dialogue" ] || [ "$KIND" = "dialogue" ]; then
    adb shell input tap "$CLOSE_X" "$CLOSE_Y"
    sleep 0.6
    continue
  fi
  TARGET="$(python3 - "$POSE" <<'PY'
import json, sys
print(json.loads(sys.argv[1] or "{}").get("target") or "")
PY
)"
  if [[ "$TARGET" == *"SET SAIL"* ]]; then
    adb shell input tap "$INTERACT_X" "$INTERACT_Y"
    sleep 1.2
    adb exec-out screencap -p > "$OUT_DIR/screen2-android-undocked.png"
    if on_sea "$OUT_DIR/screen2-android-undocked.png"; then
      sailed=1
      break
    fi
    continue
  fi
  read -r STEP_X STEP_Y <<<"$(python3 - "$POSE" <<'PY'
import json, sys
pose = json.loads(sys.argv[1] or "{}")
x = pose.get("x")
y = pose.get("y")
if not isinstance(x, (int, float)) or not isinstance(y, (int, float)):
    print("-46 -18")
    raise SystemExit(0)
# Walk to the pier mouth. Short pulses keep the faster captain from overshooting.
dx = 250 - float(x)
dy = 367 - float(y)
mag = max(1.0, (dx * dx + dy * dy) ** 0.5)
scale = 52.0 / mag if mag > 52 else 1.0
print(int(round(dx * scale)), int(round(dy * scale)))
PY
)"
  adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
  adb shell input motionevent MOVE "$((JOY_X + STEP_X))" "$((JOY_Y + STEP_Y))"
  sleep 0.08
  adb shell input motionevent UP "$((JOY_X + STEP_X))" "$((JOY_Y + STEP_Y))"
  sleep 0.2
done
if [ "$sailed" -ne 1 ]; then
  echo "Failed to set sail back to Open Sea." >&2
  save_failure_evidence
  exit 1
fi

wait "$RECORD_PID" || true
adb pull /sdcard/screen2-island-walking.mp4 "$OUT_DIR/screen2-island-walking.mp4"
adb shell rm -f /sdcard/screen2-island-walking.mp4
adb logcat -d -t 80 > "$OUT_DIR/screen2-logcat.txt" || true

for required in \
  screen2-android-island-idle.png \
  screen2-android-joystick-walk.png \
  screen2-android-npc-dialogue.png \
  screen2-android-undocked.png \
  screen2-island-walking.mp4
do
  if [ ! -s "$OUT_DIR/$required" ]; then
    echo "Missing Screen 2 artifact ${required}" >&2
    exit 1
  fi
done
echo "Screen 2 Android verification passed."

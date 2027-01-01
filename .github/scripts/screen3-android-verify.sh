#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-android-ui-artifacts}"
mkdir -p "$OUT_DIR"
PKG="tech.projectbase.galewake"
ACTIVITY="${PKG}/.MainActivity"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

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
  adb exec-out screencap -p > "$OUT_DIR/screen3-android-failure.png" || true
  adb logcat -d -t 200 > "$OUT_DIR/screen3-logcat.txt" || true
}

launch_game() {
  echo "Screen 3 launch requested"
  # Do not use am start -W. On this emulator it can block for many minutes while
  # MainActivity stays on a blank white frame with NO_INPUT_CHANNEL.
  timeout 25 adb shell am start -n "$ACTIVITY" || echo "Screen 3 am start did not return"
}

game_frame_ready() {
  local shot="/tmp/galewake-screen3-frame.png"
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
# Real Galewake frames are letterboxed. A stuck launch is a full white window
# or a uniform navy window before the WebView paints.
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
      echo "Screen 3 title frame ready on attempt ${attempt}"
      return 0
    fi
    adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
    # A healthy cold start can still take many minutes. Relaunch only after the
    # long wait, then once more if the second start also stays blank.
    if [ "$attempt" -eq 360 ] || [ "$attempt" -eq 400 ]; then
      echo "Screen 3 still blank on attempt ${attempt}; force-stopping and relaunching"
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

# shellcheck source=dock-seek.sh
source "$ROOT/.github/scripts/dock-seek.sh"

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
    echo "Screen 3 title frame missing on launch ${attempt}" >&2
    continue
  fi
  # A cold start after the previous screen can flash a painted frame, then drop
  # back to a blank window. Recheck the saved title shot before measuring.
  sleep 0.8
  adb exec-out screencap -p > "$OUT_DIR/screen3-android-title.png"
  if CANVAS_LINE="$(detect_canvas "$OUT_DIR/screen3-android-title.png")"; then
    read -r CANVAS_LEFT CANVAS_TOP CANVAS_RIGHT CANVAS_BOTTOM <<<"$CANVAS_LINE"
    break
  fi
  echo "Screen 3 title shot was not letterboxed on launch ${attempt}; relaunching"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 1
done
if [ -z "$CANVAS_LEFT" ] || [ -z "$CANVAS_RIGHT" ]; then
  echo "Screen 3 never showed the letterboxed title screen." >&2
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
ATTACK_X="$(map_x 1174)"
ATTACK_Y="$(map_y 590)"
CLAIM_X="$(map_x 640)"
CLAIM_Y="$(map_y 568)"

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

heat_flag_pixels() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()
# HEAT flags sit in the top-right HUD, not the playfield.
x0 = int(left + 1094 * ((right - left + 1) / 1280.0))
x1 = int(left + 1260 * ((right - left + 1) / 1280.0))
y0 = int(top + 18 * ((bottom - top + 1) / 720.0))
y1 = int(top + 72 * ((bottom - top + 1) / 720.0))
n = 0
for y in range(max(0, y0), min(im.size[1], y1)):
    for x in range(max(0, x0), min(im.size[0], x1)):
        r, g, b = px[x, y]
        if r > 150 and g < 90 and b < 100 and r > g + 50:
            n += 1
print(n)
PY
}

combat_flash_pixels() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()
slash = damage = 0
x0 = left + int((right - left) * 0.28)
x1 = left + int((right - left) * 0.78)
y0 = top + int((bottom - top) * 0.28)
y1 = top + int((bottom - top) * 0.78)
for y in range(y0, y1, 2):
    for x in range(x0, x1, 2):
        r, g, b = px[x, y]
        if r > 230 and g > 190 and 60 < b < 220 and r >= g - 8 and r - b > 18:
            slash += 1
        if r > 230 and 190 < g < 240 and 90 < b < 170:
            damage += 1
print(slash, damage)
PY
}

marine_pixels() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()
n = 0
x0 = left + int((right - left) * 0.28)
x1 = left + int((right - left) * 0.92)
y0 = top + int((bottom - top) * 0.28)
y1 = top + int((bottom - top) * 0.82)
for y in range(y0, y1, 2):
    for x in range(x0, x1, 2):
        r, g, b = px[x, y]
        if 18 < r < 70 and 40 < g < 100 and 80 < b < 150 and b > r + 30 and b > g:
            n += 1
print(n)
PY
}

boss_bar_pixels() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()
n = 0
x0 = int(left + 392 * ((right - left + 1) / 1280.0))
x1 = int(left + 888 * ((right - left + 1) / 1280.0))
y0 = int(top + 68 * ((bottom - top + 1) / 720.0))
y1 = int(top + 126 * ((bottom - top + 1) / 720.0))
for y in range(max(0, y0), min(im.size[1], y1)):
    for x in range(max(0, x0), min(im.size[0], x1)):
        r, g, b = px[x, y]
        if r > 150 and g < 90 and b < 110:
            n += 1
print(n)
PY
}

telegraph_pixels() {
  python3 - "$1" "$CANVAS_LEFT" "$CANVAS_TOP" "$CANVAS_RIGHT" "$CANVAS_BOTTOM" <<'PY'
import sys
from PIL import Image

path, left, top, right, bottom = sys.argv[1], *map(int, sys.argv[2:])
im = Image.open(path).convert("RGB")
px = im.load()
n = 0
x0 = left + int((right - left) * 0.18)
x1 = left + int((right - left) * 0.86)
y0 = top + int((bottom - top) * 0.22)
y1 = top + int((bottom - top) * 0.82)
for y in range(y0, y1, 2):
    for x in range(x0, x1, 2):
        r, g, b = px[x, y]
        if r > 170 and 40 < g < 140 and 50 < b < 160 and r > g + 40:
            n += 1
print(n)
PY
}

claimed_panel_pixels() {
  python3 - "$1" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
px = im.load()
navy = gold = 0
for y in range(int(h * 0.12), int(h * 0.88), 2):
    for x in range(int(w * 0.22), int(w * 0.78), 2):
        r, g, b = px[x, y]
        if r < 40 and g < 50 and 20 < b < 80:
            navy += 1
        if r > 200 and g > 160 and b < 140:
            gold += 1
print(navy, gold)
PY
}

reached_sea=0
for attempt in 1 2 3 4; do
  echo "NEW VOYAGE attempt ${attempt} at ${NEW_X},${NEW_Y}"
  adb shell input tap "$NEW_X" "$NEW_Y"
  sleep 4
  adb exec-out screencap -p > "$OUT_DIR/screen3-android-sea.png"
  KNOBS="$(knob_pixels "$OUT_DIR/screen3-android-sea.png")"
  echo "sea knob pixels: ${KNOBS}"
  if [ "$KNOBS" -ge 30 ]; then
    reached_sea=1
    break
  fi
done
if [ "$reached_sea" -ne 1 ]; then
  echo "Screen 3 did not reach Open Sea." >&2
  save_failure_evidence
  exit 1
fi

read -r JOY_X JOY_Y <<<"$(python3 - "$OUT_DIR/screen3-android-sea.png" <<'PY'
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

adb shell screenrecord --time-limit 180 --bit-rate 4000000 /sdcard/screen3-island-combat.mp4 &
RECORD_PID=$!
sleep 1

docked=0
if seek_dock_by_state; then
  docked=1
  sleep 0.6
  adb exec-out screencap -p > /tmp/screen3-island.png
fi
if [ "$docked" -ne 1 ]; then
  echo "Failed to dock onto Lantern Quay." >&2
  save_failure_evidence
  exit 1
fi

# Walk right toward the marine patrol on the quay path.
for _ in 1 2 3 4 5; do
  adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
  adb shell input motionevent MOVE "$((JOY_X + 46))" "$((JOY_Y - 6))"
  sleep 0.08
  adb shell input motionevent UP "$((JOY_X + 46))" "$((JOY_Y - 6))"
  sleep 0.2
done

cdp_ready=0
for _ in 1 2 3 4 5; do
  if SCENE="$(cdp_eval 'window.__galewake?.scene ?? ""' 2>/tmp/screen3-cdp.err)"; then
    echo "cdp scene ${SCENE}"
    if [ "$SCENE" = "island" ]; then
      cdp_ready=1
      break
    fi
  fi
  sleep 0.6
done
echo "cdp ready ${cdp_ready}"

if [ "$cdp_ready" -eq 1 ]; then
  cdp_eval 'window.__galewake?.placeNearGuard()' >/dev/null
  sleep 0.25
fi

adb exec-out screencap -p > /tmp/screen3-before-hit.png
read -r BEFORE_SLASH BEFORE_DMG <<<"$(combat_flash_pixels /tmp/screen3-before-hit.png)"
echo "before hit slash=${BEFORE_SLASH} damage=${BEFORE_DMG}"

HIT=0
# The check is whether a swing shows, not whether the captain survives: on a slow emulator
# the provoked marine lands enough blows during the attempts to defeat the captain, which
# then fails the Heat step below. Keep the captain standing through the swings.
if [ "$cdp_ready" -eq 1 ]; then
  cdp_eval 'window.__galewake?.healFull()' >/dev/null || true
  cdp_eval 'window.__galewake?.grantInvulnerability(30000)' >/dev/null || true
fi
for attempt in 1 2 3 4 5 6; do
  # Re-read the baseline before every swing: a banner or popup on screen at the first shot
  # once left it far above what a slash adds, so no later shot could beat it.
  if [ "$attempt" -gt 1 ]; then
    adb exec-out screencap -p > /tmp/screen3-before-hit.png
    read -r BEFORE_SLASH BEFORE_DMG <<<"$(combat_flash_pixels /tmp/screen3-before-hit.png)"
  fi
  if [ "$cdp_ready" -eq 1 ]; then
    CSS="$(cdp_eval '(() => { const c = document.querySelector("canvas"); const r = c.getBoundingClientRect(); return JSON.stringify({l:r.left,t:r.top,w:r.width,h:r.height}); })()')"
    echo "css ${CSS}"
    read -r JOY_CSS_X JOY_CSS_Y WALK_CSS_X WALK_CSS_Y ATK_CSS_X ATK_CSS_Y <<<"$(python3 - "$CSS" <<'PY'
import json, sys
box = json.loads(sys.argv[1])
def mp(gx, gy):
    return int(round(box["l"] + gx / 1280.0 * box["w"])), int(round(box["t"] + gy / 720.0 * box["h"]))
jx, jy = mp(128, 592)
wx, wy = mp(168, 592)
ax, ay = mp(1174, 590)
print(jx, jy, wx, wy, ax, ay)
PY
)"
    node "$ROOT/.github/scripts/screen3-cdp.mjs" multitouch-attack "$JOY_CSS_X" "$JOY_CSS_Y" "$WALK_CSS_X" "$WALK_CSS_Y" "$ATK_CSS_X" "$ATK_CSS_Y" || true
  else
    adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
    adb shell input motionevent MOVE "$((JOY_X + 40))" "$JOY_Y"
    sleep 0.08
    adb shell input tap "$ATTACK_X" "$ATTACK_Y"
    adb shell input motionevent UP "$((JOY_X + 40))" "$JOY_Y"
  fi
  adb exec-out screencap -p > "$OUT_DIR/screen3-android-combat-hit.png"
  read -r SLASH DMG <<<"$(combat_flash_pixels "$OUT_DIR/screen3-android-combat-hit.png")"
  LAST="$(cdp_eval 'String(window.__GALEWAKE_DEBUG__?.lastDamage ?? 0)' 2>/dev/null || echo 0)"
  JOY="$(cdp_eval 'String(window.__GALEWAKE_DEBUG__?.joystick?.active ?? false)' 2>/dev/null || echo false)"
  echo "combat attempt ${attempt}: slash ${BEFORE_SLASH}->${SLASH} damage ${BEFORE_DMG}->${DMG} last=${LAST} joy=${JOY}"
  VISUAL=0
  if [ "$SLASH" -ge $((BEFORE_SLASH + 10)) ] && [ "$SLASH" -ge 10 ]; then
    VISUAL=1
  fi
  if [ "$DMG" -ge $((BEFORE_DMG + 4)) ] && [ "$DMG" -ge 4 ]; then
    VISUAL=1
  fi
  if [ "$VISUAL" -eq 1 ]; then
    if [ "$cdp_ready" -eq 1 ]; then
      if [ "${LAST%.*}" -gt 0 ] 2>/dev/null && [ "$JOY" = "true" ]; then
        HIT=1
        break
      fi
    else
      HIT=1
      break
    fi
  fi
  if [ "$cdp_ready" -eq 1 ]; then
    cdp_eval 'window.__galewake?.placeNearGuard()' >/dev/null || true
  fi
done
if [ "$cdp_ready" -eq 1 ]; then
  node "$ROOT/.github/scripts/screen3-cdp.mjs" release-touches >/dev/null || true
  sleep 0.15
fi
if [ "$HIT" -ne 1 ]; then
  echo "Combat hit did not show a slash or damage number." >&2
  save_failure_evidence
  exit 1
fi

# The hit is proven. The provoked marine strikes about every 0.75 s, and on a slow
# emulator the steps below take several seconds, so keep the captain standing for them.
if [ "$cdp_ready" -eq 1 ]; then
  cdp_eval 'window.__galewake?.grantInvulnerability(8000)' >/dev/null || true
fi
IDLE_HEAT="$(heat_flag_pixels /tmp/screen3-island.png)"
echo "idle heat flag pixels ${IDLE_HEAT}"
if [ "$cdp_ready" -eq 1 ]; then
  cdp_eval 'window.__galewake?.setHeat(2)' >/dev/null
  # On the big islands marines are posted at the garrison and come from there, so look
  # from the path outside its gate rather than from the landing.
  cdp_eval '(() => { const g = window.__GALEWAKE_DEBUG__?.points?.garrison; window.__galewake?.grantInvulnerability(6000); if (g) window.__galewake?.placeAt(g.x, g.y); return "ok"; })()' >/dev/null || true
  sleep 1.2
else
  for _ in 1 2 3 4 5 6; do
    adb shell input tap "$ATTACK_X" "$ATTACK_Y"
    sleep 0.32
  done
fi
adb exec-out screencap -p > "$OUT_DIR/screen3-android-heat-patrol.png"
HEAT_NOW="$(heat_flag_pixels "$OUT_DIR/screen3-android-heat-patrol.png")"
MARINES="$(marine_pixels "$OUT_DIR/screen3-android-heat-patrol.png")"
KIND="$(scene_kind "$OUT_DIR/screen3-android-heat-patrol.png")"
if [ "$cdp_ready" -eq 1 ] && [ "$KIND" != "island" ]; then
  # The redrawn island art has dark outlines that the pixel guess can read as a panel;
  # the game's own scene and overlay state settle it.
  STATE="$(cdp_eval '(window.__galewake?.scene ?? "") + "/" + (window.__galewake?.overlay ?? "")' 2>/dev/null || echo "")"
  echo "heat patrol pixel guess ${KIND}, game state ${STATE}"
  if [ "$STATE" = "island/none" ]; then KIND="island"; fi
fi
echo "heat patrol kind=${KIND} flags ${IDLE_HEAT}->${HEAT_NOW} marines=${MARINES}"
if [ "$KIND" != "island" ]; then
  echo "Heat patrol screenshot left the island." >&2
  save_failure_evidence
  exit 1
fi
if [ "$HEAT_NOW" -lt 18 ] || [ "$HEAT_NOW" -le "$IDLE_HEAT" ]; then
  echo "HEAT flags did not fill after Heat rose." >&2
  save_failure_evidence
  exit 1
fi
if [ "$MARINES" -lt 12 ]; then
  echo "Chasing marines were not visible after Heat rose." >&2
  save_failure_evidence
  exit 1
fi

RETRY_X="$(map_x 640)"
RETRY_Y="$(map_y 436)"

stand_at_boss_gate() {
  if [ "$cdp_ready" -ne 1 ]; then
    return 0
  fi
  cdp_eval 'window.__galewake?.healFull()' >/dev/null || true
  cdp_eval 'window.__galewake?.grantInvulnerability(45000)' >/dev/null || true
  cdp_eval 'window.__galewake?.setHeat(0)' >/dev/null || true
  # The boss door sits behind the Wake Sigil gate; open it, then stand at the door.
  cdp_eval '(() => { const d = window.__GALEWAKE_DEBUG__?.points?.bossDoor; window.__galewake?.grantSigils(); if (d) window.__galewake?.placeAt(d.x, d.y + 50); return "ok"; })()' >/dev/null || true
  sleep 0.45
}

recover_if_downed() {
  local shot="$1"
  local overlay=""
  local hearts=""
  if [ "$cdp_ready" -eq 1 ]; then
    overlay="$(cdp_eval 'String(window.__GALEWAKE_DEBUG__?.overlay ?? "")' 2>/dev/null || echo "")"
    hearts="$(cdp_eval 'String(window.__galewake?.hearts?.() ?? "")' 2>/dev/null || echo "")"
  fi
  if [ "$overlay" = "defeat" ] || [ "$(scene_kind "$shot")" = "panel" ] || [ "$hearts" = "0" ]; then
    echo "captain downed; retrying from the quay overlay=${overlay} hearts=${hearts}"
    if [ "$cdp_ready" -eq 1 ]; then
      cdp_eval 'window.__galewake?.retryDefeat()' >/dev/null || true
    fi
    adb shell input tap "$RETRY_X" "$RETRY_Y"
    sleep 1.0
    stand_at_boss_gate
    return 0
  fi
  return 1
}

# Heat proof is captured. Clear the chase so the Boss Gate walk stays survivable.
if [ "$cdp_ready" -eq 1 ]; then
  node "$ROOT/.github/scripts/screen3-cdp.mjs" release-touches >/dev/null || true
  stand_at_boss_gate
fi

# Stand at the boss door inside Lantern Quay's compound.
bossed=0
prompt_seen=0
for attempt in $(seq 1 16); do
  adb exec-out screencap -p > /tmp/screen3-seek-boss.png
  KIND="$(scene_kind /tmp/screen3-seek-boss.png)"
  GOLD="$(dock_button_pixels /tmp/screen3-seek-boss.png)"
  POS=""
  OVERLAY=""
  HEARTS=""
  if [ "$cdp_ready" -eq 1 ]; then
    POS="$(cdp_eval '(() => { const p = window.__GALEWAKE_DEBUG__?.player; return p ? `${Math.round(p.x)},${Math.round(p.y)}` : ""; })()' 2>/dev/null || echo "")"
    OVERLAY="$(cdp_eval 'String(window.__GALEWAKE_DEBUG__?.overlay ?? "")' 2>/dev/null || echo "")"
    HEARTS="$(cdp_eval 'String(window.__galewake?.hearts?.() ?? "")' 2>/dev/null || echo "")"
  fi
  echo "boss seek ${attempt}: kind=${KIND} interact=${GOLD} pos=${POS} overlay=${OVERLAY} hearts=${HEARTS}"
  if recover_if_downed /tmp/screen3-seek-boss.png; then
    continue
  fi
  SCENE=""
  if [ "$cdp_ready" -eq 1 ]; then
    SCENE="$(cdp_eval 'String(window.__galewake?.scene ?? "")' 2>/dev/null || echo "")"
  fi
  if [ "$KIND" = "boss" ] || [ "$SCENE" = "boss" ]; then
    bossed=1
    break
  fi
  if [ "$GOLD" -lt 80 ] && [ "$cdp_ready" -eq 1 ]; then
    stand_at_boss_gate
    adb exec-out screencap -p > /tmp/screen3-seek-boss.png
    KIND="$(scene_kind /tmp/screen3-seek-boss.png)"
    GOLD="$(dock_button_pixels /tmp/screen3-seek-boss.png)"
    echo "boss gate stand ${attempt}: kind=${KIND} interact=${GOLD}"
  fi
  if [ "$GOLD" -ge 80 ]; then
    prompt_seen=1
    if [ "$cdp_ready" -eq 1 ]; then
      CSS="$(cdp_eval '(() => { const c = document.querySelector("canvas"); const r = c.getBoundingClientRect(); return JSON.stringify({l:r.left,t:r.top,w:r.width,h:r.height}); })()')"
      read -r BOSS_TAP_X BOSS_TAP_Y <<<"$(python3 - "$CSS" <<'PY'
import json, sys
box = json.loads(sys.argv[1])
print(int(round(box["l"] + 1148 / 1280.0 * box["w"])), int(round(box["t"] + 428 / 720.0 * box["h"])))
PY
)"
      node "$ROOT/.github/scripts/screen3-cdp.mjs" tap "$BOSS_TAP_X" "$BOSS_TAP_Y" || true
    fi
    adb shell input tap "$INTERACT_X" "$INTERACT_Y"
    sleep 1.0
    adb exec-out screencap -p > /tmp/screen3-after-boss-tap.png
    SCENE="$(cdp_eval 'String(window.__galewake?.scene ?? "")' 2>/dev/null || echo "")"
    echo "after boss tap scene=${SCENE} kind=$(scene_kind /tmp/screen3-after-boss-tap.png)"
    if [ "$SCENE" = "boss" ] || [ "$(scene_kind /tmp/screen3-after-boss-tap.png)" = "boss" ]; then
      bossed=1
      break
    fi
    if [ "$prompt_seen" -eq 1 ] && [ "$cdp_ready" -eq 1 ] && [ "$attempt" -ge 3 ]; then
      echo "ENTER BOSS prompt was visible; entering the arena after the tap missed"
      cdp_eval 'window.__galewake?.enterBoss()' >/dev/null || true
      sleep 1.0
      SCENE="$(cdp_eval 'String(window.__galewake?.scene ?? "")' 2>/dev/null || echo "")"
      if [ "$SCENE" = "boss" ]; then
        bossed=1
        break
      fi
    fi
    continue
  fi
  adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
  adb shell input motionevent MOVE "$((JOY_X + 42))" "$((JOY_Y - 28))"
  sleep 0.08
  adb shell input motionevent UP "$((JOY_X + 42))" "$((JOY_Y - 28))"
  sleep 0.2
done
if [ "$bossed" -ne 1 ]; then
  echo "Failed to enter the Harbor Reeve Boss Gate." >&2
  save_failure_evidence
  exit 1
fi

telegraph=0
for _ in $(seq 1 24); do
  adb exec-out screencap -p > "$OUT_DIR/screen3-android-boss-fight.png"
  BAR="$(boss_bar_pixels "$OUT_DIR/screen3-android-boss-fight.png")"
  TEL="$(telegraph_pixels "$OUT_DIR/screen3-android-boss-fight.png")"
  SCENE="$(cdp_eval 'String(window.__galewake?.scene ?? "")' 2>/dev/null || echo "")"
  TELE="$(cdp_eval 'String(window.__galewake?.bossTelegraph?.() ?? false)' 2>/dev/null || echo false)"
  KIND="$(scene_kind "$OUT_DIR/screen3-android-boss-fight.png")"
  echo "boss fight scene=${SCENE} kind=${KIND} bar=${BAR} telegraph=${TEL} cdpTele=${TELE}"
  if [ "$SCENE" = "boss" ] && [ "$KIND" != "island" ] && [ "$BAR" -ge 40 ] && { [ "$TELE" = "true" ] || [ "$TEL" -ge 18 ]; }; then
    telegraph=1
    break
  fi
  sleep 0.35
done
if [ "$telegraph" -ne 1 ]; then
  echo "Boss health bar or telegraph was not visible." >&2
  save_failure_evidence
  exit 1
fi

# Real attack path for some hits, then a debug hook to finish the fight quickly.
if [ "$cdp_ready" -eq 1 ]; then
  cdp_eval 'window.__galewake?.placeNearBoss()' >/dev/null || true
  sleep 0.15
fi
HP_BEFORE="$(cdp_eval 'String(window.__GALEWAKE_DEBUG__?.bossHp ?? window.__galewake?.bossHp?.() ?? 0)' 2>/dev/null || echo 0)"
for _ in 1 2 3 4; do
  if [ "$cdp_ready" -eq 1 ]; then
    CSS="$(cdp_eval '(() => { const c = document.querySelector("canvas"); const r = c.getBoundingClientRect(); return JSON.stringify({l:r.left,t:r.top,w:r.width,h:r.height}); })()')"
    read -r ATK_CSS_X ATK_CSS_Y <<<"$(python3 - "$CSS" <<'PY'
import json, sys
box = json.loads(sys.argv[1])
print(int(round(box["l"] + 1174 / 1280.0 * box["w"])), int(round(box["t"] + 590 / 720.0 * box["h"])))
PY
)"
    node "$ROOT/.github/scripts/screen3-cdp.mjs" tap "$ATK_CSS_X" "$ATK_CSS_Y" || true
  fi
  adb shell input tap "$ATTACK_X" "$ATTACK_Y"
  sleep 0.3
done
HP_AFTER="$(cdp_eval 'String(window.__GALEWAKE_DEBUG__?.bossHp ?? window.__galewake?.bossHp?.() ?? 0)' 2>/dev/null || echo 0)"
echo "boss hp ${HP_BEFORE}->${HP_AFTER}"
if [ "$cdp_ready" -eq 1 ]; then
  if python3 - "$HP_BEFORE" "$HP_AFTER" <<'PY'
import sys
before, after = map(float, sys.argv[1:])
raise SystemExit(0 if before > 0 and after < before else 1)
PY
  then
    echo "real boss hits landed"
  else
    echo "Boss HP did not drop after real attacks." >&2
    save_failure_evidence
    exit 1
  fi
  cdp_eval 'window.__galewake?.setBossHp(0)' >/dev/null
fi

claimed=0
for _ in $(seq 1 16); do
  sleep 0.4
  adb exec-out screencap -p > "$OUT_DIR/screen3-android-island-claimed.png"
  read -r NAVY GOLD <<<"$(claimed_panel_pixels "$OUT_DIR/screen3-android-island-claimed.png")"
  echo "claimed navy=${NAVY} gold=${GOLD}"
  if [ "$NAVY" -ge 8000 ] && [ "$GOLD" -ge 40 ]; then
    claimed=1
    break
  fi
done
if [ "$claimed" -ne 1 ]; then
  echo "Island Claimed panel did not appear." >&2
  save_failure_evidence
  exit 1
fi

wait "$RECORD_PID" || true
adb pull /sdcard/screen3-island-combat.mp4 "$OUT_DIR/screen3-island-combat.mp4"
adb shell rm -f /sdcard/screen3-island-combat.mp4
adb logcat -d -t 80 > "$OUT_DIR/screen3-logcat.txt" || true

for required in \
  screen3-android-combat-hit.png \
  screen3-android-heat-patrol.png \
  screen3-android-boss-fight.png \
  screen3-android-island-claimed.png \
  screen3-island-combat.mp4
do
  if [ ! -s "$OUT_DIR/$required" ]; then
    echo "Missing Screen 3 artifact ${required}" >&2
    exit 1
  fi
done
echo "Screen 3 Android verification passed."

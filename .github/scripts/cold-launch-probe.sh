#!/usr/bin/env bash
# Count cold launches that stay on a blank window. This does not relaunch a
# stuck start: each iteration is one player-visible cold start.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="${1:-android-ui-artifacts}"
LAUNCHES="${COLD_LAUNCHES:-24}"
WAIT_SECONDS="${COLD_LAUNCH_WAIT_SECONDS:-25}"
# After a blank, keep watching this long to tell a slow start from a stuck one.
LATE_SECONDS="${COLD_LAUNCH_LATE_SECONDS:-90}"
LABEL="${COLD_LAUNCH_LABEL:-before-fix}"
PKG="tech.projectbase.galewake"
ACTIVITY="${PKG}/.MainActivity"
PROBE_DIR="$OUT_DIR/cold-launch-${LABEL}"
mkdir -p "$PROBE_DIR"

adb wait-for-device
adb shell settings put system accelerometer_rotation 0
adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1

classify_frame() {
  python3 - "$1" <<'PY'
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
w, h = im.size
if w <= h:
    print("portrait")
    raise SystemExit(0)

left = im.getpixel((2, h // 2))
right = im.getpixel((w - 3, h // 2))
center = im.getpixel((w // 2, h // 2))

def differs(color, ref):
    return abs(color[0] - ref[0]) + abs(color[1] - ref[1]) + abs(color[2] - ref[2]) > 36

def letterboxed():
    if sum(left) >= 90 or sum(right) >= 90:
        return False
    inset = next((x for x in range(40, w - 40) if differs(im.getpixel((x, h // 2)), left)), None)
    return inset is not None and 40 <= inset <= w * 0.35

if letterboxed():
    print("painted")
elif center[0] >= 245 and center[1] >= 245 and center[2] >= 245 and left[0] >= 245:
    print("white")
elif sum(center) < 90 and sum(left) < 90:
    print("navy")
else:
    print("other")
PY
}

# One line per blank launch in the job log, so a run can be judged without the artifact.
explain_blank() {
  local i="$1" start_out="$2"
  local windows pid
  windows="$(adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | grep -E 'Window #[0-9]+ Window\{' | grep -E 'galewake|Splash' | sed -E 's/.*Window\{[0-9a-f]+ u0 //; s/\}.*//' | tr '\n' ';' || true)"
  pid="$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true)"
  # Android kills an app process that does not attach to the system in time and leaves
  # only its splash window. No app code has run by then, so count those separately.
  if adb logcat -d -v brief 2>/dev/null | grep -q "tech.projectbase.galewake/u0a[0-9]*} failed to attach"; then
    attach_failed=$((attach_failed + 1))
    echo "cold launch ${i}: Android gave up starting the app process (failed to attach)" | tee -a "$summary"
  fi
  echo "cold launch ${i} detail: ${clear_note}; pid=${pid:-none} windows=[${windows}] am_start=[$(tr -d '\r' < "$start_out" | grep -E 'LaunchState|TotalTime|WaitTime|Status' | tr '\n' ' ')]" | tee -a "$summary"
  adb logcat -d -v brief 2>/dev/null | tr -d '\r' | grep -E 'chromium|cr_|WebView|Davey|Skipped [0-9]+ frames|RenderProcessGone|FATAL|ANR|Displayed tech.projectbase|Start proc|frozen|Freez|Killing|galewake' | tail -n 16 | sed "s/^/cold launch ${i} log: /" | tee -a "$summary" || true
}

dump_boot_logs() {
  local dest="$1"
  {
    echo "===== filtered boot log ====="
    adb logcat -d -v threadtime | grep -E 'chromium|Capacitor|Console|WebGL|galewake|AndroidRuntime|NO_INPUT|cr_|ActivityTaskManager|ActivityManager: (Start|START|Displayed|Force)' || true
    echo "===== window ====="
    adb shell dumpsys window windows 2>/dev/null | grep -E 'galewake|mCurrentFocus|mFocusedApp|NO_INPUT' || true
  } > "$dest"
}

blank=0
attach_failed=0
painted=0
flashed=0
summary="$PROBE_DIR/summary.txt"
: > "$summary"

echo "Cold launch probe (${LABEL}): ${LAUNCHES} launches, wait ${WAIT_SECONDS}s" | tee -a "$summary"

for i in $(seq 1 "$LAUNCHES"); do
  shot="$PROBE_DIR/launch-$(printf '%02d' "$i").png"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  clear_at=$SECONDS
  clear_out="$(timeout 60 adb shell pm clear "$PKG" 2>&1 | tr -d '\r' || echo "timed out")"
  clear_note="pm clear ${clear_out:-no output} in $((SECONDS - clear_at))s"
  adb logcat -c >/dev/null 2>&1 || true
  start_out="$PROBE_DIR/launch-$(printf '%02d' "$i")-am-start.txt"
  launch_at=$SECONDS
  # -W reports when the activity drew its first frame; run it beside the screenshots.
  ( timeout $((WAIT_SECONDS + LATE_SECONDS)) adb shell am start -W -n "$ACTIVITY" > "$start_out" 2>&1 || echo "am start -W did not return" >> "$start_out" ) &
  start_pid=$!

  state="missing"
  saw_paint=0
  deadline=$((SECONDS + WAIT_SECONDS))
  while [ "$SECONDS" -lt "$deadline" ]; do
    timeout 20 adb exec-out screencap -p > "$shot" || true
    if [ -s "$shot" ]; then
      state="$(classify_frame "$shot")"
      if [ "$state" = "painted" ]; then
        saw_paint=1
        break
      fi
    fi
    sleep 1
  done

  # A painted frame that drops back to a blank window is still a failed cold start.
  if [ "$saw_paint" -eq 1 ]; then
    sleep 1
    timeout 20 adb exec-out screencap -p > "$shot" || true
    state="$(classify_frame "$shot")"
    if [ "$state" != "painted" ]; then
      flashed=$((flashed + 1))
      blank=$((blank + 1))
      echo "cold launch ${i}: painted, then blank (${state})" | tee -a "$summary"
      cp "$shot" "$PROBE_DIR/launch-$(printf '%02d' "$i")-blank.png" || true
      explain_blank "$i" "$start_out"
      # What the page itself reports, and whether the picture comes back on its own.
      page="$(timeout 20 node "$ROOT/.github/scripts/screen3-cdp.mjs" eval 'JSON.stringify({scene: window.__galewake?.scene ?? null, frame: window.__galewakeGame?.loop?.frame ?? null, fps: Math.round(window.__galewakeGame?.loop?.actualFps ?? 0), visible: document.visibilityState, canvas: (() => { const c = document.querySelector("canvas"); return c ? [c.width, c.height, c.clientWidth, c.clientHeight] : null; })(), glLost: (() => { const c = document.querySelector("canvas"); const gl = c && (c.getContext("webgl2") || c.getContext("webgl")); return gl ? gl.isContextLost() : null; })()})' 2>&1 | tail -n 1 || echo "no page")"
      sleep 5
      timeout 20 adb exec-out screencap -p > "$shot.late.png" || true
      echo "cold launch ${i} page: ${page}; 6s later: $(classify_frame "$shot.late.png" 2>/dev/null || echo unknown)" | tee -a "$summary"
      dump_boot_logs "$PROBE_DIR/launch-$(printf '%02d' "$i")-logcat.txt"
      wait "$start_pid" 2>/dev/null || true
      continue
    fi
    painted=$((painted + 1))
    wait "$start_pid" 2>/dev/null || true
    echo "cold launch ${i}: painted after $((SECONDS - launch_at))s; am_start=[$(tr -d '\r' < "$start_out" | grep -E 'TotalTime' | tr '\n' ' ')]" | tee -a "$summary"
    continue
  fi

  blank=$((blank + 1))
  echo "cold launch ${i}: blank window (${state})" | tee -a "$summary"
  explain_blank "$i" "$start_out"
  dump_boot_logs "$PROBE_DIR/launch-$(printf '%02d' "$i")-logcat.txt"
  late="never within $((WAIT_SECONDS + LATE_SECONDS))s"
  late_deadline=$((launch_at + WAIT_SECONDS + LATE_SECONDS))
  while [ "$SECONDS" -lt "$late_deadline" ]; do
    sleep 3
    timeout 20 adb exec-out screencap -p > "$shot.late.png" || true
    if [ -s "$shot.late.png" ] && [ "$(classify_frame "$shot.late.png")" = "painted" ]; then
      late="painted after $((SECONDS - launch_at))s"
      break
    fi
  done
  wait "$start_pid" 2>/dev/null || true
  echo "cold launch ${i} outcome: ${late}; am_start=[$(tr -d '\r' < "$start_out" | grep -E 'TotalTime|WaitTime' | tr '\n' ' ')]" | tee -a "$summary"
done

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true

{
  echo "cold launches: ${LAUNCHES}"
  echo "painted: ${painted}"
  echo "blank windows: ${blank}"
  echo "of which Android never attached the app process: ${attach_failed}"
  echo "painted then blank: ${flashed}"
} | tee -a "$summary"

if [ "${COLD_LAUNCH_FAIL_ON_BLANK:-0}" = "1" ] && [ "$blank" -ne 0 ]; then
  echo "Cold launch probe found ${blank} blank windows." >&2
  exit 1
fi

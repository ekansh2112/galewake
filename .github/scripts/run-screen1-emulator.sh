#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="$ROOT/android-ui-artifacts"
mkdir -p "$OUT_DIR"

adb wait-for-device
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell settings put system accelerometer_rotation 0
adb shell wm set-user-rotation lock 1 >/dev/null 2>&1 || adb shell settings put system user_rotation 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1
adb install -r "$ROOT/android/app/build/outputs/apk/debug/app-debug.apk"

# Measure cold starts before the screen verifiers, which may relaunch a blank window.
COLD_LAUNCH_LABEL="${COLD_LAUNCH_LABEL:-before-fix}" \
  bash "$ROOT/.github/scripts/cold-launch-probe.sh" "$OUT_DIR"

export PATH="$PATH:$HOME/.maestro/bin"
maestro test "$ROOT/.maestro/screen1-open-sea.yaml" --debug-output "$OUT_DIR/maestro"

bash "$ROOT/.github/scripts/screen1-android-verify.sh" "$OUT_DIR"

maestro test "$ROOT/.maestro/screen2-island-walking.yaml" --debug-output "$OUT_DIR/maestro-screen2"

bash "$ROOT/.github/scripts/screen2-android-verify.sh" "$OUT_DIR"

maestro test "$ROOT/.maestro/screen3-island-combat.yaml" --debug-output "$OUT_DIR/maestro-screen3"

bash "$ROOT/.github/scripts/screen3-android-verify.sh" "$OUT_DIR"

bash "$ROOT/.github/scripts/speed-check-android-verify.sh" "$OUT_DIR"

# adb emu kill can acknowledge while qemu stays alive and hang the job until timeout.
adb emu kill >/dev/null 2>&1 || true
for _ in $(seq 1 15); do
  if ! pgrep -f qemu-system >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
pkill -9 -f qemu-system >/dev/null 2>&1 || true
pkill -9 -f crashpad_handler >/dev/null 2>&1 || true
sleep 1

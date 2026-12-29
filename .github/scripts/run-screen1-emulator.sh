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

export PATH="$PATH:$HOME/.maestro/bin"
maestro test "$ROOT/.maestro/screen1-open-sea.yaml" --debug-output "$OUT_DIR/maestro"

bash "$ROOT/.github/scripts/screen1-android-verify.sh" "$OUT_DIR"

maestro test "$ROOT/.maestro/screen2-island-walking.yaml" --debug-output "$OUT_DIR/maestro-screen2"

bash "$ROOT/.github/scripts/screen2-android-verify.sh" "$OUT_DIR"

maestro test "$ROOT/.maestro/screen3-island-combat.yaml" --debug-output "$OUT_DIR/maestro-screen3"

bash "$ROOT/.github/scripts/screen3-android-verify.sh" "$OUT_DIR"

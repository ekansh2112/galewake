#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="$ROOT/android-ui-artifacts"
mkdir -p "$OUT_DIR"

adb wait-for-device
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
adb install -r "$ROOT/android/app/build/outputs/apk/debug/app-debug.apk"

export PATH="$PATH:$HOME/.maestro/bin"
maestro test "$ROOT/.maestro/screen1-open-sea.yaml" --debug-output "$OUT_DIR/maestro"

adb shell am force-stop tech.projectbase.galewake || true
bash "$ROOT/.github/scripts/screen1-android-verify.sh" "$OUT_DIR"

#!/usr/bin/env bash
# Sourced by the Android verifiers. Sails to Lantern Quay by the ship's world position,
# read from the game, and docks with a real tap on the DOCK button. Screen pixels can't
# steer this: the camera follows the ship, and at real-time speed a fixed nudge overshoots.
# Needs cdp_eval, map_x, map_y, JOY_X, JOY_Y, INTERACT_X and INTERACT_Y from the caller.
seek_dock_by_state() {
  local attempt pose scene target dx dy
  for attempt in $(seq 1 30); do
    # Patrols fire in real time while each adb round-trip takes about a second. Keep the
    # ship afloat for the seek only: this checks docking, and Screen 3 tests damage later.
    cdp_eval 'window.__galewake?.grantInvulnerability(6000)' >/dev/null 2>&1 || true
    pose="$(cdp_eval 'JSON.stringify({scene: window.__galewake?.scene ?? "", overlay: window.__galewake?.overlay ?? "", x: window.__GALEWAKE_DEBUG__?.ship?.x ?? null, y: window.__GALEWAKE_DEBUG__?.ship?.y ?? null, target: window.__GALEWAKE_DEBUG__?.interactTarget ?? ""})' 2>/dev/null || echo '{}')"
    echo "dock seek ${attempt}: ${pose}"
    read -r scene overlay target dx dy <<<"$(python3 - "$pose" <<'PY'
import json, math, sys
pose = json.loads(sys.argv[1] or "{}")
scene = pose.get("scene") or "-"
overlay = pose.get("overlay") or "-"
target = pose.get("target") or "-"
x, y = pose.get("x"), pose.get("y")
if x is None or y is None:
    print(scene, overlay, target, 0, 0)
    raise SystemExit(0)
# Lantern Quay's pier tip (dockPoint in worldData.ts): the island sits at (1180, 4920)
# with radius 220, and ships tie up 0.62 of a radius south of it.
ddx, ddy = 1180 - x, 5056 - y
dist = math.hypot(ddx, ddy) or 1.0
# Docking range is 96 px, so slow down near it rather than overshoot.
reach = 46 if dist > 500 else 30 if dist > 250 else 22
print(scene, overlay, target, int(round(ddx / dist * reach)), int(round(ddy / dist * reach)))
PY
)"
    if [ "$scene" = "island" ]; then
      return 0
    fi
    # Patrols fire in real time while each adb round-trip takes about a second, so a
    # shipwreck can interrupt the seek. Sail again from the salvage dock and carry on.
    if [ "$overlay" = "defeat" ]; then
      # Tap SAIL AGAIN like a player, then give the sea scene time to rebuild; calling the
      # debug hook every loop restarted the scene again before it had finished.
      echo "dock seek ${attempt}: shipwrecked on the way; tapping SAIL AGAIN"
      adb shell input tap "$(map_x 640)" "$(map_y 436)"
      sleep 4
      continue
    fi
    if [ "$overlay" != "none" ] && [ "$overlay" != "-" ]; then
      echo "dock seek ${attempt}: closing ${overlay} overlay"
      cdp_eval 'window.__galewake?.closeOverlay()' >/dev/null 2>&1 || true
      sleep 0.6
      continue
    fi
    if [ "$target" = "lantern-quay" ]; then
      adb shell input tap "$INTERACT_X" "$INTERACT_Y"
      sleep 1.2
      continue
    fi
    if [ "$scene" = "sea" ]; then
      adb shell input motionevent DOWN "$JOY_X" "$JOY_Y"
      adb shell input motionevent MOVE "$((JOY_X + dx))" "$((JOY_Y + dy))"
      sleep 0.3
      adb shell input motionevent UP "$((JOY_X + dx))" "$((JOY_Y + dy))"
    fi
    sleep 0.4
  done
  return 1
}

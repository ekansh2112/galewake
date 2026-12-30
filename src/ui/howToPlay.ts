export const MOBILE_HOW_TO_PLAY_LINES = [
  "Left Virtual Joystick: Drag to steer your ship at sea or walk on islands.",
  "CANNON / ATTACK: Fire broadsides at sea or swing your cutlass on land.",
  "DASH: Quick dodge burst with brief invulnerability.",
  "ECHO ART: Unleash your equipped Echo Art when charged. Tap SWAP to switch sockets.",
  "INTERACT / DOCK / SAIL: Tap when near a dock, NPC, chest, or boss gate.",
  "LOG & BUILD (top-right): Open rumors and Windglass, or Upgrades and Echo Arts.",
] as const;

export const MOBILE_HOW_TO_PLAY = MOBILE_HOW_TO_PLAY_LINES.join("\n");

export const DESKTOP_KEYBIND_PATTERN = /\b(WASD|SPACE|SHIFT|TAB|L or Q)\b/i;

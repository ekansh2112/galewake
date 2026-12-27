import { BOT_HANDLES } from "./constants";

const SPARE_HANDLES = ["@lumen", "@sable", "@quill", "@drift", "@pearl"] as const;

/** Rival AI handles that never reuse the local captain's name. */
export function rivalRoster(playerHandle: string, count = 8): string[] {
  const taken = playerHandle.trim().toLowerCase();
  const pool = [...BOT_HANDLES, ...SPARE_HANDLES].filter(
    (handle) => handle.toLowerCase() !== taken,
  );
  const unique: string[] = [];
  for (const handle of pool) {
    if (!unique.includes(handle)) unique.push(handle);
    if (unique.length >= count) break;
  }
  return unique;
}

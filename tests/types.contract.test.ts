import { describe, expect, it } from "vitest";
import {
  ECHO_SOCKET_CAP,
  FOG_GRID_SIZE,
  HOME_ISLAND_ID,
  MAX_HEAT,
  SAVE_SCHEMA_VERSION,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "../src/core/types";

describe("types", () => {
  it("locks the world, save, fog, heat, and Echo Art constants", () => {
    expect(WORLD_WIDTH).toBe(6400);
    expect(WORLD_HEIGHT).toBe(6400);
    expect(SAVE_SCHEMA_VERSION).toBe(1);
    expect(FOG_GRID_SIZE).toBe(128);
    expect(ECHO_SOCKET_CAP).toBe(2);
    expect(MAX_HEAT).toBe(3);
    expect(HOME_ISLAND_ID).toBe("lantern-quay");
  });
});

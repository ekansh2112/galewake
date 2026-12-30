import { describe, expect, it } from "vitest";
import { PATTERNS, SYNTH_DEFAULTS, patternUsesOnlyWarmWaves } from "../src/audio/soundEngine";

describe("sound engine synth defaults", () => {
  it("uses warm low-pass filtered sine and triangle voices", () => {
    expect(SYNTH_DEFAULTS.leadWave).toBe("triangle");
    expect(SYNTH_DEFAULTS.bassWave).toBe("sine");
    expect(SYNTH_DEFAULTS.filterType).toBe("lowpass");
    expect(SYNTH_DEFAULTS.filterHz).toBeGreaterThanOrEqual(900);
    expect(SYNTH_DEFAULTS.filterHz).toBeLessThanOrEqual(1300);
    expect(SYNTH_DEFAULTS.attackMs).toBeGreaterThanOrEqual(30);
    expect(SYNTH_DEFAULTS.attackMs).toBeLessThanOrEqual(60);
    expect(SYNTH_DEFAULTS.musicGain).toBeGreaterThanOrEqual(0.14);
    expect(SYNTH_DEFAULTS.musicGain).toBeLessThanOrEqual(0.18);
    expect(SYNTH_DEFAULTS.usesSquareLead).toBe(false);
    expect(patternUsesOnlyWarmWaves()).toBe(true);
    for (const pattern of Object.values(PATTERNS)) {
      for (const beat of pattern) {
        for (const event of beat) {
          expect(["sine", "tri"]).toContain(event.ch);
        }
      }
    }
  });
});

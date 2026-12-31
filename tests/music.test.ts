import { describe, expect, it } from "vitest";
import { SONGS, compose, songKey } from "../src/audio/music";

describe("music", () => {
  it("every phrase is four bars of eighth notes and every chord list is four bars", () => {
    for (const [id, song] of Object.entries(SONGS)) {
      for (const [name, phrase] of Object.entries(song.phrases)) {
        const tokens = phrase.split(/\s+/).filter((t) => t && t !== "|");
        expect(tokens.length, `${id} ${name}`).toBe(32);
        expect(tokens.every((t) => /^([1-7][',]*|\.|-)$/.test(t)), `${id} ${name}`).toBe(true);
      }
      for (const section of song.form) expect(song.chords[section], `${id} ${section}`).toHaveLength(4);
    }
  });

  it("songs are long, layered loops with warm waves only", () => {
    for (const song of Object.values(SONGS)) {
      const c = compose(song);
      expect(c.steps.length).toBe(128);
      const all = c.steps.flat();
      expect(all.every((e) => e.ch === "sine" || e.ch === "tri")).toBe(true);
      // A melody, a bass line, pads and an arpeggio that waits for Heat.
      expect(all.filter((e) => e.echo).length).toBeGreaterThan(30);
      expect(all.some((e) => (e.layer ?? 0) === 1)).toBe(true);
      expect(c.drums.flat().some((h) => h.layer === 2 || h.layer === 0)).toBe(true);
      expect(Math.max(...all.map((e) => e.n))).toBeLessThan(100);
      expect(Math.min(...all.map((e) => e.n))).toBeGreaterThan(28);
    }
  });

  it("each island has its own song", () => {
    const ids = ["lantern-quay", "cinder-shoals", "bellmarket", "glassreef", "mirelight-mangrove", "iron-spire"];
    const keys = new Set(ids.map((id) => songKey("island", id)));
    expect(keys.size).toBe(6);
    expect(songKey("island")).toBe("island:lantern-quay");
    expect(songKey("sea")).toBe("sea");
  });
});

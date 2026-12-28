import { describe, expect, it } from "vitest";
import { fogViewColor, mistDensity, mistFieldDensity, mistStamp } from "../src/ui/seaMistMath";

const cell = 50;
const vision = 260;

describe("sea mist density", () => {
  it("keeps deep unexplored water shrouded and clears the lantern", () => {
    const deep = mistDensity({
      revealed: false,
      nearFog: true,
      distToShip: 900,
      visionRadius: vision,
      distToRevealEdge: 400,
      cellSize: cell,
    });
    const lantern = mistDensity({
      revealed: false,
      nearFog: true,
      distToShip: 40,
      visionRadius: vision,
      distToRevealEdge: 20,
      cellSize: cell,
    });
    const open = mistDensity({
      revealed: true,
      nearFog: false,
      distToShip: 40,
      visionRadius: vision,
      distToRevealEdge: 200,
      cellSize: cell,
    });
    expect(deep).toBeGreaterThan(0.9);
    expect(lantern).toBeLessThan(deep);
    expect(lantern).toBeLessThan(0.45);
    expect(open).toBe(0);
  });

  it("fades the mist edge instead of snapping a whole cell off", () => {
    const nearEdge = mistStamp(
      {
        revealed: false,
        nearFog: true,
        distToShip: 280,
        visionRadius: vision,
        distToRevealEdge: 30,
        cellSize: cell,
      },
      12,
    );
    const deep = mistStamp(
      {
        revealed: false,
        nearFog: true,
        distToShip: 800,
        visionRadius: vision,
        distToRevealEdge: 360,
        cellSize: cell,
      },
      12,
    );
    expect(nearEdge).not.toBeNull();
    expect(deep).not.toBeNull();
    expect(nearEdge!.alpha).toBeGreaterThanOrEqual(0.35);
    expect(nearEdge!.alpha).toBeLessThanOrEqual(0.75);
    expect(nearEdge!.alpha).toBeLessThan(deep!.alpha);
    expect(nearEdge!.scale).toBeLessThan(deep!.scale);
  });

  it("paints deep fog as navy shroud and feathers the mist edge", () => {
    const deep = fogViewColor(0.96, 8);
    const edge = fogViewColor(0.42, 8);
    const clear = fogViewColor(0.02, 8);
    expect(deep[3]).toBeGreaterThan(230);
    expect(deep[0]).toBeLessThan(30);
    expect(deep[2]).toBeLessThan(80);
    expect(edge[3]).toBeGreaterThan(70);
    expect(edge[3]).toBeLessThan(200);
    expect(clear[3]).toBe(0);
  });

  it("rounds the fog edge from distance instead of snapping a cell off", () => {
    const inside = mistFieldDensity(20, 80, 40, vision, cell);
    const rim = mistFieldDensity(70, 20, 280, vision, cell);
    const deep = mistFieldDensity(220, 10, 800, vision, cell);
    expect(inside).toBeLessThan(0.2);
    expect(rim).toBeGreaterThan(inside);
    expect(rim).toBeLessThan(deep);
    expect(deep).toBeGreaterThan(0.9);
  });
});

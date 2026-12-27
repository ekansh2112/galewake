import { describe, expect, it } from "vitest";
import { desktopAim, headingsMatch, mobileAim, symmetricVolley } from "../src/core/aiming";

describe("consistent aiming", () => {
  it("aims desktop fire toward the mouse cursor", () => {
    expect(desktopAim({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(0);
    expect(desktopAim({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(Math.PI / 2);
  });

  it("aims mobile fire at the nearest threat, otherwise along heading", () => {
    const aim = mobileAim({ x: 0, y: 0 }, 0, [{ id: "fort", x: 0, y: 40 }]);
    expect(aim).toBeCloseTo(Math.PI / 2);
    expect(mobileAim({ x: 0, y: 0 }, 1.2, [])).toBeCloseTo(1.2);
    const keg = mobileAim({ x: 0, y: 0 }, 0, [
      { id: "fort", x: 80, y: 0 },
      { id: "keg", x: 0, y: 18 },
    ]);
    expect(keg).toBeCloseTo(Math.PI / 2);
  });

  it("fires a symmetric volley along one aim line", () => {
    const shots = symmetricVolley({ x: 0, y: 0 }, 0.4, 90, 3);
    expect(shots).toHaveLength(3);
    expect(headingsMatch(shots)).toBe(true);
  });
});

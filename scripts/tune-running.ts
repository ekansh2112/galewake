// Searches for fair layouts: ones whose first line is risky and that always have a clean answer,
// wherever Renn waits. Usage: node scripts/tune-running.ts <sea> <night from 1> [seconds]
// Prints one line. Then: node scripts/tune-running.ts apply <file of lines> writes layouts.ts.
import { readFileSync, writeFileSync } from "node:fs";
import { LAYOUTS } from "../src/running/core/layouts.ts";
import { NIGHTS, type Night } from "../src/running/core/nights.ts";
import { solve } from "../src/running/core/orders.ts";
import { seeded, type SeaId } from "../src/running/core/sea.ts";
import { firstLine, forecast, isClean, routeOf, startVoyage } from "../src/running/core/voyage.ts";

if (process.argv[2] === "apply") {
  const found = new Map<string, string>();
  for (const line of readFileSync(process.argv[3]!, "utf8").trim().split("\n")) {
    const r = JSON.parse(line) as { sea: SeaId; n: number; layout: string | null };
    if (r.layout) found.set(`${r.sea} ${r.n}`, r.layout);
  }
  const rows = (Object.keys(LAYOUTS) as SeaId[]).map((id) => `  ${id}: [\n${LAYOUTS[id].map((l, i) => `    ${found.get(`${id} ${i}`) ?? `{ sat: ${l.sat}, shift: ${l.shift}, beat: ${l.beat}, stops: [${l.stops.map((s) => `[${s[0]}, ${s[1]}]`).join(", ")}] }`},`).join("\n")}\n  ],\n`);
  writeFileSync(new URL("../src/running/core/layouts.ts", import.meta.url), `// Written by scripts/tune-running.ts. Each layout is known to have a clean route.\nimport type { Layout } from "./nights.ts";\nimport type { SeaId } from "./sea.ts";\n\nexport const LAYOUTS: Record<SeaId, readonly Layout[]> = {\n${rows.join("")}};\n`);
  process.exit();
}

const sea = process.argv[2] as SeaId;
const n = Number(process.argv[3]) - 1;
const budget = Number(process.argv[4] ?? 30) * 1000;
const base = NIGHTS[sea][n]!;
const exits = base.renn ? [null, 1100, 900] : [null];

function grade(night: Night, seed: number, tries: number): { steps: number } | null {
  let steps = 0;
  let risky = 0;
  for (const [i, exitX] of exits.entries()) {
    const v = startVoyage({ night, learned: { ghost: false, cloud: false, exitX }, fit: { speed: 1, loud: 1 }, extraPatrols: 0, fleets: 0 });
    const marks = firstLine(v);
    if (!isClean(forecast(v, routeOf(v, marks)))) risky += 1;
    const found = solve(v, marks, seeded(seed + i), tries) ?? solve(v, marks, seeded(seed + i + 50), tries);
    if (!found) return null;
    steps += found.steps;
  }
  return risky === exits.length ? { steps: steps / exits.length } : null;
}

const random = seeded(n * 977 + sea.length * 131 + Number(process.argv[5] ?? 1));
const start = Date.now();
const jig = (v: number, by: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v + Math.round((random() - 0.5) * by / 10) * 10));
const good: Array<{ steps: number; layout: string }> = [];
while (Date.now() - start < budget && good.length < 3) {
  const south = base.stops[0]!.y > 800;
  const night: Night = {
    ...base, shift: Math.floor(random() * 1760), beat: Math.floor(random() * 220), sat: Math.round((base.sat + (random() - 0.4) * 1.6) * 10) / 10,
    stops: base.stops.map((s, i) => ({ ...s, x: jig(s.x, 260, base.stops.length > 1 ? [1060, 1420][i]! : 1100, base.stops.length > 1 ? [1260, 1680][i]! : 1580), y: jig(s.y, 200, south ? 1140 : 180, south ? 1360 : 380) })),
  };
  const g = grade(night, 3, 450);
  if (g) good.push({ steps: g.steps, layout: `{ sat: ${night.sat}, shift: ${night.shift}, beat: ${night.beat}, stops: [${night.stops.map((s) => `[${s.x}, ${s.y}]`).join(", ")}] }` });
}
good.sort((a, b) => a.steps - b.steps);
console.log(JSON.stringify({ sea, n, found: good.length, steps: good[0]?.steps ?? null, layout: (good[Math.floor(good.length / 2)] ?? null)?.layout ?? null }));

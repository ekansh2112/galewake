import { BOSSES, ISLANDS, WORLD } from "./core/worldData";
import { createDefaultSaveStore } from "./core/saveStore";
import { GameSession } from "./core/gameSession";

function setText(id: string, value: string, className?: string): void {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = value;
  node.className = className ?? "";
}

async function boot(): Promise<void> {
  const store = await createDefaultSaveStore();
  const session = new GameSession(store);
  session.startNewVoyage();
  const health = await store.healthCheck();
  const summary = await store.continueSummary();

  setText("engine-ready", "Ready", "ok");
  setText(
    "engine-world",
    `${WORLD.width}×${WORLD.height} sea · fog ${session.fogOfWar.gridSize}²`,
  );
  setText("engine-islands", `${ISLANDS.length} handcrafted islands`);
  setText("engine-bosses", `${BOSSES.length} island bosses`);

  setText("save-backend", health.backend);
  setText("save-health", health.message, health.ok ? "ok" : "bad");
  setText(
    "save-continue",
    summary
      ? `${summary.voyageId} · ${summary.gold}g · heat ${summary.heat}`
      : "No prior voyage on this device",
    summary ? "ok" : "warn",
  );
}

boot().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Engine boot failed";
  setText("engine-ready", message, "bad");
  setText("save-health", message, "bad");
});

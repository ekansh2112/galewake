# Galewake

Bright, sunlit 2D ocean exploration and treasure hunting for web and mobile. Captain **The Albatross**, part the pearl-gold **Sun-Mist**, ride **Wind Ribbons**, plant **Chart Beacons**, and bank Gold at **Home Port**.

Phase 1 is the playable ocean. Phase 2 adds the FastAPI harbor with Neon Postgres, Upstash Redis, and Guest/Google JWT auth. Phase 3 opens live WebSocket sea shards with wake-drafting and Corsair Reach PvP.

## Monorepo

```
client/     TypeScript + Vite + Phaser 3 + Sandstone Atlas HTML overlay
server/     FastAPI harbor (`app.main:app`) for Render
render.yaml Render Blueprint
```

Production targets:

- **Cloudflare Pages** — static `client/dist` (`npm run build`), reading `VITE_API_URL` and `VITE_WS_URL`
- **Render** — `server/` FastAPI
- **Neon Postgres** via `DATABASE_URL` (SQLite fallback for local/CI)
- **Upstash Redis** via `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (in-memory fallback)
- **Capacitor** — wrap `client/dist` (`com.ekansh.galewake`)

## Play locally

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Enter a guest captain handle and tap **SET SAIL AS GUEST**. The client starts offline immediately, then syncs once the harbor answers `/health`.

```bash
cd client
npm test
npm run build
npm run preview
```

Harbor API:

```bash
cd server
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

`GET /health` returns `{ "status": "ok", "phase": "3" }`.

```bash
cd server
python3 -m pytest
```

## Controls

**Desktop**

- `WASD` or arrow keys — sail
- `Space` — Gust Surge
- `E` — Grab loot / plant beacon / hook salvage
- `F` — Broadside (Corsair Reach only)
- `Q` — Ahoy emote
- `M` — full Sea Atlas

**Mobile**

- Floating thumbstick to sail
- **GUST!**, **GRAB LOOT!**, **Ahoy!**
- Tap the Sea Atlas to open the full map

## How a voyage works

1. Fit **Wing Rigging**, **Sun-Vane**, **Astrolabe**, and **Copper Plating** at Home Port.
2. Set sail into the weekly seeded ocean. Home Port sits at the center of four rings: **Sunlit Atolls**, **Tradewind Shoals**, **Monsoon Maelstrom**, and **Corsair Reach**.
3. Your Sun-Vane parts Sun-Mist. Ride Wind Ribbons or draft a rival wake to charge Gust Surge.
4. Pull up to an island, plant a Chart Beacon, and haul the chest into the Cargo Hold.
5. Return to Home Port to bank Gold. Sinking loses **only unbanked Gold** from that run.

The weekly ocean seed follows the ISO week and is stored with Sun-Mist progress in `localStorage`. When the harbor is awake, Guest/Google sessions, banked Gold, upgrades, Chart Beacons, and leaderboards sync from the API. Live sailors share `WS /ws/sea/default`.

## Architecture

```
HTML/CSS Atlas overlay  ↔  typed event bus  ↔  Phaser 3 ocean scene
                                         ↔  pure TypeScript core
                                         ↔  harbor REST + WebSocket client
FastAPI  ↔  SQLAlchemy (Neon/SQLite)  ↔  Redis leaderboards  ↔  sea shards
```

Core rules live in `client/src/core` so Vitest can lock deterministic world generation, upgrade math, banking/sinking, and Chart Beacon rewards without booting Phaser.

## Deploy notes

**Cloudflare Pages**

- Root: `client`
- Build: `npm install && npm run build`
- Output: `dist`
- Env: `VITE_API_URL`, `VITE_WS_URL`, optional `VITE_GOOGLE_CLIENT_ID`

**Render**

- Blueprint: `render.yaml`
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check: `/health`
- Env: `DATABASE_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`

Art: Kenney Pirate Pack, UI Pack Adventure, and Particle Pack (CC0) plus original Galewake sprites for biomes, hazards, beacons, and HUD chrome. See `client/public/assets/kenney/LICENSE.txt`.

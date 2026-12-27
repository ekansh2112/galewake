# Galewake

Sunlit 2.5D bounty voyages for web and mobile. Pick a harbor contract, sail a handcrafted 5-region cursed archipelago, draft run perks, and bank gold at Safe Harbor or an Extraction Buoy.

Galewake V5 keeps the FastAPI harbor (Neon Postgres, Upstash Redis, Guest/Google JWT) and live WebSocket sea shards at `https://galewake-api.onrender.com`.

## Monorepo

```
client/     TypeScript + Vite + Three.js 2.5D ocean + frosted HTML HUD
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

Open `http://localhost:5173`. Tap **PLAY NOW** or **Play as Guest**. The client starts immediately, then syncs once the harbor answers `/health`.

```bash
cd client
npm test
npm run build
npm run preview
npm run e2e
```

Harbor API:

```bash
cd server
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

`GET /health` returns `{ "status": "ok", "phase": "3" }`.

## Controls

**Desktop**

- `WASD` or arrow keys — sail
- Mouse — aim
- Left-click or `Space` — broadside along the aim line
- `Shift` — dash
- `Q` or right-click — Gale Burst when the charge meter is full
- `1` `2` `3` — Ahoy! / Follow! / Attack!
- `M` — Sea Chart
- `E` — dock at Safe Harbor while inside the harbor ring

**Mobile**

- Floating left thumbstick to sail
- **FIRE**, **DASH**, **BURST**, **MAP**
- Compact emote button for Ahoy! / Follow! / Attack!
- **DOCK AT PORT** when inside the harbor ring

## How a voyage works

1. Pick one of three harbor contracts and launch from Safe Harbor with a 3s spawn shield.
2. Sail the bounded cursed archipelago, complete bounties, sieges, or relic salvages, and draft a run perk.
3. Chain **Push Deeper** for a 1.5× then 2.0× gold contract, or **Sail to Bank** to lock the haul.
4. Dock at Safe Harbor or an Extraction Buoy to bank carried gold, unlock Corsair Brig / Galewind Frigate, and fit Hull Armor, Cannons, Wind Sails, and Loot Magnet.
5. Sinking loses **only carried gold** from that voyage. Banked gold stays safe. Day turns to dusk and night with richer gold and tougher prowlers.
6. Build a voyage combo (×1.5 / ×2 / ×3 / ×4 FEVER) and fire **Gale Burst** when the charge meter is full.

Live WebSocket snapshots read in-memory sea shards. Upstash Redis presence sync is throttled and runs off the event loop so Render stays responsive with real Redis latency.

Upgrade module IDs stay `wing`, `vane`, `astrolabe`, and `plating` so the live harbor API remains compatible.

## Architecture

```
HTML/CSS HUD overlay  ↔  Three.js 2.5D ocean
                      ↔  pure TypeScript core
                      ↔  harbor REST + WebSocket client
FastAPI  ↔  SQLAlchemy (Neon/SQLite)  ↔  Redis leaderboards  ↔  sea shards
```

Core rules live in `client/src/core` so Vitest can lock chunk generation, collision i-frames, spawn shield, dock isolation, upgrade math, and unbanked-only sink penalties.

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

Art: Kenney Pirate Kit GLB models (CC0) plus CC0 orchestral music and foley. See `client/public/assets/LICENSE.txt`.

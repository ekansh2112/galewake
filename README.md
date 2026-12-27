# Galewake

Bright, sunlit 2D ocean exploration and treasure hunting for web and mobile. Captain **The Albatross**, part the pearl-gold **Sun-Mist**, ride **Wind Ribbons**, plant **Chart Beacons**, and bank Gold at **Home Port**.

Phase 1 is a playable solo prototype with lively AI sailors. Phase 2 slots in the FastAPI harbor, Neon Postgres, and Upstash Redis. Phase 3 swaps bots for live WebSocket shards.

## Monorepo

```
client/     TypeScript + Vite + Phaser 3 + Sandstone Atlas HTML overlay
server/     FastAPI scaffold (`/health`) ready for Render
render.yaml Render Blueprint stub
```

Production targets:

- **Cloudflare Pages** — static `client/dist`
- **Render** — `server/` FastAPI
- **Neon Postgres** + **Upstash Redis** — Phase 2
- **Capacitor** — wrap `client/dist` (`com.ekansh.galewake`)

## Play locally

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Enter a guest captain handle and tap **SET SAIL AS GUEST**.

```bash
cd client
npm test
npm run build
npm run preview
```

Harbor API:

```bash
cd server
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

`GET /health` returns `{ "status": "ok" }`.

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

The weekly ocean seed follows the ISO week and is stored with Sun-Mist progress in `localStorage`.

## Architecture

```
HTML/CSS Atlas overlay  ↔  typed event bus  ↔  Phaser 3 ocean scene
                                         ↔  pure TypeScript core
                                            (seeded world, upgrades, banking, beacons, fog)
```

Core rules live in `client/src/core` so Vitest can lock deterministic world generation, upgrade math, banking/sinking, and Chart Beacon rewards without booting Phaser.

## Deploy notes

**Cloudflare Pages**

- Root: `client`
- Build: `npm install && npm run build`
- Output: `dist`

**Render**

- Blueprint: `render.yaml`
- Health check: `/health`

Art: Kenney Pirate Pack, UI Pack Adventure, and Particle Pack (CC0) plus original Galewake sprites for biomes, hazards, beacons, and HUD chrome. See `client/public/assets/kenney/LICENSE.txt`.

# Galewake — The Shattered Wake

Solo, 100% offline-first Android 2D open-world sea & island action-RPG.

This repository currently contains the **UI-independent core engine**, offline save layer, data-driven RPG systems, unit tests, and a Capacitor Android shell. Phaser scenes and HUD art wait until the Figma screen set is approved.

## Stack

- TypeScript + Vite
- Vitest headless tests
- Capacitor Android (`tech.projectbase.galewake`)
- Landscape lock (`sensorLandscape`)

## Core modules

| Module | Role |
| --- | --- |
| `src/core/types.ts` | Domain models |
| `src/core/worldData.ts` | 6 islands, 6 bosses, rumors, loot, choices |
| `src/core/fogOfWar.ts` | Persistent 128×128 fog grid |
| `src/core/windglass.ts` | Tri-Needle Windglass |
| `src/core/heatAndChoices.ts` | Armada Heat 0–3 and endings |
| `src/core/echoArts.ts` | 2-socket Echo Arts |
| `src/core/upgrades.ts` | Hull / sails / cutlass / hearts |
| `src/core/combatMath.ts` | Damage, phases, salvage |
| `src/core/saveStore.ts` | IndexedDB + localStorage + memory |
| `src/core/gameSession.ts` | Facade + event emitter |

The boot stub in `src/main.ts` only reports engine readiness and save health.

## Scripts

```bash
npm install
npm test
npx tsc --noEmit
npm run build
npx cap sync android
```

## Android APK

GitHub Actions workflow `.github/workflows/android-apk.yml` builds a debug APK on push, pull request, and `workflow_dispatch`.

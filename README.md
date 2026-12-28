# Galewake — The Shattered Wake

Solo, 100% offline-first Android 2D open-world sea and island action-RPG.

This repository contains the playable Style A 16-bit game, the UI-independent core engine, offline saves, and a Capacitor Android shell.

## Stack

- TypeScript + Vite + Phaser (`pixelArt: true`)
- Vitest headless tests
- Playwright end-to-end checks
- Capacitor Android (`tech.projectbase.galewake`)
- Landscape lock (`sensorLandscape`)
- CC0 Kenney Tiny Town / Tiny Battle / Tiny Dungeon tiles

## Play

```bash
npm install
npm run dev
```

Keyboard: WASD / arrows move, Space or J attack, Shift or K dash, L or Q Echo Art, R swap Echo sockets, E interact, Tab or M log, B build.

## Scripts

```bash
npm test
npx tsc --noEmit
npm run build
npm run test:e2e
npx cap sync android
```

## Android APK

GitHub Actions workflow `.github/workflows/android-apk.yml` builds a debug APK on push, pull request, and `workflow_dispatch`.

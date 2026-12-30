# Galewake: handoff for Claude Code

Owner: Ekansh Gupta. Updated 30 Dec 2026, after PRs #8 to #13 were merged into `main`.

This file stands on its own: it is written for a new Claude Code session (or a person) picking the project up with no access to earlier chats.

## 1. Start here

`main` now holds the Android game. The old multiplayer web game that used to live on `main` is gone from it; it survives only in history and in PR #6.

```bash
git clone https://github.com/ekansh2112/galewake.git
cd galewake
npm ci
npm run dev        # http://localhost:5173
```

Then run `claude` in the repository folder. Before the first job, read this file and section 3 (the owner's rules) in full.

### State on 30 Dec 2026

| Item | State |
|---|---|
| `main` | All Android work merged: PRs #8, #9, #10, #12 and #13, in that order, with merge commits. Each head had all its checks green when merged. The tree equals PR #13's last commit `04647ef`. |
| PR #6 | Still open. A leftover from the old web game; ignore it or close it with the owner's say-so. |
| Branch `wip/boot-fix-paused` (`c14487e`) | Not merged and not adopted (see section 5). Safe to delete once the owner agrees. |
| Old `cursor/*` branches | Merged; kept. Delete only with the owner's say-so. |
| APK | None handed over, by the owner's rule 1. CI still builds a debug APK as an artifact; that is not a hand-off. |

## 2. What the game is

**Galewake: The Shattered Wake** is a solo, offline-first, installable 2D Android action-RPG, landscape, 16-bit pixel art ("Style A"). Inspired by One Piece, but gameplay and art must be original.

- A finite open sea with six islands under fog.
- Each island is a walkable map with NPCs, choices, loot and combat.
- Hostile actions raise Armada Heat (0 to 3), which brings marines and patrols.
- Beating an island's boss claims it and unlocks an Echo Art (Tempest Blade, Cinderwake, Tidebreaker, Ash-Shadow).
- NPC choices and Heat shape the ending (Liberator, Corsair, Broker).

| Island | Boss |
|---|---|
| Lantern Quay | Harbor Reeve |
| Cinder Shoals | Kiln Colossus |
| Bellmarket | The Bellwarden |
| Glassreef | Glass Tide Maw |
| Mirelight Mangrove | The Mire Cantor |
| Iron Spire | Admiral Veyra |

## 3. Owner's rules

1. **No APK until the game properly works.** Show emulator video and screenshots for review instead.
2. **One screen at a time.** Get approval before moving to the next.
3. **Real UI automation on Android**, covering the whole game end to end. Don't fix only the issues that were reported.
4. **$0 budget.** Only free services with no credit card and no pay-as-you-go.
5. **Art:** use free assets that match the approved designs. No simple placeholder shapes. Make custom art only where unavoidable, and keep the look original.
6. **Be flexible.** If a design or mechanic isn't working, try something different.
7. **Designs first.** Settle designs before building. The owner rejected mockups that looked AI-generated.
8. **Figma:** the earlier agent edited Figma in the browser, not through the Figma connector. Confirm with the owner before doing otherwise.
9. **Coding cost:** the owner has a Claude Code Pro plan and expects to choose the model (Haiku, Sonnet or Opus) before each job, with a suggestion based on difficulty.
10. **Coding style:** the owner asks for the Andrej Karpathy coding guidelines on dev work: think before coding, keep it simple, make surgical changes, and define success criteria you can verify. They are at https://github.com/forrestchang/andrej-karpathy-skills.

## 4. What is approved

- **Screen 1, Open Sea:** touch joystick with a visible moving knob, a single-needle compass with bearing and distance, an objective banner, dark navy sea mist.
- **Screen 2, Island:** docking and setting sail, the ship moored beside the pier, walking, NPC dialogue with choices.
- **Screen 3, Combat:** attacking while moving, Heat and marine patrols, defeat and retry, loot, the Harbor Reeve fight, the Island Claimed panel.
- **Faster movement (PR #13):** the owner watched the emulator videos and approved on 30 Dec 2026.
- **Objectives:** the banner picks the nearest unclaimed island; accepted for the first release.

The other five islands, their bosses, the menus and the ending exist in code but have **not** had the screen-by-screen review.

## 5. What the 30 Dec 2026 work changed, and why

All of this is in PR #13.

### Movement was running in slow motion

Measured: the ship did about 156 px/s against a configured 360. Cause, in two parts:

1. **Phaser's "panic" cool-down.** By default Phaser feeds every frame a 16.7 ms step for 120 frames after boot, focus or resume, whatever the real frame time is. At 14 fps that ran the whole game at about a fifth of its speed. `src/main.ts` now sets `fps: { panicMax: 0, min: 2 }`, so real frame time reaches the scenes. A test checks `panicMax` stays 0.
2. **The frame cap.** `MAX_FRAME_DT_MS` in `src/input/movement.ts` was 50 ms, which slowed everything below 20 fps. It is now 100 ms: the game keeps real time down to 10 fps and slows on purpose below that, so a hitch can't teleport anything.
3. **Walk substeps.** With longer frames, `IslandScene.walk` splits a step into pieces of at most 24 px so a dash can't skip through a tree collider.

Result on the CI emulator: ship 358 to 360 px/s, captain 470 px/s (both on target). The emulator runs at 7 to 15 fps with a software GPU, so on its slowest frames the 100 ms cap shows (one run: 250 px per real second at 7 fps).

### Blank launch screen

9 of 48 emulator cold launches showed a blank (white) window. The cold-launch probe now logs the window list, the process ID, `am start -W` times and filtered logcat for every blank start. Finding: on nearly every blank start Android logged `Process ... tech.projectbase.galewake ... failed to attach`. The system killed the app process before any app code ran, and only the system splash window stayed up. That comes from the overloaded CI emulator, so real phones are very unlikely to see it. The remaining blanks were the title screen caught mid-draw, which painted a few seconds later.

What changed: the launch theme now sets `windowSplashScreenBackground` to navy `#07141c` (it was the default white), so a slow start shows navy, not white. The old `@drawable/splash` background was dropped; the `splash.png` files are now unused.

**Why `wip/boot-fix-paused` (`c14487e`) wasn't adopted:** it holds the splash until the first frame and reloads the WebView after 4 s. On the blank starts no app code ran at all, so it could not help, and on a slow but healthy device a 4 s reload could restart a launch that was about to succeed.

### Shipwreck loop (a real game bug)

After a patrol sank the ship, patrols kept firing behind the SHIPWRECKED panel. Each hit salvaged the ship again (another fee), and `moveShip` wrote the wreck spot back over the safe dock, so SAIL AGAIN respawned the ship under the same guns. `SeaScene.update` now holds integrate, patrols, shots and pickups while the panel is up, and SAIL AGAIN grants short i-frames, as RETRY does on islands. A sea-loop test sinks the ship by patrol and checks both.

### Tests

Many checks only passed because the game ran in slow motion, and several read pixels. They now read game state:

- `tests/e2e/helpers.ts`: `debug()` waits for the next game update before reading, so state reflects input already sent.
- `tests/e2e/speed-and-echo.spec.ts`: times sail and walk inside the page with a game-side clock. Movement must use all the game time it gets, and must keep real time when frames average under 60 ms.
- Movement bounds in the Screen 1 and sea-loop specs scale with real elapsed time. The island tour grants i-frames after docking, since it checks layout and loot, not survival.
- `.github/scripts/dock-seek.sh` (new, sourced by the Screen 2, Screen 3 and speed-check verifiers): sails to Lantern Quay by the ship's world position read over CDP, grants i-frames for the seek, and taps DOCK. The Screen 2 NPC seek steers by world position too.
- `.github/scripts/speed-check-android-verify.sh`: times with the game clock, not the host clock, and logs the frame rate.
- `.github/scripts/cold-launch-probe.sh`: the diagnostics described above, including a count of "failed to attach" launches. It reports and does not fail the job.
- Debug hook added: `grantInvulnerability` in the sea scene.

## 6. Known issues not fixed

- **Sea clock ticks twice per frame.** At sea, `GameSession.tick` and `moveShip` both add `dt` to the session clock, so cooldowns, i-frames and Heat timers run at double speed there.
- **Debug hooks in release builds.** `window.__galewake` (teleport, heal, set Heat and more) is published from every scene with no dev-only check, and `MainActivity` calls `WebView.setWebContentsDebuggingEnabled(true)` unconditionally. Both should be gated before a store build. The CI verifiers depend on them, so gate them on a debug build flag rather than removing them.
- **Heat 3 near Lantern Quay.** Patrols can sink an idle ship about 2.5 s after it respawns at the dock. The player can dock at once, so it's a balance question, not a stuck state.
- **Untested on a real phone.** All Android evidence is from the CI emulator (Android 14, software GPU).
- **Optional polish** from the earlier handoff: the boss arena is a plain grey square, and the sword hit and damage number are faint.

## 7. Suggested next steps

1. Define **Screen 4** with the owner, **designs first** (rule 7). Candidates: sea combat, the Log and Build menus, the other islands and bosses, the title, defeat and ending screens.
2. Review the five unreviewed islands, their bosses and the art against rule 5. Much of the art is drawn in code (`src/v7/`, `src/proceduralSprites.ts`) and may count as placeholder.
3. Fix the sea clock double tick, and gate the debug hooks and WebView debugging to debug builds.
4. Run a full playthrough on Android, then, with the owner's go-ahead, hand over an APK.
5. For Google Play: add release signing and an app bundle (only debug APKs are built today). The owner has a Play developer account.
6. Optional: run each workflow once per commit (they run for both `push` and `pull_request` today) and split the 90-minute emulator job.

## 8. Tech stack and code map

TypeScript, Vite 8, Phaser 4, Capacitor 8, Vitest 5, Playwright. CI uses Node 22 and Java 21. Android app ID `tech.projectbase.galewake`, min SDK 24, target SDK 36. No backend and no credentials.

| Path | Purpose |
|---|---|
| `src/main.ts` | Game startup and Phaser config (frame timing) |
| `src/core/` | Game rules independent of rendering (`gameSession.ts`, `worldData.ts`, `saveStore.ts`, ...) |
| `src/game/runtime.ts` | Runtime state and the `window.__galewake` debug hooks |
| `src/scenes/` | Boot, Title, Sea, Island and Boss scenes |
| `src/input/` | Controls, movement (`movement.ts` holds the frame cap), stick curve, marine AI |
| `src/ui/` | HUD, overlays, layout, sea mist, compass |
| `src/v7/`, `src/proceduralSprites.ts` | Pixel art and generated sprites |
| `src/audio/soundEngine.ts` | Generated audio |
| `public/assets/pixel/` | Kenney CC0 tiles (Tiny Town, Tiny Battle, Tiny Dungeon) |
| `android/` | Native Android project (theme and splash in `app/src/main/res/values/styles.xml`) |
| `tests/` | Vitest unit tests |
| `tests/e2e/`, `e2e/` | Playwright browser tests (phone viewports 16:9 and 20:9, plus desktop) |
| `.github/scripts/` | Emulator verifiers, cold-launch probe, CDP helper, dock seek |
| `.maestro/` | Maestro flows |

## 9. Testing and CI

Locally:

```bash
npm run typecheck
npm test                                   # unit tests
npx playwright install chromium && npm run test:e2e
npm run cap:sync && (cd android && ./gradlew assembleDebug)
```

The browser suite takes about 12 to 15 minutes with two workers. There is no local Android emulator script; the emulator run is in CI.

CI (GitHub Actions, https://github.com/ekansh2112/galewake/actions):

- `android-apk.yml` (job `build`): typecheck, unit tests, build, the Playwright suite, then a debug APK artifact.
- `android-ui-test.yml` (job `emulator-screen1`, which covers all screens): boots an Android 14 emulator, runs the cold-launch probe, Maestro flows and the Screen 1, 2, 3 and speed-check verifiers, and uploads `screen1-android-ui` with screenshots and screen recordings.
- Both run on `push` and on `pull_request`, so each commit on a PR gets four checks. The emulator job takes about 30 to 45 minutes.
- CI frame rates are low (about 7 to 15 fps). Write checks against game state and the game clock, never fixed waits or pixel counts.

**Videos of the approved movement:** run https://github.com/ekansh2112/galewake/actions/runs/52772730752, artifact `screen1-android-ui`: `screen1-open-sea.mp4`, `screen2-island-walking.mp4`, `screen3-island-combat.mp4`, `speed-check.mp4`. It needs a GitHub sign-in to download and expires 30 Mar 2027.

## 10. Designs and assets

- Figma file: https://www.figma.com/design/NqD6flrPBd1BIPPzuBH6iR/Galewake-%E2%80%94-Open-World-Game-Concepts
- Approved designs: the page "V7 — Style A Full Game Designs" (19 screens), https://www.figma.com/design/NqD6flrPBd1BIPPzuBH6iR/Galewake-%E2%80%94-Open-World-Game-Concepts?node-id=65-81. Older Figma pages are obsolete.
- The owner also has `galewake-handoff.zip` with the 19 design images and screenshots of the approved screens. It is not in this repository; ask the owner for it.

## 11. History and retired services

The project began as "Fogbound", a multiplayer web game, and was renamed. On 28 Dec 2026 the owner rejected the web version. The first two Android APKs were rejected for small text, UI under the status bar, irritating music, desktop controls in the help, a stuck or oversensitive joystick, a ship drawn on land, and a confusing compass. Watch for those regressions.

These free-tier services belonged to the old web game; the Android game doesn't use them. Ask the owner before deleting any:

- Web: https://galewake-68l.pages.dev (Cloudflare Pages)
- API: https://galewake-api.onrender.com (Render)
- A Neon Postgres project and an Upstash Redis database (IDs are in the owner's accounts)

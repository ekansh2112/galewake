# Galewake: handoff

Owner: Ekansh Gupta (GitHub `ekansh2112`). Updated 31 Dec 2026, after the party UI style, the gameplay pass, the new island look, the owner's feedback pass (section 5.4) and the 2.5D pass (section 5.6).

This file stands on its own. It is written for a new agent (Claude Code or any other) or a person picking the project up with no access to earlier chats. Read section 3 (the owner's rules) in full before the first job.

## 0. New direction (1 January 2027)

The owner has dropped the Galewake pirate concept and chosen a new game, **Running Dark**, which reuses this engine. Three ideas were prototyped as single web pages (`prototypes/`): Running Dark (chosen), Golden Hour (a bank fraud detective game, second choice) and Last Ballot (dropped). The plan is `docs/RUNNING_DARK_PLAN.md`; step 1 (the chase) is built in the prototype and waits for the owner's verdict before step 2. Everything below describes Galewake, which stays as it is.

## 1. Start here

**The latest work is not on `main`.** Start from the branch `claude/peaceful-goodall-jtal0c`:

```bash
git clone https://github.com/ekansh2112/galewake.git
cd galewake
git checkout claude/peaceful-goodall-jtal0c
npm ci
npm run dev        # http://localhost:5173
```

`main` holds the Dec 30 state (Screens 1 to 3 approved, faster movement) plus this file. None of the Dec 31 work has been merged, because the owner hasn't asked for a merge. Don't merge anything into `main` or open a pull request unless the owner asks.

### Branches, newest on top

Each branch is built on the one below it, so the top branch has everything.

| Branch | Head | What it adds |
|---|---|---|
| `claude/peaceful-goodall-jtal0c` | latest | Owner's feedback pass: boss retry at full health, bounty, bigger and different islands with trials and monsters, new sea art, new music (section 5.4); 2.5D look, day and night, treasure maps (section 5.6). **Start here.** |
| `claude/map-sea-redesign` | `3e36152` | New island look on all six islands with five "immersive" layers (section 5.3). |
| `claude/gameplay-maps-heat-boss` | `a7a3df0` | Gameplay pass: slower movement, big islands with zones, Wake Sigil boss gate, sight-based Heat, six bug fixes, stuck-walking fix (section 5.2). |
| `claude/party-ui-main-menu` | `22b7311` | Party UI style kit and the new main menu (section 5.1). |
| `main` | | Dec 30 state, PRs #8 to #13 and #15 merged, plus this file. |

Other branches:

- `web-demo`: built files only (no source), served at the demo URL (section 7). Not for development.
- `review-shots`: screenshots pushed by the `web-review.yml` workflow. Force-pushed on every run.
- `wip/boot-fix-paused`, old `cursor/*` branches, PR #6: leftovers. Leave them unless the owner says otherwise.

### State on 31 Dec 2026

- Playable web demo: https://galewake.projectbase.tech (serves `claude/peaceful-goodall-jtal0c` at `0f0589e`, `web-demo` commit `352004b`).
- All checks pass on `claude/map-sea-redesign` at `9892c69`: 78 unit tests, 99 Playwright browser tests, the debug APK build, the web review, and the Android emulator checks for Screens 1, 2 and 3.
- No APK has been handed to the owner (rule 1).
- The owner's feedback on that demo (seven points) is implemented on `claude/peaceful-goodall-jtal0c` (section 5.4). The demo URL serves it.

## 2. What the game is

**Galewake: The Shattered Wake** is a solo, offline-first, installable 2D Android action-RPG, landscape, 16-bit pixel art. Inspired by One Piece, but gameplay and art must be original.

- A finite open sea with six islands under fog.
- Each island is a walkable map with NPCs, choices, loot and combat.
- Crimes the Armada sees raise Heat (0 to 3), which brings marines and patrols.
- Beating an island's boss claims it and unlocks an Echo Art (Tempest Blade, Cinderwake, Tidebreaker, Ash-Shadow).
- NPC choices and Heat shape the ending (Liberator, Corsair, Broker).

| Island | Biome id | Boss |
|---|---|---|
| Lantern Quay | `lantern-harbor` | Harbor Reeve |
| Cinder Shoals | `cinder-volcanic` | Kiln Colossus |
| Bellmarket | `bell-market` | The Bellwarden |
| Glassreef | `glass-reef` | Glass Tide Maw |
| Mirelight Mangrove | `mire-mangrove` | The Mire Cantor |
| Iron Spire | `iron-citadel` | Admiral Veyra |

## 3. Owner's rules

1. **No APK until the game properly works.** The owner decides when.
2. **One screen at a time, with approval.** Get the owner's yes before moving to the next screen.
3. **Designs first.** Show a design (a mock-up page or Figma) and get approval before building. The owner rejected mock-ups that looked AI-generated.
4. **Playable web links, not videos.** For feedback, deploy to the web demo (section 7) and send the link. Don't send videos.
5. **Test the UI with Playwright (or other UI automation) before calling anything done.** Cover the whole game, not only the reported issue. Android emulator checks run in CI.
6. **$0 budget.** Only free services with no credit card and no pay-as-you-go.
7. **Original art only, no placeholder shapes.** Free assets are fine if they match the approved style; custom art must look original. Don't recreate any existing game's look.
8. **Don't change gameplay during UI work.** UI and art jobs keep colliders, speeds and rules as they are.
9. **60 FPS on low-end phones** is the target for every visual change.
10. **Be flexible.** If a design or mechanic isn't working, try something different and say so.
11. **Coding style:** follow the Andrej Karpathy coding guidelines: think before coding, keep it simple, make surgical changes, and define success criteria you can verify. https://github.com/forrestchang/andrej-karpathy-skills
12. **Nothing merged, no PR, without the owner's word.** Work on branches and push them.
13. **Coding cost:** the owner has a Claude Code Pro plan and may want to choose the model before a job; suggest one based on difficulty.

## 4. What is approved

- **Dec 30:** Screen 1 (Open Sea), Screen 2 (Island walking and NPC dialogue), Screen 3 (Combat, Heat, defeat and retry, Harbor Reeve, Island Claimed panel), faster movement (PR #13).
- **Dec 31, 04:35 UTC:** the party UI style kit and the main menu, in their "smoother" version.
- **Dec 31, ~09:30 UTC:** the gameplay pass. The owner said the mechanics are OK, and reported only the stuck-walking bug, since fixed.
- **Dec 31, 11:57 UTC:** the island map design mock-up ("looks fine"). The owner then asked for more immersive maps and at 12:08 UTC picked all five options. The built result (section 5.3) is live in the demo and **waits for the owner's feedback**.

Not yet redesigned or reviewed in the new style: the open sea look, the HUD, the boss intro card, pause, victory and defeat screens.

## 5. What the 31 Dec 2026 work changed

### 5.1 Party UI style kit and main menu (`claude/party-ui-main-menu`)

The brief: a playful, chunky party-game feel adapted to 2D pixel art. Big rounded raised buttons in green, orange, purple and blue with a thick dark outline and a drop shadow that squash when pressed; see-through deep purple-blue panels with chunky borders; bold pixel text, white or yellow, with a dark outline; menus pop in, rewards burst, screens change with quick fades; a pop sound and a short vibration on presses, each with its own off switch.

- `src/ui/partyKit.ts`: the kit. `partyText`, `partyPanel`, `partyRibbon`, `partyButton`, `squash`, `popIn`, `float`, `burst`, `goToScene` (200 ms fade out, fade in), colours in `PARTY_COLORS`, font `Pixelify Sans` (OFL, in `public/assets/fonts/`).
- 9-slices are **baked into one canvas texture per size** (`PixelNine`), because Phaser's `NineSlice` only draws in WebGL and nine separate images showed seams in Canvas.
- One atlas: `public/assets/ui/party-ui.{png,json}`, generated by `npm run atlas` (`scripts/build-ui-atlas.mjs`, pixel art drawn in code with `pngjs`).
- `src/ui/haptics.ts`: vibration with a saved off switch (`localStorage` key `galewake.hapticsMuted`) and a pulse counter for tests. Android has the `VIBRATE` permission.
- `src/scenes/TitleScene.ts`: animated captain, logo, ribbon, panel, buttons (centres unchanged so taps and tests still line up), music, sound and vibration toggles.
- Kit review page (claude.ai page in the owner's account): https://claude.ai/artifact/F2K8YgYaEc6sma1wBkamBC
- `runtime.ts`: the debug inspection now walks into containers, so tests can read texts inside buttons.

### 5.2 Gameplay pass (`claude/gameplay-maps-heat-boss`)

The owner asked for bigger interactive maps, accurate Heat, slower movement and a real path to each boss, plus an end-to-end review of the mechanics.

- **Speeds:** walk 470 to 300 px/s, dash 850 to 560, with a ~90 ms ease-in. Ship 360 to 280 px/s; sea patrols chase at 230 so a full-sail ship can escape.
- **Islands:** each is 2.5 to 3.5 screens each way, bigger by tier, with zones: landing, town, wilds, an Armada garrison and a walled boss compound. Layouts are data in `src/core/islandLayout.ts` (`getIslandLayout`), with a reachability unit test. Biome hazards: lava (Cinder Shoals), glass shards (Glassreef), mud that halves speed (Mirelight Mangrove).
- **Boss approach:** three Wake Sigils open the boss gate: one from an islander's favour (find their lost item), one inside the garrison, one hidden in a ring of trees. Inside the gate the boss's guard ambushes you before the arena door; a ferry by the door takes you back to the pier. Iron Spire also needs three bosses beaten first (it counts beaten bosses, because Lantern Quay starts claimed).
- **Heat works like a wanted level:** it rises only for crimes the Armada sees. Marines walk patrol routes, see in a cone, can't see through houses or walls, search where they last saw you, then return. After losing sight, the Armada searches (flags blink), then the area cools: 6 s + 20 s at Heat 1, 9 s + 30 s at Heat 2. Heat 3 never cools by itself; docking at a claimed island lets you lie low (-1), and lead NPCs can pay off a level once their choice is done. Sea patrols leave an honest ship alone at Heat 0, arrive or leave out of sight as Heat changes, and circle at gun range when chasing. Heat holds during boss fights.
- **The six fixes:** the Sail Speed upgrade now raises ship speed (+12 px/s per level); Hull lengthens the safe window after a hit at sea; the sea clock no longer ticks twice per frame; choices with a third option now show it (the Broker stance on Lantern Quay, Mirelight Mangrove and Iron Spire); boss HP cut by about a third; heavy boss attacks (20+ damage) cost two hearts.
- **Stuck walking:** the walk bob was added to the captain's real position every frame and drifted them into colliders. The bob is now a visual offset, and a captain overlapping a wall can always take a step that goes less deep (`a7a3df0`).
- **Ending note:** there is no separate notoriety record. The ending depends on Heat when Veyra falls, plus the choices made.
- Old saves load; island progress is a new optional save field.

### 5.3 New island look (`claude/map-sea-redesign`)

Art and ambience only. No collider, speed or rule changed.

- **One world atlas:** `public/assets/world/world.{png,json}` (512x512, ~290 frames), generated by `node scripts/build-world-atlas.mjs` with shared helpers in `scripts/pixel-art.mjs`. Art is drawn at 3 game px per art px. It holds per-biome ground (grass variants, 16 auto-tiled road pieces keyed N=1 E=2 S=4 W=8, sand, animated water and shore, bush), houses, palms and biome trees, landmarks (market stall, lighthouse, shrine, swamp lantern, fort), props, hazards, critters, decor and 24x30 people (`<who>_<down|up|side>_<0|1>`; side faces right, use `flipX` for left) for the captain, islanders and marines.
- **`src/scenes/IslandScene.ts`:** ground is one tilemap per biome (`isl_ground_<biome>`, 48 px tiles) whose water and shore tiles are redrawn every ~520 ms for moving water. Props stand on their foot and are depth-sorted with `depthAt(footY) = 20 + footY / 1000` (stays below drops at 34 and the HUD at 1000+). Landmarks are placed by a free-spot search so they never sit on houses, walls or roads.
- **`src/scenes/islandAmbience.ts`:** the five options the owner picked:
  1. *Living world:* butterflies, gulls, crabs that scuttle away, chimney smoke, staggered palm sway, NPCs that breathe.
  2. *Depth:* depth sorting, soft shadows, tall art turns see-through when the captain walks behind it, drifting cloud shadows.
  3. *Mood per island:* a see-through colour wash over the world (normal blending; multiply didn't show in every renderer) plus soft added-light glows on lamps and landmarks. Lantern Quay warm afternoon, Cinder Shoals red, Bellmarket soft, Glassreef cool, Mirelight dusk, Iron Spire storm.
  4. *Weather:* one screen-fixed particle emitter per island, at most 40 particles: leaves, ash, petals, spray, fireflies, rain.
  5. *Detail and sound:* flower beds, tide pools, rocks, a signpost; a banner naming each zone as you enter it; background sound from `soundEngine.ambient()` (surf louder near the shore, one or two sounds per island) on the sound-effects channel, so the sound switch mutes it.
- **Frame-rate guard:** if more than 40 of the frames in a 2 s window take over 24 ms, it thins the weather and hides cloud shadows.
- **Measured:** on the CI's software GPU an island frame takes about 42 ms, against 41 ms before the new look. Not yet measured on a real phone.
- Island design mock-up page (claude.ai page in the owner's account): https://claude.ai/artifact/9a5cVG2zrUSJMBa5EkUKKS
- **Not converted yet:** the sea scene, the boss arena and the HUD still use the older art (`px_*` sprites from `src/v7/`, Kenney tiles in `public/assets/pixel/`).
- **Two emulator checks changed** because the new art's dark outlines fooled pixel counts: Screen 2's "dialogue closed" now also reads the game's overlay state, and Screen 3's "still on the island" reads the game's scene. Prefer game state over pixel counts in any new check.
- A Phaser gotcha met here: a container's `setScrollFactor(0)` did not carry to its children, so the zone banner drifted over the HEAT flags. Screen-fixed UI is now made of plain objects, each with its own scroll factor.

### 5.4 Owner's feedback pass (`claude/peaceful-goodall-jtal0c`)

The owner tried the demo and asked for seven things. The designs-first rule was skipped for this pass because the owner asked for the fixes directly; show them the result and take their notes.

1. *Map designs look fine:* kept.
2. *Voyage still old* → the open sea is redrawn (`scripts/build-sea-atlas.mjs` → `public/assets/sea/sea.{png,json}`, 1024x512, drawn at 3x): two screen-sized tiled ocean layers that scroll with the camera, one hand-shaped island per biome (lagoon, foam, beach, landmarks, south pier), new player, Armada and bounty-hunter ships, bobbing crates and bottles, rocks and stern foam. Fog is unchanged. Ships now dock at the pier tip (`dockPoint()` in `worldData.ts`, also used for undocking and salvage) and are pushed out of each island's land ellipse.
3. *Every island felt the same* → each blueprint in `src/core/islandLayout.ts` has its own shape (creek, lava river, canals, ponds, mangrove pools, moat), compound side, roads and **trial** for the hidden sigil: Lantern Quay lights beacons, Cinder Shoals wakes an altar and survives a 22 s eruption, Bellmarket rings bells in the order a bell-ringer gives, Glassreef crosses tidal flats between high tides, Mirelight catches fleeing wisps, Iron Spire spikes cannons with a held channel (being seen raises Heat). Logic in `src/scenes/islandEncounters.ts`.
4. *Not engaging, sigils too easy* → monsters per island (crabs, slimes, rats, shard crabs, boglings, hounds) and monster dens that respawn them; the favour item is in the first den. The garrison sigil is locked in a strongbox; its key is on the garrison lieutenant (pickpocket from behind, or beat him). **Bounty** (`src/core/bounty.ts`): crimes, downed marines and sunk ships add gold to it; it never drops by itself, only by lying low (-25 %) or paying at the notice board of a claimed island. Tiers at 100/250/450 make Heat cool slower, raise Heat on arrival at unclaimed islands, send bounty hunters ashore and add hunter ships at sea that steer at the captain.
5. *Islands too small* → 4480x2640 (tier 1) to 5760x3360 (tier 3), with more trees, chests and dens.
6. *Music not engaging* → `src/audio/music.ts` holds real songs (melody phrases over chord progressions, bass, pads, arpeggios, synth drums), one per island plus title, sea and boss. A look-ahead scheduler on the audio clock replaces the old `setInterval`, tracks crossfade, the lead has a soft echo, and intensity rises with Heat (arpeggio and hats) and in a chase (full drums).
7. *Boss came back at the same health after a retry* → `GameSession.resetBossFight()` restores the boss on retry.

Also fixed: `autosave()` used to replace the live state with the copy it had started writing, so changes made during the write (gold, arrival Heat) were lost; a missing favicon caused console 404s.

Locally on this branch: 89 unit tests pass and 113 of 115 Playwright tests pass across both phone viewports (2 skipped by design); the one local failure was the 20:9 screen 1 video copy, from the sandbox's mismatched ffmpeg build, not the game.

New checks: `tests/bounty.test.ts`, `tests/bossRetry.test.ts`, `tests/music.test.ts`, island variety tests in `tests/islandLayout.test.ts`, and `tests/e2e/island-depth.spec.ts` (each trial, bounty on arrival, island songs, boss retry). `tests/e2e/gameplay-review.spec.ts` now plays Lantern Quay's sigils the new way.


### 5.5 Look prototypes for 2.5D vs 3D

The owner asked whether 2.5D or three.js could make the game more engaging. Two prototypes are in `prototypes/` (see its README) and were sent as claude.ai artifacts: Option 1 is a 3D sea in three.js with 2D islands kept; Option 2 adds depth to the current Phaser game with its own art. A full 3D rebuild (Option 3) was advised against. **The owner chose Option 2 (2.5D)**; section 5.6 brings it into the game. In the headless test browser (software rendering) the game ran at about 17 to 20 FPS on the sea and 30 to 33 on an island before and after the 2.5D work, so the depth layers cost about nothing there. The game renders 3x-scaled art at 1280x720, so drawing at native resolution and scaling up could speed it up.

### 5.6 2.5D, day and night, treasure maps (`claude/peaceful-goodall-jtal0c`)

The owner approved the 2.5D prototype and asked for immersive design, mechanics and gameplay to go with it.

- **Day and night** (`src/core/dayNight.ts`): one day is 8 minutes of play time (`playtimeMs`), and a voyage starts in the morning. `GameSession.dayNight()` gives the phase, sun height and how dark it is. A sun or moon pill under the hearts panel shows the time and what it means. At night marines and patrols see 35 % less far (`nightSightFactor`, passed to `marineSees` as `rangeScale` and to the sea patrols' sight), so night is the time to sneak.
- **2.5D sea** (`src/ui/depth25.ts`, `src/scenes/seaDepth.ts`): ships are 20 stacked voxel slices (`StackedShip`) that bob, lean into turns and carry a stern lantern at night; the flat ship sprites stay, hidden, as the position the camera and tests use. Islands are lifted on a cliff above their foam and lagoon, built once per island into one texture (`raisedIslandKey`). The deep ocean layer scrolls at 0.82 of the camera (parallax), clouds float high above their shadows, gulls circle the ship, town windows light up after dark, and a night and dusk wash sits under the HUD (depth 900, lights at 905).
- **2.5D islands** (`src/scenes/islandAmbience.ts`): the same night wash; windows on every house, a lantern round the captain, fireflies by the trees and a lighthouse beam after dark; lamps glow brighter as it gets dark; prop shadows swing with the sun and stretch at dawn and dusk; gulls cast shadows far below them.
- **Treasure maps** (`src/core/treasure.ts`): after dark a glowing bottle drifts near the ship (one at a time). It holds a map to a random island: the compass and banner point there (`TREASURE MAP: Sail NE to …`). On that island a red X lies on open ground in the wilds that can be walked to without the boss gate (`treasureSpot`), with a gold arrow at the captain's feet pointing to it. DIG pays 80 + 30 per island tier + 15 per treasure dug before (up to 5), and heals 2 hearts. The map is kept in the save (`treasure`, `treasuresDug`, both optional, so older saves load).
- **Island coasts** (`IslandScene.paintCoast`): the camera now shows 150 px of open sea past each island's north, east and south edges (its bounds grew to match), with a cliff face and surf along the south edge. Nothing out there can be walked on. The landing view is unchanged, so the Android pixel checks there are too.
- **Boss arenas** (`src/scenes/bossArena.ts`): the arena is a raised stone platform with a back wall, lamps and a cliff face, over the sea (Lantern Quay, Bellmarket, Glassreef) or lava and murk (Cinder Shoals, Mirelight, Iron Spire) that drifts slowly far below. The captain and boss cast shadows. It changes with the fight: at phase 2 the floor cracks, rubble falls off the cliff and the lamps burn orange; at the final phase the floor's edge crumbles 44 px in on every side and the walkable area (`BossArena.bounds()`, `bossBounds()`) closes in with it. The boss HP bar is redrawn only when the HP or phase changes.
- **HUD:** the HUD used to create every label anew each frame; it now reuses its Text and Graphics objects (`LiveHud`), which saves a canvas render and a texture upload per label per frame.
- **Fix:** the sea scene is reused each time the captain sets sail, and its patrol, shot, pickup and wake lists were never emptied, so sunk patrols and taken pickups from the last visit stayed in them. `create()` now starts them empty.
- New debug hooks: `setDayPhase(phase)` (0.25 noon, 0.5 dusk, 0.75 midnight), `grantTreasureMap(islandId?)`, `placeAtTreasure()`; inspection adds `timeOfDay`, `night`, `mapBottles`, `treasure`, `treasureAt`.
- Tests: `tests/dayNightTreasure.test.ts` (cycle, sight, every island's X is walkable and reachable, payout, save) and `tests/e2e/day-night.spec.ts` (night at sea and on an island, a map bottle, digging the X).

## 6. Known issues and things not done

- **Untested on a real phone.** All Android evidence is from the CI emulator (software GPU, 7 to 15 fps), so 60 FPS on a low-end phone is unconfirmed.
- **Debug hooks ship in every build.** `window.__galewake` (teleport, heal, set Heat and more) is published with no dev-only check, and `MainActivity` calls `WebView.setWebContentsDebuggingEnabled(true)` unconditionally. Gate both behind a debug build flag before any store build; the CI checks depend on them, so don't just remove them.
- **Heat 3 near Lantern Quay:** patrols can sink an idle ship about 2.5 s after it respawns at the dock. The player can dock at once, so it's a balance question.
- **Boss sprites and the HUD** still use the old art (the arena itself is now 2.5D); the sword hit and damage number are faint.
- **Not yet measured:** frame time of the bigger islands and the new music on a real phone.
- **No release signing or app bundle;** only debug APKs are built. The owner has a Google Play developer account.
- Workflows run on both `push` and `pull_request`, and the emulator job takes 30 to 45 minutes. Maven Central sometimes answers the APK build with HTTP 429; rerun the job.

## 7. Web demo

URL: https://galewake.projectbase.tech, a Cloudflare Worker named `galewake` on the free plan, in the owner's Cloudflare account, with a custom domain on the owner's `projectbase.tech` zone.

How it works: the Worker (`deploy/web-demo-worker.js`) serves files from `raw.githubusercontent.com/ekansh2112/galewake/<SHA>/…`, where `<SHA>` is one commit on the `web-demo` branch. Non-hashed files are sent with `no-cache` and an ETag of the SHA, so a redeploy shows up on the next load.

To redeploy:

1. On the working branch: `npm run build`.
2. In a worktree of `web-demo` (`git worktree add ../demo web-demo`): delete the old files, copy `dist/` in, remove `*.map` files, commit ("Web demo build of <source sha>") and push.
3. Put the new `web-demo` commit SHA in place of `REPLACE_WITH_WEB_DEMO_COMMIT` in a copy of `deploy/web-demo-worker.js` and upload it as the `galewake` Worker: module worker, main module `worker.js`, compatibility date `2026-12-01`. Use the Cloudflare API (`PUT /accounts/{account_id}/workers/scripts/galewake` with multipart metadata), `wrangler deploy`, or the dashboard. This needs access to the owner's Cloudflare account; ask the owner if you don't have it.
4. Open the URL and check it loads the menu before sending the link.

## 8. Testing and CI

Locally:

```bash
npm run typecheck
npm test                                   # 95 unit tests (Vitest)
npx playwright install chromium && npm run test:e2e   # 121 browser tests
node scripts/build-sea-atlas.mjs           # after changing sea art
node scripts/build-world-atlas.mjs         # after changing island art
npm run atlas                              # after changing UI art
npm run cap:sync && (cd android && ./gradlew assembleDebug)
```

The browser suite takes about 20 minutes with two workers. There is no local Android emulator script; the emulator run is in CI.

CI (GitHub Actions, https://github.com/ekansh2112/galewake/actions):

- `android-apk.yml`: typecheck, unit tests, build, the full Playwright suite, then a debug APK artifact.
- `android-ui-test.yml` (job `emulator-screen1`): boots an Android 14 emulator, runs the cold-launch probe, Maestro flows and the Screen 1, 2, 3 and speed-check verifiers in `.github/scripts/`, and uploads screenshots and recordings as `screen1-android-ui`.
- `web-review.yml`: runs on pushes to `claude/gameplay-**` and `claude/map-sea-**`. Runs `tests/e2e/island-look.spec.ts` (screenshots of each island's landing, town, wilds, camp and gate, and a frame-time line per island), the gameplay review specs and a frame-time probe, then **force-pushes the PNGs to the `review-shots` branch**. That branch is the easiest way to look at screenshots when artifact downloads are blocked: `git clone --depth 1 -b review-shots https://github.com/ekansh2112/galewake.git shots`.
- CI frame rates are low. Write checks against game state and the game clock, never fixed waits or pixel counts.

Debug hooks the tests use: `window.__galewake.placeAt(x, y)`, `teleportNear(islandId)`, `grantInvulnerability(ms)`, `setHeat(n)`, `setDayPhase(phase)`, `grantTreasureMap(islandId)`, `newVoyage()`, `closeOverlay()`, and the inspection object `window.__GALEWAKE_DEBUG__` (scene, overlay, player, interact target, sigils, gate state, layout points).

## 9. Next steps

1. **Ask the owner for their feedback** on the current demo and implement it. That is what this handoff is for.
2. Ask the owner to try section 5.4 (redeploy the demo first, with their go-ahead) and take their notes.
3. Then the remaining screens one at a time, each with approval: **HUD, boss intro card, pause, victory, defeat.**
4. Later, with the owner's say-so: gate the debug hooks and WebView debugging, run a full playthrough on Android, merge the branches into `main`, then an APK.

## 10. Tech stack and code map

TypeScript, Vite 8, Phaser 4 (`pixelArt: true`, 1280x720), Capacitor 8, Vitest 5, Playwright. CI uses Node 22 and Java 21. Android app ID `tech.projectbase.galewake`, min SDK 24, target SDK 36. No backend and no credentials.

| Path | Purpose |
|---|---|
| `src/main.ts` | Startup, Phaser config (`fps.panicMax: 0` so real frame time reaches scenes), font loading |
| `src/core/` | Rules independent of rendering: `gameSession.ts`, `worldData.ts`, `islandLayout.ts`, `heatAndChoices.ts`, `bossApproach.ts`, `saveStore.ts` |
| `src/game/runtime.ts` | Runtime state, inspection and the `window.__galewake` debug hooks |
| `src/scenes/` | Boot, Title, Sea, Island, Boss scenes; `islandAmbience.ts` |
| `src/input/` | Controls, movement (frame cap 100 ms), stick curve, marine AI |
| `src/ui/` | `partyKit.ts`, `haptics.ts`, HUD, overlays, layout, sea mist, compass |
| `src/audio/soundEngine.ts` | Generated music, sound effects and ambient sound |
| `src/v7/`, `src/proceduralSprites.ts` | Older pixel art still used by the sea, boss and HUD |
| `scripts/` | Atlas generators (`build-ui-atlas.mjs`, `build-world-atlas.mjs`, `pixel-art.mjs`) |
| `public/assets/` | `ui/` party atlas, `world/` island atlas, `fonts/`, `pixel/` Kenney CC0 tiles |
| `deploy/web-demo-worker.js` | Web demo Worker source |
| `android/` | Native Android project |
| `tests/` | Vitest unit tests |
| `tests/e2e/`, `e2e/` | Playwright browser tests (phone viewports 16:9 and 20:9, plus desktop) |
| `.github/scripts/` | Emulator verifiers, cold-launch probe, CDP helper, dock seek |
| `.maestro/` | Maestro flows |

## 11. Earlier history

- **Dec 30 (PRs #8 to #13):** movement ran in slow motion because of Phaser's panic cool-down and a 50 ms frame cap (fixed with `panicMax: 0` and a 100 ms cap, plus walk substeps of at most 24 px). The blank launch on the emulator was Android killing the process ("failed to attach") before any app code ran, so the splash background is now navy instead of white, and `wip/boot-fix-paused` was not adopted. A shipwreck loop where patrols kept firing behind the SHIPWRECKED panel was fixed.
- The project began as "Fogbound", a multiplayer web game. On 28 Dec 2026 the owner rejected the web version. The first Android APKs were rejected for small text, UI under the status bar, irritating music, desktop controls in the help, a stuck or oversensitive joystick, a ship drawn on land, and a confusing compass. Watch for those regressions.
- Old Figma designs: https://www.figma.com/design/NqD6flrPBd1BIPPzuBH6iR/Galewake-%E2%80%94-Open-World-Game-Concepts (page "V7 — Style A Full Game Designs"). The party style has since replaced their look. Figma's free plan hit its limits, so the Dec 31 designs were shared as claude.ai pages instead.
- Free-tier services from the old web game, unused by the Android game (ask the owner before deleting): https://galewake-68l.pages.dev (Cloudflare Pages), https://galewake-api.onrender.com (Render), a Neon Postgres project and an Upstash Redis database.

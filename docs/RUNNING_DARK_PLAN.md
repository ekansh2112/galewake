# Running Dark: game plan

Status (1 January 2027): step 1 (the chase) approved. **Step 2 (the first sea) is playable from start to ending**: eight nights, all screens, story text (`npm run dev:running`, http://localhost:5174/running-dark.html). Waiting for the owner's verdict. Still to do in step 2: music, engine faults and distress calls, and a test on a real phone.

**The look is settled: the prototype's.** A heavier pixel art version of the sea was built and the owner turned it down as overkill for a planning game ("the prototype looked much better"). It was removed (it is in git history at `0bf6a60`). Keep the screen calm: flat water, simple shapes, nothing that competes with the plan.

## The game in one sentence

You're the captain of an indebted tanker: draw a route past satellites and patrols, watch it play out, and live with what you carried.

## The four things every night must do

1. **Plan.** Draw a line on the chart. This is the main skill.
2. **Watch.** The ship sails the line by itself. Tension comes from seeing whether the plan holds.
3. **Decide.** When something breaks the plan, time nearly stops and you give an order.
4. **Read.** Afterwards the world answers: news, Captain Renn's log, people in port.

Anything that serves none of these four stays out of the game.

## Being chased: how it works now, and what replaces it

**In the first prototypes (before step 1).** A patrol sees what is inside its cone. Cloud more than halves how far it sees, and a ghost draws it away. If it still chases, it is faster than the tanker (76 against 64), so the player has to tap the sea to steer by hand, then press "Back to my route". Three problems:

- The chart shows where patrols circle, but not where they'll be at a given moment, so nobody can plan around them.
- Steering by hand throws the plan away: the ship is late for every satellite after that.
- It is a different game (arcade steering) from the one that is fun (planning and watching).

**The new rule: you never steer. You redraw.**

- **Before sailing.** The chart shows patrol positions at any moment, with a time slider. Patrols become part of the puzzle, like satellites. Some are marked "last seen", with an uncertain area instead of a position, so the chart is never perfect.
- **Standing orders.** Before leaving, pick what the crew does if the ship is seen: run for the nearest cloud, cast a ghost, cut the engines, or hold course. The ship does it by itself, so a prepared captain can keep watching.
- **When a patrol spots you.** Time slows almost to a stop. The line ahead can be redrawn, or one order given. Every option shows its result before it is chosen: where the ship goes, and which satellites will now catch it.

| Order | Good when | Price |
|---|---|---|
| Redraw the line | There is room to go round | The ship arrives later, so satellite times shift |
| Run for cloud | Cloud is close and Renn has no drones yet | Leaves the line |
| Cast a ghost | The patrol isn't Renn, or she hasn't learned yet | One per half minute, and she studies it |
| Cut the engines | The patrol is looking the other way | Lose ten seconds |
| Signal on, act innocent | The lane is close | They know where you are |
| Let them board | The story holds up | Risk the cargo |

Step 1 has no hand steering at all. Whether to offer it in settings is still open.

**Where surprise comes from**, so a perfect plan still has drama: a patrol the chart didn't know about, cloud that drifts off the forecast, an engine fault, a distress call from another ship, Renn changing her mind. At most two a night.

**What step 1 measured** (bots, five nights, 170,000 to pay off): ignoring patrols earned 82,000 to 110,000; a lazy route with good orders 170,000 to 180,000; planning and good orders 191,000 to 269,000. Depending on the night, 58 to 100 % of sightings had at least one order that got away, and no order was best everywhere.

**Not in step 1 yet:** engine faults, distress calls and cloud that leaves the forecast. The only surprise is one patrol whose position is unknown.

## Does this game already exist?

Searched on 1 January 2027 by theme, mechanic and store; no match found. Most store pages could not be opened from the build machine, so this rests on search results. Nearest games: **Bootleg Steamer** (PC, 2024: a Prohibition smuggling captain who evades the Coast Guard and upgrades the ship), **Blockade Runner** (PC, 2026: a free, one hour space game where you set a path past guards), **Starsector** (PC: a space game where smuggling works better with the transponder off), and several 2026 browser games about the Strait of Hormuz (minesweeper, combat, traffic control). None combines a planned route, timed satellites, a tracking signal, a rival who learns and a linked story.

## One night, about six minutes

1. **Port (1 to 2 min).** Read the news, talk to one person, choose a cargo, repair or upgrade.
2. **Chart (1 to 2 min).** Draw the line, set standing orders.
3. **Sail (1 to 2 min).** Watch, switch the signal, answer trouble.
4. **Morning (under 1 min).** Pay, news, Renn's log.

## The full game

### Story: four seas, 32 nights

Each sea adds one new planning rule, so the chart keeps being a new puzzle.

| Sea | Nights | New rule | New danger |
|---|---|---|---|
| **The Strait** | 8 | Lane, signal, cloud, ghosts | Patrols, then Captain Renn |
| **The Shallows** | 8 | Tides open and close channels. Crowds of ships to hide among, or borrow a name from | Harbour police, informers |
| **The Ice** | 8 | No cloud. Channels freeze behind you, and broken ice shows where you went | Icebreakers that follow your track |
| **The Ring** | 8 | The blockade closes in. Several buyers and ports in one night | Drones, and everything Renn has learned |

About three to four hours for a first playthrough, and more than one playthrough to see every ending.

### People

- **Captain Renn** hunts you. She studies one habit at a time and writes about it. In later seas she starts to doubt the blockade.
- **The broker** finds cargo and never says who it is for.
- **The doctor in Port Sel** needs medicine and can't pay.
- **The crew**, four people with a skill and a conscience: radio operator, engineer, forger, lookout. Carry what they can't live with, and they leave.

Three sides remember you: Port Sel, the broker, and the blockade.

**Five endings:** pay off the ship and go home; get rich; hand Renn the evidence that ends the blockade; the last medicine convoy; or lose the ship.

### Cargo: eight kinds, each changes how you plan

Medicine, crude oil, sealed crates, grain (heavy and slow), machine parts, people (no rough routes, no leaving them behind), cash (small, but everyone wants it), and an empty hold (a decoy for someone else).

### The ship: twelve upgrades, each with a downside

The three in the prototype, plus: second ghost, quiet engine, dark paint, better chart intelligence, forged papers, satellite timetable further ahead, ice hull, shallow hull, fake funnel. Four slots, so nobody can have everything.

### After the story

- **Daily run.** One chart a day, the same for everyone, made from the date. Works offline and needs no server. Share the result as a short text.
- **Free nights.** Generated seas that get harder until you're caught.

### How much there is to write and draw

About 120 news lines, 32 entries in Renn's log, 30 short port scenes and 5 endings: 12,000 to 15,000 words. Four sea palettes and a few ships, in the same simple style. Five pieces of music.

### Not in the game

Real countries, leaders or wars. Sword fights, shooting, online play, full 3D, ads that interrupt a run.

## How it's built

- `src/running/core`: all rules, no graphics. `tick()` in `voyage.ts` is the only thing that moves time, for the live night and for every forecast, so the chart can't be wrong about patrols it knows.
- `src/running/game.ts`: the run of the game (port, chart, sea, orders, boarding, morning).
- `src/running/view`: drawing (plain canvas, no game engine), the chart table and sound. `src/running/core/story.ts` holds everything you read.
- Checks: `npx vitest run tests/running` and `npm run test:e2e:running`.

- In this repository, in TypeScript. It doesn't need Phaser: the look is simple enough for a plain canvas, and the whole game is about 65 KB. Galewake stays as it is on its own branch.
- **Kept from Galewake:** stacked 2.5D ships, the patrol and heat ideas, the test setup, the Android build and the web demo setup. Less than first planned, because the game turned out simpler than Galewake.
- **New:** chart, route and time prediction, patrol schedules, orders, Renn's memory, story and port screens. All rules are plain code without graphics, so they can be unit tested.
- **Fair charts:** every night's layout is checked by a test that proves a clean route exists and that the chart's prediction matches the real trip.

## Steps, each ending in a playable link

Nothing starts until the step before it is approved.

| Step | What you get | The question it answers |
|---|---|---|
| **1. The chase** | Prototype with patrol times on the chart, standing orders, slow time and redrawing | Is being chased as good as planning? |
| **2. First sea** | The Strait, 8 nights, in the prototype's look, with sound and one port | Would a stranger finish it and want more? |
| **3. Ship and people** | All upgrades, crew, the three sides, port scenes | Do choices feel like they matter? |
| **4. The Shallows** | Second sea | Is the chart still a fresh puzzle? |
| **5. The Ice and The Ring** | Third and fourth seas, all endings | Does the story land? |
| **6. After the story** | Daily run, free nights, difficulty settings | Do people come back tomorrow? |
| **7. Release** | Real phone testing, signing, debug hooks removed, store page | Only when the owner says so |

If it has to be smaller, cut in this order: free nights, The Ice, crew. Steps 1, 2 and 3 with The Shallows would already be a complete small game.

## Risks

- **The chart gets solved.** If every night has one obvious line, planning dies. Answer: each sea adds a rule, and the chart is never fully certain.
- **Sameness.** Thirty-two trips from left to right. Answer: different goals (two buyers, a rendezvous with a moving ship, a decoy run, an escort).
- **Too much text on a phone.** Answer: no screen longer than about 60 words, and all of it can be skipped.
- **Balance.** Bots can show that a plan pays better than no plan. Only people can show that it's fun.
- **Real phones.** Nothing has been measured on one yet. Step 2 needs that before more seas are built.

## Decisions for the owner

1. Approve replacing hand steering with orders and redrawing.
2. Approve the size: four seas and 32 nights, or the smaller version.
3. Later, before release: how it earns money. Suggestion: first sea free, one payment for the rest, no ads.

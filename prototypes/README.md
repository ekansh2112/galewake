# Look prototypes (31 Dec 2026)

Two throwaway prototypes made so the owner could compare looks before choosing. They are not part of the game build.

- `sea-3d/`: Option 1, a three.js 3D sea rendered at 220 rows and scaled up for chunky pixels. Bundle it with
  `three@0.187.0` installed next to it: `npx rolldown sea-3d/main.js --file out/sea-3d/main.js --minify --format esm`, then copy `index.html` beside it.
- `depth-2d/`: Option 2, the game's own Phaser 4 and art with depth tricks (sprite-stacked ships, raised islands, cliffs,
  walk-behind, parallax layers, gull and cloud shadows, night lights). Copy `node_modules/phaser/dist/phaser.min.js` and
  `public/assets/{sea,world}/*.{png,json}` beside `index.html`.

Both were shown to the owner as claude.ai artifacts.

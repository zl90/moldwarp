# Moldwarp

A colony simulation for phone browsers. Seven mole-folk dig a burrow. You mark the work, they do it, with opinions.

An original game in the colony-sim genre, inspired by the depth of *Dwarf Fortress*. It is not affiliated with that game and uses none of its code, art, names or text.

- **World generation:** erosion, rain shadows, rivers and biomes, then up to 500 simulated years of peoples, dynasties, wars, relics and beasts, all browsable in Legends. Raiders, traders and beasts in play come from that history.
- **The burrow:** 20 levels, digging, farming, 10 workshop types, stockpiles, rooms, moods, wounds, flooding, gates and levers, traps, trade, sieges, and something under the heartsilver.
- **Graphics:** pixel art drawn in code, or ASCII. Swap at any time with the Tiles/ASCII button.
- **Saves:** kept in your browser, with file export and import. Works offline once loaded.

## Run it

    npm start      # http://localhost:8080
    npm test       # simulation tests, Node 22+

No build step and no dependencies. Pushing to `main` runs the tests and deploys to GitHub Pages (Settings → Pages → Source must be "GitHub Actions").

## Code map

| File | What it does |
| --- | --- |
| `src/worldgen.js` | Terrain passes and yearly history |
| `src/world.js` | The local 80×80×20 site |
| `src/sim.js`, `src/jobs.js` | Colony tick, needs, foes, events; finding and doing work |
| `src/path.js`, `src/fluid.js`, `src/combat.js` | Movement, water, fighting |
| `src/render.js`, `src/sprites.js` | Map drawing and art |
| `src/ui.js`, `src/legends.js`, `src/main.js` | Interface, history browser, app shell |
| `src/data.js` | All materials, items, recipes, creatures |

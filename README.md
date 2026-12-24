# Moldwarp

Moldwarp is a colony simulation for phone browsers. Play it at <https://zl90.github.io/moldwarp/>.

Seven settlers dig a burrow under a hill. You mark the work, and they do it when they can agree on it. Moles, mice, otters, hedgehogs, squirrels, voles and badgers live together. Weasels, foxes and rats want what they have.

This is an original game in the colony-simulation genre. The depth of *Dwarf Fortress* and the general spirit of woodland-animal adventure tales inspired it. It is not affiliated with any other game or book. All its code, art, names and text are its own.

## What is in it

- The world generator raises land, wears it down with rain, cuts rivers and lays out 16 kinds of country.
- The history simulator plays up to 1,000 years of peoples, rulers, wars, faiths, beasts and relics. You can read, search, chart and replay it in Legends.
- The settlement site is 96×96 tiles and 32 levels deep, with soils, ores, three cavern layers and an ember sea.
- 48 labors, 152 recipes and 71 buildings cover farming, cooking, brewing, cloth, metal, glass, pottery, books and siege engines.
- Every creature has a body made of parts. Wounds bleed, break, fester and heal.
- Folk have personalities, needs, memories, friends, families, faiths and moods.
- Raids, thieves, beasts, ghosts, caravans, squads, missions, law and offices fill the calendar.
- Water and emberflow move, and loose stone falls. Levers, pumps, mills and minecarts work.
- You can switch between pixel art and ASCII at any time.
- Saves stay in your browser. You can export and import them as files. The game works offline after the first visit.

## Run it

You need Node 22 or later.

    npm ci
    npm start        # http://localhost:8080
    npm run lint
    npm test         # world and simulation tests

The game has no build step and no runtime dependencies.

To play through the touch interface automatically, keep `npm start` running and run `npm run e2e` in a second terminal. This check needs Chrome.

When you push to `main`, GitHub Actions runs the lint and the tests, then deploys to GitHub Pages.

## Code map

| Folder | Contents |
| --- | --- |
| `src/data/` | Materials, items, recipes, buildings, creatures, crops, names |
| `src/world/` | Terrain, history, peoples, site survey |
| `src/sim/` | The settlement: folk, jobs, combat, fluids, foes, visitors, law |
| `src/art/` | Pixel art, drawn in code |
| `src/render/` | Map drawing in tiles and ASCII |
| `src/ui/` | Menus, legends, world map, guide |
| `src/main.js`, `src/store.js` | Input, main loop, saves |
| `test/` | Tests, and a scripted player that builds a settlement |

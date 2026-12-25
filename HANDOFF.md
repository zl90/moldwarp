# Handoff

## The brief

Moldwarp is a mobile-first colony simulation with the depth of the classics of the genre. It has pixel art, ASCII graphics, a world generator and a simulated history. It must stay an original game. Do not add names, art, text or plots from other games or books.

## Conventions

- The game uses plain ES modules, with no build step and no runtime dependencies.
- `G` is the whole settlement state. The fields in `RUNTIME` (`src/sim/core.js`) are rebuilt on load and never saved. All other fields must survive a structured clone, so do not store functions in them.
- A tile index is `x + y * 96 + z * 9216`. Level 23 is ordinary ground.
- Jobs live on the creature (`u.job`). Always end a job through `release(G, u)` or `jobDone(u)`, so that reserved goods and workers become free.
- To move a creature by one tile, choose from `oneStep(G, i)`. It follows the same rules as a path.
- Saved wounds refer to a body part by its position. Add new parts only at the end of a list in `src/data/bodies.js`.
- `upgrade(w)` in `src/world/history.js` adds missing fields to worlds from older versions. Extend it when you add a field to the world.
- When you add a file under `src/`, add it to the list in `sw.js`. A test compares the list with the folder.
- Never write a nested ternary. ESLint rejects it.

## Tests

- `npm test` covers worlds, histories, every recipe, every building, fluids, cave-ins, machines, trade, combat, care, burial, saves and long scripted games.
- `check(G)` in `test/helpers.js` finds leaked reservations, lost items and broken numbers.
- `npm run e2e` plays through real touches on an emulated phone.
- `npm run audit` presses each kind of control in ten layouts. It reports covered, small or cut-off controls, spilled text, faint text and odd words.
- To audit one size, give its name last: `node scripts/ui-audit.cjs http://localhost:8080/ /tmp/audit tiny`.

## Limits

- Nobody has tested the game on iOS.
- The scripted player tests balance for about three game years.

## How the interface looks

- Two materials carry the design. Parts that lie over the map are peat (class `peat`). Everything the player reads is birch bark (class `bark`).
- `style.css` keeps all colors as variables at the top: one set for peat, one for light bark and one for dark bark. Use the variables, never a fixed color.
- `src/ui/skin.js` paints the textures: bark marks, ruled lines, the torn edge, roots, and turf for each season.
- `src/ui/glyphs.js` holds the button signs as 11 × 11 grids. Use `ic('name')` and not a symbol character, because phones draw symbol characters differently.
- `src/ui/gauge.js` draws the sky glass and the core sample. The core sample shows only what the player has seen.
- `src/ui/scene.js` draws the title. It follows the clock and the month of the device.
- Blue means "you can tap this", dark red means harm, and a filled dark block means "selected".

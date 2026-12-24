# Handoff

## The brief

Moldwarp is a mobile-first colony simulation with the depth of the classics of the genre. It has pixel art, ASCII graphics, a world generator and a simulated history. It must stay an original game. Do not add names, art, text or plots from other games or books.

## Conventions

- The game uses plain ES modules, with no build step and no runtime dependencies.
- `G` is the whole settlement state. The fields in `RUNTIME` (`src/sim/core.js`) are rebuilt on load and never saved. All other fields must survive a structured clone, so do not store functions in them.
- A tile index is `x + y * 96 + z * 9216`. Level 23 is ordinary ground.
- Jobs live on the creature (`u.job`). Always end a job through `release(G, u)` or `jobDone(u)`, so that reserved goods and workers become free.
- To move a creature by one tile, choose from `oneStep(G, i)`. It follows the same rules as a path.
- When you add a file under `src/`, add it to the list in `sw.js`. A test compares the list with the folder.
- Never write a nested ternary. ESLint rejects it.

## Tests

- `npm test` covers worlds, histories, every recipe, every building, fluids, cave-ins, machines, trade, combat, care, burial, saves and long scripted games.
- `check(G)` in `test/helpers.js` finds leaked reservations, lost items and broken numbers.
- `npm run e2e` plays through real touches on an emulated phone.

## Limits

- Nobody has tested the game on iOS.
- The scripted player tests balance for about three game years.

# Handoff

State at this checkpoint: playable from start to finish, all tests pass, **not yet pushed or deployed**.

## Get it live
1. `git push -u origin main` (remote is already `https://github.com/zl90/moldwarp`, which is public and empty).
2. On GitHub: Settings → Pages → Source → **GitHub Actions**.
3. If the first workflow run failed because Pages was off, re-run it from the Actions tab.
4. The site should appear at `https://zl90.github.io/moldwarp/`. The workflow has never run yet, so check it.

## The brief
A mobile-first browser colony sim with the depth of the genre's classics, a toggle for ASCII graphics, detailed world generation and simulated history, hosted on GitHub Pages. It must stay an original game: own name, species, art, world and writing. Do not add names, art or text from other games.

## Conventions
- Plain ES modules. No build step, no runtime dependencies.
- `G` is the whole colony state. Fields listed in `RUNTIME` (core.js) and `HOOKS` (sim.js) are rebuilt on load and never saved. Everything else must survive structured clone, so no functions in state.
- A tile index is `x + y*80 + z*6400`. z 14 is base ground level, 0 is bedrock.
- Jobs live on the unit (`u.job`). Always drop one through `release(G, u)`, so reserved items and workers are freed. `check(G)` in the tests catches leaks.
- Adding a file under `src/`? Add it to the list in `sw.js` as well.

## Checked
- `npm test`: worldgen, every biome, every recipe, a year of farming, flooding, gates, trade, combat, the Hum, save round trip, two long soak runs.
- `node scripts/touch-check.cjs`: real touch events on an emulated Pixel 7, with save, reload and ASCII toggle.

## Not checked, or worth doing next
- Never run on a physical phone, or in Safari/iOS at all.
- Not tested through the interface: trading, file export/import, abandoning and resettling, offline mode, sound.
- Balance from year 2 onward (raid size, dreads, heartsilver) has only been exercised by scripts, not played.
- Frame rate on low-end phones is unmeasured. `render.js` redraws every visible tile each frame; caching static tiles is the obvious improvement.
- No cave-ins, no emberflow movement, no children, and only one colony save slot.

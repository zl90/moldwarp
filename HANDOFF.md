# Handoff

## The brief

Moldwarp is a mobile-first colony simulation with the depth of the classics of the genre. It has pixel art, ASCII graphics, a world generator and a simulated history. The live service is the main product: a directory of servers, with places for 100 players on each. The offline edition lives in the repository `moldwarp-offline`, and it gets only repairs. It must stay an original game. Do not add names, art, text or plots from other games or books.

## Conventions

- The game uses plain ES modules, with no build step. Only the server has a runtime dependency, `ws`.
- `G` is the whole settlement state. The fields in `RUNTIME` (`src/sim/core.js`) are rebuilt on load and never saved. All other fields must survive a structured clone, so do not store functions in them.
- A tile index is `x + y * 96 + z * 9216`. Level 23 is ordinary ground.
- Jobs live on the creature (`u.job`). Always end a job through `release(G, u)` or `jobDone(u)`, so that reserved goods and workers become free.
- To move a creature by one tile, choose from `oneStep(G, i)`. It follows the same rules as a path.
- Saved wounds refer to a body part by its position. Add new parts only at the end of a list in `src/data/bodies.js`.
- `upgrade(w)` in `src/world/history.js` adds missing fields to worlds from older versions. Extend it when you add a field to the world.
- `src/ui/legends.js` holds the front page, the lists, the chapters and the search of the world history. `talepages.js` has one page for each kind of thing. `talebits.js` has the plain words, the cards and the rows of events. `replay.js` has the map through the years.
- `src/art/tales.js` draws the monsters, the relics and the views of places. A new kind of relic or monster needs a picture there.
- Every name in an event is a reference such as `{f12}`. Put the kind of thing beside a name that does not explain itself: "the god {g3}", "the relic called {a7}".
- `vast` worlds have 110,000 squares. Do not add work that visits every square in a step or in a drawing.
- Five long stories live in `src/sim/feast.js`, `riddle.js`, `warlord.js`, `bell.js` and `tapestry.js`. Their pages are in `src/ui/tales.js`. `newTales()` in `src/sim/core.js` lists their saved fields, and `revive` adds the fields to older saves.
- Drawing code must never use `G.rng`, because the same save must always continue in the same way.
- Put handlers for special jobs into `SPECIAL` from `src/sim/core.js`. The simulation modules import each other, so a handler table elsewhere can load too late.
- `src/sim/crypt.js` holds the crypt: vigils, lanterns and the dead who rise. `legacy(u)` stores the best skills of a dead mole in `G.dead`. Add it to each new place that writes to `G.dead`.
- `src/sim/spoils.js` holds the loot of captains, monsters and warlords. `LEAVES` has the odds for each kind. On the war map, the loot of a lair comes from `prize` in `src/realm/claim.js`.
- The dead rise only against `G.raid`, and not in an attack by another player (`G.assault`).
- `sceneOf` in `src/sim/tapestry.js` chooses a picture from the words of an event. When you add a kind of event, add a rule there and a picture in `src/art/panels.js`.
- `src/sim/plans.js` draws whole buildings, one grid for each storey. `src/sim/works.js` turns a plan into a great work, `G.works`, and hands it to the builders one stage at a time.
- The cells of a work are `[tile, part, stage, left out]`. The first stage cuts away higher ground, and the last stage holds the furniture.
- A built wall gets a floor on its top (`F.CAP`). The floor goes when the wall goes. A battlement gets none.
- `sky` in `src/sim/core.js` decides which tiles lie under a roof. Call it when you change a tile above the ground.
- Builders work on walls from a ladder: `footing` and `spots` in `src/sim/jobs.js` say where they can stand.
- A plan claims the ground outside each of its doors, so that no later plan shuts somebody in.
- `crewCost` in `src/sim/jobs.js` limits the share of folk that a work takes. Without the limit, a castle starves its burrow.
- `G.start` never changes, because the riddle counts its steps from there. For a place that folk can reach, use `meeting(G)`.
- Every change that a player makes to a burrow goes through `act(name, args)` in `src/ui/act.js`. The names and the shapes of the arguments are in `src/sim/orders.js`. Never change `G` from a page.
- When you add a file under `src/`, add it to the list in `sw.js`. A test compares the list with the folder.
- Never write a nested ternary. ESLint rejects it.

## The shared war

- `src/realm/core.js` runs a realm: the world map, each burrow that is awake and each battlefield. It knows nothing about sockets or files. The server and the page use the same code.
- A map under a player is a room. The core and each viewer run the same simulation, and orders carry the tick after which they apply. The core sends no positions, only orders.
- Every 50 ticks the core sends a hash. If a copy differs, the page asks for a new snapshot. `link.faults` counts these cases, and it must stay 0.
- For this reason, the simulation must be exact. Use `G.rng` and never `Math.random` or the time of day in `src/sim/`.
- Reading must not change anything. The page reads with `G.looking` set, so a function that stores a result must not store it then.
- After a snapshot, the page holds a new `G`. A page must find its object again by id each time it draws.
- `src/realm/war.js` holds the rules of the war, and `src/sim/host.js` holds the fighters of a host on a map.
- `src/realm/lots.js` says what each square of land is like: its goods, its danger, its guards and its points. It is pure, so the server and the page work out the same answer. Do not send that answer over the line.
- `src/realm/claim.js` holds the claims, the prizes, the ranks, lodges and forts. `src/ui/lands.js` shows all of it. `whyNot` exists in both files, and the two must agree.
- `src/sim/posts.js` holds the plans of the fort and the lodge, and puts them on the ground. `clearing` in `src/sim/site.js` levels the place for them on every square.
- `R.lots[sq].w` says how far each building is. A war party with `h.work` adds to it on each beat. `raised` in `src/realm/core.js` shows the progress to people who watch the ground.
- `u.key` marks the fighters who live in a fort. The shut gate opens only for them.
- `R.lots` holds only what players changed: `f` (somebody found the treasure), `lv` (what stands there), `c` (no guards until then) and `g` (guards who are still weak).
- Guards are hosts with `h.lot`. `partiesOf` in `src/realm/state.js` leaves them out. Use it when you count the war parties of a player.
- `WORTH` in `src/data/creatures.js` says how strong each creature is. Trial battles set these numbers, so that equal strength means an even fight. Measure again when you change combat.
- A connection has two sides. `c.self` is the person, and `c.side` is the burrow that they run now. For a helper, the two differ. Check rights of a person with `self`, and everything about a burrow with `side`.
- `src/realm/guild.js` holds the guilds and the right to build in the burrow of another player. A person without a burrow is a side with `seat: null`.
- `mayBuild` in that file is the only rule for this right, and `link.mayBuild` repeats it for the page. When the right ends, `roles` in `src/realm/core.js` sends the helper home at once.
- Only friends receive the `peers` message with names and places. An attacker must not learn where the defender looks.
- `src/ui/guild.js` holds the guild pages, the names over the map and the glowing marks.
- `src/sim/field.js` makes the ground of a square. The same square always gives the same ground.
- The version in `src/version.js` and in `package.json` must be equal. A server refuses a page with another version, because the two would not stay in step.
- A map is thrown out of step by any change to the simulation. Raise the version when you change `src/sim/`, `src/realm/` or `src/data/`.
- Browsers round `Math.cbrt`, `Math.log2`, `Math.hypot` and similar functions differently. The simulation uses the exact ones in `src/rng.js`, and the lint refuses the others.
- The realm and each burrow are saved at different moments. After a crash, `settle` and `resume` in `src/realm/core.js` make them agree.

- The code and the player use different words. The code says host, realm, band, storm and siege. The player reads war party, world, squad and attack. Keep the words of the code out of all text on the screen.
- `act.js` holds the names of the buttons that change a burrow (`CHANGES`). In the burrow of another player, pages show these buttons disabled.
- Two actions with one name throw an error at the start. Give each action of a page its own name.
- The core opens maps from a small budget for each connection. When the budget is empty, the last request waits in `c.queue` until a map can open.

## The directory and the servers

- `server/directory.mjs` keeps the accounts and the list. `server/main.mjs` runs one world. `server/live.mjs` starts all of them on one machine.
- `server/ticket.mjs` writes and reads tickets. A ticket names one player and one server, lives for a minute, and is good for one use.
- A game server must never see a password, because anybody can run one on a local network.
- `server/beacon.mjs` lets servers and directories find each other with UDP messages. A game server trusts the first directory that it hears.
- `noRoom` and `taken` in `server/main.mjs` are the rule for the 100 places. `holdersOf` in `src/realm/state.js` says who keeps a place while they are away.
- `src/net/directory.js` is the side of the page. `OFFICIAL` in that file is empty until the service has a host.
- `src/ui/online.js` holds the sign-in page, the list and the way into a server.
- `server/renew.mjs` replaces the world of a server, and `server/world.mjs` is the tool that orders it. The order is the file `order.json` in the data folder. The server reads it every second.
- `announce` in `src/realm/core.js` tells the players about the order. `countdown` and `anew` in `src/ui/online.js` show the bar and take the player to the new world.
- There is no pause, no speed and no save in the page. A server never stops, and it keeps every burrow.

## Tests

- `npm test` covers worlds, histories, every recipe, every building, fluids, cave-ins, machines, trade, combat, care, burial, saves and long scripted games.
- `test/land.test.js` covers land: every kind of guard, supplies, prizes, ranks, lodges, forts and old saves.
- `npm run forts` puts a fort on hundreds of squares and attacks it. It prints how often the attackers win, so run it when you change the fort or the guards.
- `test/tales.test.js` covers the five stories. `tell(G)` in `test/tell.js` starts all of them at once for the browser checks.
- `test/castle.test.js` covers the plans, the works and fighting from walls. `setDown` and `rush` in `test/tell.js` raise a building at once.
- `test/field.test.js`, `test/realm.test.js`, `test/guild.test.js` and `test/server.test.js` cover battles, the realm, the guilds and the server. `test/realm-kit.js` has players and a clock for them. `test/live-kit.js` starts a directory with servers, and signs people in.
- `realmHere()` in `test/page.js` puts a realm inside the page, so that a browser check can hurry its clock and change it.
- `npm run war` plays the shared war through real touches. With `-- --server` it plays two people on a server.
- `WITH=firefox,webkit npm run war -- --server` gives each of the two people another browser. First run `npx playwright install firefox webkit`.
- `npm run war -- --guild` plays three people with their own accounts in one burrow, from the invitation link to the end of the right to build.
- `npm run war -- --allies` plays two phones on one account, a friend beside them, and a line that dies in the middle of a battle.
- `npm run player` plays only through taps, and reads only the screen. Its parts are `visit`, `asleep`, `town`, `land`, `build`, `rivals` and `errands`. To run one: `node scripts/player-check.cjs <folder> visit`.
- `npm run hidden` leaves the game for another tab and comes back. It controls Chrome directly, because Playwright keeps every page visible. To hide the page for longer, set `SECS`.
- `npm run desk` plays with a mouse and a keyboard. Its parts are `reach`, `mouse`, `keys` and `war`. `reach` finds each kind of control with the wheel and clicks it, in five sizes of window. To run one: `SIZE=low node scripts/desk-check.cjs <folder> reach`.
- Playwright hides scroll bars and moves rows by itself when it clicks. `desk-check.cjs` shows the bars and moves rows only with the wheel, as a player does. Keep this in new checks.
- `npm run together` and `npm run weather` test play in company and play over bad lines. Give `together` the kinds, the first seed and the number of seeds.
- `npm run renew` gives a running server a new world while two people play on it. Run it when you change the server, the reset tool or the way into a server.
- `test/tales-pages.test.js` opens every page of the world history and looks for holes in the text.
- `npm run crowd` connects 100 real players to one server. Run it when you change `src/realm/core.js` or the server.
- `npm run years`, `soak`, `lands`, `storm`, `together`, `weather`, `squares`, `engines` and `upgrade` are long checks for rare faults. Run them before a release that changes the simulation, the realm or the server.
- `check(G)` in `test/helpers.js` finds leaked reservations, lost items and broken numbers.
- `npm run e2e` plays through real touches on an emulated phone.
- `npm run crypt` compares raids with and without the risen dead. Run it when you change the crypt or the raiders.
- `npm run notices` checks the notices at the left edge in four sizes of screen.
- `npm run audit` presses each kind of control in ten layouts. It reports covered, small or cut-off controls, spilled text, faint text and odd words.
- To audit one size, give its name last: `node scripts/ui-audit.cjs http://localhost:8080/ /tmp/audit tiny`. Add `war` after the size to audit only the shared war. With `ALL=1`, it keeps a picture and the words of every screen, which helps a review of the text.

## Limits

- Nobody has run the service on a public machine or with Docker yet.
- The chat has no tools for moderators.
- The game plays in the WebKit engine on a computer. Nobody has tested it on a real iPhone.
- The scripted player tests balance for about three game years.
- A floor or a roof reaches only a few tiles from its wall or pillar, so wide halls need pillars above the ground too.

## Notices

- A toast goes away by itself. A notice stays until the player opens it or closes it.
- `src/ui/matters.js` decides what is important enough for a notice. It reads the state of the burrow, the guild and the news.
- `EVENTS` in that file matches the text of the news. If you change such a text in `src/sim/`, change the pattern too. `test/notices.test.js` finds a text that is gone.
- `src/ui/notices.js` draws the notices. The browser remembers what the player closed, for each burrow.

## Mouse and keyboard

- `src/ui/desk.js` holds everything for the mouse and the keyboard. It adds the class `mouse` to the page when the device has one, and `style.css` shows scroll bars only with that class.
- A row that moves sideways needs the class `tabs` or `scroll`. The wheel, dragging and the arrow keys then work without more code.
- A page draws itself again after each answer from the server. `rowsAt` in `src/ui/dom.js` keeps the place of each row, and `desk.js` gives the focus back to the same button.
- Call `whenUp(name, draw)` for a drawing that follows an answer from the server. It waits while a button is held, so that no click is lost.
- `data-enter="action"` on a field names the button that Enter presses.
- A control that is not a button needs `tabindex="0"` and `role="button"`.

## How the interface looks

- Two materials carry the design. Parts that lie over the map are peat (class `peat`). Everything the player reads is birch bark (class `bark`).
- `style.css` keeps all colors as variables at the top: one set for peat, one for light bark and one for dark bark. Use the variables, never a fixed color.
- `src/ui/skin.js` paints the textures: bark marks, ruled lines, the torn edge, roots, and turf for each season.
- `src/ui/glyphs.js` holds the button signs as 11 × 11 grids. Use `ic('name')` and not a symbol character, because phones draw symbol characters differently.
- `src/ui/gauge.js` draws the sky glass and the core sample. The core sample shows only what the player has seen.
- `src/ui/scene.js` draws the title. It follows the clock and the month of the device.
- Blue means "you can tap this", dark red means harm, and a filled dark block means "selected".

# Moldwarp

Moldwarp is a colony simulation for phone browsers. Play it at <https://zl90.github.io/moldwarp/>.

Seven settlers dig a burrow under a hill. You mark the work, and they do it when they can agree on it. Moles, mice, otters, hedgehogs, squirrels, voles, badgers and hares live together. Weasels, foxes and rats want what they have.

This is an original game in the colony-simulation genre. The depth of *Dwarf Fortress* and the general spirit of woodland-animal adventure tales inspired it. It is not affiliated with any other game or book. All its code, art, names and text are its own.

## What is in it

- The world generator drifts plates of rock, raises land where they meet, and wears it down with rain. Rivers, winds, rock types and named landmarks follow from that.
- The history simulator plays up to 1,000 years of peoples, rulers, faiths, beasts and relics.
- Battles have generals, tactics, duels, sieges and prisoners. Peoples trade goods, pass laws, make discoveries, catch plagues and rebel.
- Figures have jobs, friends, rivals, old wounds, journeys and oaths of revenge. You can read, search, chart and replay all of it in Legends.
- The settlement site is 96×96 tiles and 32 levels deep, with soils, ores, three cavern layers and an ember sea.
- 48 labors, 154 recipes and 79 buildings cover farming, cooking, brewing, cloth, metal, glass, pottery, books and siege engines.
- You can raise castles, abbeys and towers above the ground. Choose one of 11 plans, or design your own from walls, battlements, arrow slits, roofs and stained glass.
- Archers on a wall shoot at the raiders below, and a portcullis closes the gate.
- A mole has 57 body parts, from the skull and both kidneys to each claw. A wound goes through fur, muscle and bone, and can cut a nerve or an artery.
- Fighters tire, aim, charge, parry, grapple, throw and drop their weapons. Wounds bleed, fester, heal and leave scars.
- Folk have personalities, needs, memories, friends, families, faiths and moods.
- Raids, thieves, beasts, ghosts, caravans, squads, missions, law and offices fill the calendar.
- Feasts have a menu from your own stores, with toasts, songs, a pudding contest and neighbors at the table.
- Three rhymed verses lead to a hero's tomb and a famous blade. Each burrow has its own trail, and you can solve it from the verses alone.
- A named warlord sends letters, asks for tribute, marches with drums, keeps their scars and returns.
- A great bell calls four sworn companies of otters, squirrels, hares and a badger to fight beside you.
- Weavers sew the real history of your burrow into a tapestry, one picture at a time.
- Water and emberflow move, and loose stone falls. Levers, pumps, mills and minecarts work.
- You can switch between pixel art and ASCII at any time.
- In the shared war, everybody plays on one world map. Hosts march over any square of it, and battles run in real time while you give the orders.
- Saves stay in your browser. You can export and import them as files. The game works offline after the first visit.

## Run it

You need Node 22 or later.

    npm ci
    npm start        # http://localhost:8080
    npm run lint
    npm test         # world and simulation tests

The game has no build step and no runtime dependencies. The server for shared realms needs one package, `ws`.

    npm run server   # the game and two shared realms on http://localhost:8787

To play through the touch interface automatically, keep `npm start` running and run `npm run e2e` in a second terminal. This check needs Chrome. In the same way, `npm run audit` opens every screen at ten layouts, from a small phone to a desk, with light and dark pages, and reports layout faults.

`npm run war` plays the shared war alone in Chrome, with a march, a battle and a raid. `npm run war -- --server` starts a server and plays two people against each other. `npm run war -- --guild` plays three people with their own accounts who build in one burrow. `npm run war -- --allies` plays two phones on one account, and a friend who fights beside them. `npm run four` opens one window with four players in it, who fight over one square while you watch. It needs Firefox and WebKit from `npx playwright install firefox webkit`. `npm run load` measures how many burrows one server can carry.

These longer checks look for rare faults. Each one names its arguments at the top of its file.

| Command | What it does |
|---|---|
| `npm run years` | Plays long games alone, with odd orders, and compares each save with the game that made it |
| `npm run soak` | Plays long wars between four players, with lost connections and server crashes |
| `npm run storm` | Sends nonsense to a real server, and kills it at random moments |
| `npm run together` | Plays allies and rivals in the open, under the ground and in castles, and looks for friendly fire |
| `npm run weather` | Plays one burrow and one battle over bad lines: slow, late, cut and dead without a word |
| `npm run squares` | Fights a battle on every square of a world |
| `npm run engines` | Compares the simulation in Node, Chrome, Firefox and WebKit, bit by bit |
| `npm run upgrade` | Opens the saves of older versions after an update, also without a network |

When you push to `main`, GitHub Actions runs the lint and the tests, then deploys to GitHub Pages.

## The shared war

A realm is one world map with many burrows on it. Each player runs a burrow, as in the game alone, and sends squads over the map as hosts. Warlords hold the great towns of the vermin.

- Hosts can cross every square, and each square has its own ground. When enemies meet, they fight there at once, blow by blow.
- You command the bands of your host during the battle. You can hold a line, take a hill, attack one enemy or fall back.
- Land and captured towns send goods home. Score decides who stands first when the last warlord falls.
- In a realm of rivals, players can besiege each other. The assault runs inside the real halls of the defender. Attackers who lose half of their fighters run.
- Players can found a guild. The members of a guild never fight each other, and they hear at once when an enemy comes to one of them.
- The members of a guild can build in one burrow at the same time, each with their own account. The owner decides who can do that.
- A new friend needs only the link or the code of the guild. They can help in a burrow without a burrow of their own.
- Names and colored marks show who is on the map, where they look and what they just marked.
- A host in camp at the burrow of a friend guards its gates. It goes in to help when raiders are already inside.
- A burrow sleeps while its player is away. A besieger must then wait for hours, so nobody loses a war overnight.

You can play a realm alone on your device, with pause and speed. To play with others, somebody must run a server. GitHub Pages serves only files, so it cannot run one. `server/README.md` explains the setup.

## Code map

| Folder | Contents |
| --- | --- |
| `src/data/` | Materials, items, recipes, buildings, creatures, crops, names |
| `src/world/` | Terrain, history, peoples, site survey |
| `src/sim/` | The settlement: folk, jobs, combat, fluids, foes, visitors, law |
| `src/realm/` | The shared world map: marches, sieges, warlords, and the core that runs every burrow and battle |
| `src/net/` | The connection of a player to a realm |
| `server/` | The server: accounts, storage and the clock |
| `src/art/` | Pixel art, drawn in code |
| `src/render/` | Map drawing in tiles and ASCII |
| `src/ui/` | Menus, legends, world map, guide, title scene, textures and signs |
| `fonts/` | Alegreya Sans and Grenze Gotisch, each with its open licence |
| `src/main.js`, `src/store.js` | Input, main loop, saves |
| `test/` | Tests, and a scripted player that builds a settlement |

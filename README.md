# Moldwarp

Moldwarp is a colony simulation for phone browsers that many people play together. Each server holds one world with places for 100 players.

To play alone and without a network, use the [offline edition](https://zl90.github.io/moldwarp-offline/). It has its own repository, [moldwarp-offline](https://github.com/zl90/moldwarp-offline).

The official servers are not open yet, because the service has no host. You can run the whole service on your own network with one command.

Seven settlers dig a burrow under a hill. You mark the work, and they do it when they can agree on it. Moles, mice, otters, hedgehogs, squirrels, voles, badgers and hares live together. Weasels, foxes and rats want what they have.

This is an original game in the colony-simulation genre. The depth of *Dwarf Fortress* and the general spirit of woodland-animal adventure tales inspired it. It is not affiliated with any other game or book. All its code, art, names and text are its own.

## What is in it

- The world generator drifts plates of rock, raises land where they meet, and wears it down with rain. Rivers, winds, rock types and named landmarks follow from that.
- The history simulator plays up to 1,000 years of peoples, rulers, faiths, beasts and relics.
- Battles have generals, tactics, duels, sieges and prisoners. Peoples trade goods, pass laws, make discoveries, catch plagues and rebel.
- Figures have jobs, friends, rivals, old wounds, journeys and oaths of revenge. World history shows it all with pictures: a chapter for each age, and pages for heroes, monsters, relics, wars, peoples and places. You can also search it and replay it on the map.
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
- Captains, monsters and warlords leave good, rare or legendary loot, and a monster can carry a relic that it stole long ago.
- A crypt keeps the dead useful. Moles keep vigils there, learn what the dead knew and light lanterns, and then the dead rise against raiders.
- Weavers sew the real history of your burrow into a tapestry, one picture at a time.
- Water and emberflow move, and loose stone falls. Levers, pumps, mills and minecarts work.
- You can switch between pixel art and ASCII at any time.
- Everybody on a server plays on one world map. Hosts march over any square of it, and battles run in real time while you give the orders.
- The server keeps your burrow. You can come back to it from any device with your name and password.

## Run it

You need Node 22 or later.

    npm ci
    npm start        # the directory and two worlds, on http://localhost:8700
    npm run lint
    npm test

`npm start` also prints an address for other devices in your network. Open it on your phone to play there.

To add another server from the local network, run `npm run server` in a second terminal or on another computer. It appears in the list by itself. `server/README.md` explains the settings and the way to the internet.

The game has no build step. The servers need one package, `ws`.

### Mouse and keyboard

On a computer, the wheel zooms the map. Over a row of buttons, the wheel moves the row. The right button moves the map, and a right click closes a tool. The game explains all keys in How to play, under Mouse and keyboard.

### Checks in the browser

These checks need Chrome. The first three also need `npm run pages` in a second terminal.

| Command | What it does |
|---|---|
| `npm run e2e` | Builds a burrow through touches on an emulated phone |
| `npm run audit` | Opens every screen at ten layouts and reports layout faults |
| `npm run war` | Plays a march, a battle and a raid. With `-- --server`, `-- --guild` or `-- --allies`, several people play on a real server |
| `npm run player` | Plays the war with taps alone: visits, trips home, attacks, claims of land and small errands. It starts its own server |
| `npm run desk` | Plays with a real mouse and a real keyboard in windows of a computer. It starts its own servers |
| `npm run four` | Opens one window with four players who fight over one square. It needs Firefox and WebKit from `npx playwright install firefox webkit` |

These longer checks look for rare faults. Each one names its arguments at the top of its file.

| Command | What it does |
|---|---|
| `npm run renew` | Gives a running server a new world while two people play on it. It starts its own service |
| `npm run crowd` | Connects 100 players to one server, looks at the limit, and measures the load |
| `npm run load` | Measures how many burrows one server can carry |
| `npm run years` | Plays long games of one burrow, with odd orders, and compares each save with the game that made it |
| `npm run soak` | Plays long wars between four players, with lost connections and server crashes |
| `npm run lands` | Plays whole games in which several players build real burrows and claim land, and prints how each country grew |
| `npm run crypt` | Plays crypts on several maps, and prints how long six vigils take and what the risen dead change in a raid |
| `npm run storm` | Sends nonsense and false tickets to a real server and directory, and kills them at random moments |
| `npm run together` | Plays allies and rivals in the open, under the ground and in castles, and looks for friendly fire |
| `npm run weather` | Plays one burrow and one battle over bad lines: slow, late, cut and dead without a word |
| `npm run squares` | Fights a battle on every square of a world |
| `npm run engines` | Compares the simulation in Node, Chrome, Firefox and WebKit, bit by bit |
| `npm run upgrade` | Makes sure that saves of older versions survive the update and open in the offline edition |

When you push to `main`, GitHub Actions runs the lint and the tests, then deploys to GitHub Pages.

## The shared war

Each server runs one world map with many burrows on it. Each player runs a burrow, and sends squads over the map as war parties. Warlords hold the great towns of the vermin.

- The button War map stays at the bottom left of the burrow. It opens the map at once.
- To send squads, tap a place on the map and choose what to do there. One button on the war party brings it home.
- War parties can cross every square, and each square has its own ground. When enemies meet, they fight there at once, blow by blow.
- You command the squads of your war party during the battle. You can hold a line, take a hill, attack one enemy or fall back.
- Every square of land has its own goods, its own danger and its own guards. Some land needs a battle, some needs supplies, and smallholders join you for a gift.
- The first player who claims a square finds treasure there. Landmarks and the lairs of old monsters give special rewards.
- Land gives points, and points give your burrow a higher rank. Each rank brings settlers and room for more land.
- You can build a lodge on your land for more goods, or a fort to protect it. Your squads do the work, so they must camp there until it is finished.
- A fort is a real place with walls, a gate and six guards. Enemies must break the gate. Warlords and rivals can take land that nobody protects.
- Land and captured towns send goods home. Score decides who stands first when the last warlord falls.
- In a world of rivals, players can attack the burrows of each other. The assault runs inside the real halls of the defender. Attackers who lose half of their fighters run.
- Players can found a guild. The members of a guild never fight each other, and they hear at once when an enemy comes to one of them.
- The members of a guild can build in one burrow at the same time, each with their own account. The owner decides who can do that.
- A new friend needs only the link or the code of the guild. They can help in a burrow without a burrow of their own.
- Names and colored marks show who is on the map, where they look and what they just marked.
- Squads can visit the burrow of another player. The visitor walks them around inside, and can look at everything but change nothing. The owner can ask them to leave.
- Visiting squads help the owner when raiders come.
- A burrow sleeps while its player is away. An attacker must then wait for hours, so nobody loses a war overnight.

## Accounts and servers

You sign in once, at the directory. It shows the official servers and the servers on your own network, with the number of players and the delay. One account is good for all of them, and you can have a burrow on each. When a server is full, the players who have a burrow there can still come back.

The official worlds are vast: 384 × 288 squares, about 700 towns and 30 enemy warlords. `npm run world` gives a server a new world, warns the players first, and keeps the old one. `server/README.md` explains it.

## Code map

| Folder | Contents |
| --- | --- |
| `src/data/` | Materials, items, recipes, buildings, creatures, crops, names |
| `src/world/` | Terrain, history, peoples, site survey |
| `src/sim/` | The settlement: folk, jobs, combat, fluids, foes, visitors, law |
| `src/realm/` | The shared world map: marches, sieges, warlords, and the core that runs every burrow and battle |
| `src/net/` | The connection of a player to the directory and to a server |
| `server/` | The directory, the game server and the launcher |
| `src/art/` | Pixel art, drawn in code |
| `src/render/` | Map drawing in tiles and ASCII |
| `src/ui/` | Menus, legends, world map, guide, title scene, textures and signs |
| `fonts/` | Alegreya Sans and Grenze Gotisch, each with its open licence |
| `src/main.js`, `src/store.js` | Input, main loop, storage in the browser |
| `test/` | Tests, and a scripted player that builds a settlement |

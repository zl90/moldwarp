# The live service

The service has two kinds of server.

- The directory keeps the accounts, serves the game page, and shows the list of game servers. It writes a ticket when a player chooses a server.
- A game server runs one world with places for 100 players. It never sees a password. It accepts a ticket once, and then gives the device a pass for 24 hours.

If the directory stops, everybody who plays can continue, and a device whose line broke comes back by itself. New players must wait until the directory runs again.

## Try it on your own network

You need Node 22 or later.

1. Run `npm ci`.
2. Run `npm start`. It starts the directory and two official worlds.
3. Read the line that starts with `directory`. It shows an address such as `http://192.168.1.20:8700`.
4. Open that address on each phone and computer in the same network.
5. Tap Play, type a name and a password, and tap Create account.
6. Choose a server from the list.

To add a server from the local network, open a second terminal, on the same computer or on another one. Then run this command:

    NAME="Kitchen Table" PVP=1 npm run server

The server appears under On your network after a few seconds. When you stop it, it leaves the list.

If no server appears, make sure that the firewall lets Node receive connections. Servers call each other on UDP port 48787. Some guest networks block these calls.

A game server believes the first directory that it hears, and writes it to `directory.json`. To give the server to another directory, stop the server and delete that file.

## The 100 places

- A player with a burrow keeps their place while they are away. A player in a guild without a burrow also keeps it.
- A visitor holds a place while they are connected. If their line breaks, the place waits for 60 seconds.
- When all places are taken, the list shows the server as full, and new players cannot enter.
- On a full server, a new player can take the place of a player who was away for 30 days.

The number is `PLACES` in `server/worlds.mjs`. Run `npm run crowd` before you raise it.

## Put it on the internet

You need a Linux machine that stays on, with Docker, and a domain name that points to the machine. GitHub Pages serves only files, so it cannot run the service.

1. Copy this repository to the machine.
2. Start everything, with your own domain name: `SITE=play.example.org docker compose up -d --build`
3. Open `https://play.example.org`.

The file `compose.yml` starts the directory, two worlds and [Caddy](https://caddyserver.com/). Caddy gets the certificate and passes the requests on.

To let the page on GitHub Pages use your directory, write its address into `OFFICIAL` in `src/net/directory.js` and push. Until then, that page says that the official servers are not open yet.

Nobody has started the compose file on a real machine yet. The checks cover the same servers and paths without Docker.

## The official list

The directory reads the list from `servers.json` in its data folder, or from the variable `SERVERS`. An entry has one of these forms:

    [
      "https://war.example.org",
      ":8787",
      { "address": "/s/war", "inside": "http://war:8787" }
    ]

1. The first form is a server with its own address.
2. The second form is a port on the machine of the directory.
3. The third form is a path of the directory itself. `inside` is the address at which the directory finds the server.

`SERVERS` takes the same JSON, or addresses with commas between them. The directory reads the list when it starts.

A page that uses HTTPS cannot reach a server that uses HTTP. Give every public server a certificate.

## Settings

| Variable | For | Meaning | If you leave it out |
| --- | --- | --- | --- |
| `PORT` | Both | The port | `8700` for the directory, the first free port from `8797` for a server |
| `DATA` | Both | The folder for its files | `data/directory` or `data/server` |
| `LAN` | Both | `0` turns off the search on the local network | On |
| `PROXY` | Both | Set it to `1` behind a proxy, so that limits count each visitor | Not set |
| `SERVERS` | Directory | The official list | `servers.json` |
| `DIRECTORY` | Server | The address of the directory | The first one on the network |
| `WORLD` | Server | `free` or `rivals`, an official world | A new world |
| `NAME`, `ABOUT` | Server | What the list shows | A made-up name |
| `PVP` | Server | `1` lets the players of a new world fight each other | Off |
| `SEED` | Server | The seed of a new world | A random number |
| `SOCKETS` | Server | The most connections from one address | `40` |

If the service faces the internet without a proxy, do not set `PROXY`. A visitor could then hide from the limits.

`npm start` also reads `PORT` and `DATA`. Its worlds use the first free ports from `FIRST`, which is `8787` when absent.

## The world of a server

At the first start, a server writes its choice to `server.json` in its data folder. You can change that file while the server is stopped.

| Rule | Meaning | Usual value |
| --- | --- | --- |
| `pvp` | Players can attack each other | `false` |
| `size` | `pocket`, `small`, `medium`, `large`, `huge` or `vast` | `vast` |
| `years` | Years of history before the first player comes | `200` |
| `cap` | The number of places, 100 at most | `100` |
| `hosts` | The most war parties that a burrow can send out | `3` |
| `warn` | Seconds between a siege and the assault, if the defender plays | `60` |
| `window` | Seconds before the assault, if the defender is away | `28800` |
| `truce` | Seconds of peace between two burrows after a siege | `43200` |
| `stale` | Seconds of absence after which a new player can take the place | `2592000` |
| `shieldDays`, `shieldFolk` | A burrow is safe from players until it has this age and this many folk | `28`, `12` |

You can change every rule except `size` and `years` later. To change those two, give the server a new world.

A vast world has 384 × 288 squares, which is 36 times the land of a small one. It has about 700 towns and 30 enemy warlords.

## Give a server a new world

A reset gives a server a new map, a new history and no burrows. The accounts stay, because the directory holds them. The old world also stays, in the folder `old` inside the data folder of the server.

    npm run world                                             # show the servers and their worlds
    npm run world -- reset free --in 30m --why "A larger map" # new world in 30 minutes
    npm run world -- cancel free                              # stop a planned reset
    npm run world -- restore free 2026-12-27-150000           # bring an old world back

- The servers can keep running. You do not need to restart them.
- Players see a bar that counts down, and your text. When the time is up, their page goes to the new world without a new sign-in.
- The usual warning is 10 minutes. `--in` changes it, and `--now` skips it.
- `all` in place of a name resets every server.
- `--size`, `--years`, `--seed`, `--name` and `--about` change the new world. Without them, the server keeps its size and years.
- If the server is stopped, it makes the new world at its next start.
- If the server stops in the middle of a reset, it completes the reset at its next start.
- A restore also keeps the world that it replaces.
- To free disk space, delete folders from `old`. You cannot bring those worlds back.

With Docker, run the tool inside the container of the server. `docker compose exec free node server/world.mjs` shows the server and its name.

## Care

- To save and stop, press Ctrl-C, or send the usual stop signal. `docker compose stop` does this.
- To back up, stop the service and copy the data folders. The folder of the directory holds the accounts and the key that signs tickets.
- Never run two processes on one data folder. A file named `lock` prevents this.
- To update, get the new code and run the compose command again. The worlds and accounts stay.
- The page, the directory and the game servers must have the same version. The list names a server that has another version, and nobody can enter it.
- `/status` on a game server shows the players and the mean time of a step. If `ms` stays above 60, the machine is too slow for this server.

This version does not read the data of the 3.2.0 server. Accounts and worlds from that server start again.

## How much a full server needs

`npm run crowd` starts a directory and a server, connects 100 players, and lets everybody play for a minute. A step has 100 ms of time. These numbers come from one core of an Apple laptop:

| What | Measured |
| --- | --- |
| Mean time of a step | 32 ms |
| Share of one processor core | 36% |
| Memory | 0.8 GB |
| Traffic to each player | 30 KB a second, after a download of 2 MB for the world |
| After a crash, until all 100 players are back | 2 s |

The burrows in this check are young. `npm run load` measures burrows that are older and busier. A small rented machine is often two to four times slower than this laptop, so run both checks on it.

A burrow sleeps about 20 seconds after its player leaves, and it then costs nothing. Each server uses one core. For more players, add servers to the list.

## What it stores

The directory stores a name, a salted hash of the password, and the name of each player's burrow on each server. It asks for no email address, so it cannot reset a password. To remove an account, stop the directory and delete the entry in `accounts.json`.

A game server stores the name of each player, their burrow, the guilds and the last messages.

Both limit connections, messages and tries for each address. Nobody can moderate the chat, because there are no tools for it yet. Think about that before you open a server to strangers.

On a local network, the page uses HTTP without encryption. Use a password there that you use nowhere else.

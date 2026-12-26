# The Moldwarp server

This server runs shared realms and serves the game itself. One process holds all realms. It needs one processor core, Node 22 or later, and a disk that keeps its files.

GitHub Pages cannot run this server, because GitHub Pages serves only files. You need a machine that stays on.

## Try it on your own machine

1. Run `npm ci`.
2. Run `npm run server`.
3. Open <http://localhost:8787> and choose The shared war.
4. Type a name and a password, and tap Make a new account.

The first start makes two worlds, which takes a few seconds. The server then writes them to the folder `data`.

A phone on the same network can open `http://` and the address of your machine, with the port 8787.

## Put it on the internet

You need a small Linux machine with Docker, and a domain name that points to the machine.

1. Copy this repository to the machine.
2. Build the image: `docker build -t moldwarp .`
3. Start the server: `docker run -d --name moldwarp --restart unless-stopped -p 127.0.0.1:8787:8787 -v moldwarp:/data -e PROXY=1 moldwarp`
4. Install [Caddy](https://caddyserver.com/), which gets certificates and passes requests on.
5. Write this into `/etc/caddy/Caddyfile`, with your own domain name:

       moldwarp.example.org {
           reverse_proxy localhost:8787
       }

6. Reload Caddy: `sudo systemctl reload caddy`
7. Open `https://moldwarp.example.org`.

Players can use that address, or the game on GitHub Pages. On GitHub Pages, they type `moldwarp.example.org` as the server. A link can fill in the address: `https://zl90.github.io/moldwarp/?server=moldwarp.example.org`.

Any other host works too, if it runs a container without a break, keeps a volume and passes WebSockets. Do not run two copies on one volume. Each copy would overwrite the files of the other.

## Settings

| Variable | Meaning | If you leave it out |
| --- | --- | --- |
| `PORT` | The port of the server | `8787` |
| `DATA` | The folder for realms and accounts | `data` in the repository |
| `PROXY` | Set it to `1` behind a proxy such as Caddy, so that limits count each visitor | Not set |

If the server faces the internet directly, do not set `PROXY`. A visitor could then hide from the limits.

## Your own realms

To choose the realms, write `realms.json` into the data folder before the first start. This file has one realm:

    [
      {
        "id": "hills",
        "name": "The Quiet Hills",
        "about": "A small realm for friends.",
        "seed": 1234,
        "rules": { "pvp": true, "size": "small", "years": 100, "cap": 20 }
      }
    ]

| Rule | Meaning | Usual value |
| --- | --- | --- |
| `pvp` | Players can besiege each other | `false` |
| `size` | `pocket`, `small`, `medium` or a larger size of world | `small` |
| `years` | Years of history before the first player comes | `100` |
| `cap` | The most burrows in the realm | `60` |
| `hosts` | The most hosts that a burrow can send out | `3` |
| `warn` | Seconds between a siege and the assault, if the defender plays | `60` |
| `window` | Seconds before the assault, if the defender is away | `28800` |
| `truce` | Seconds of peace between two burrows after a siege | `43200` |
| `stale` | In a full realm, a new player can take the place of a burrow whose player was away for this many seconds | `2592000` |
| `shieldDays`, `shieldFolk` | A burrow is safe from players until it has this age and this many folk | `28`, `12` |

You can change every rule except `size` and `years` later. The server reads the file at each start.

## Care

- To save and stop, send the usual stop signal. `docker stop -t 60 moldwarp` does this.
- To back up, stop the server and copy the data folder.
- To update, get the new code, build the image again and start it. The realms stay.
- The game on a page and the server must have the same version. If they differ, the server tells the player to reload. Update the server soon after you push a new version of the game.
- `/status` shows the version, the players online and the time that each step takes. If `ms` for all realms together stays above 60, the server is nearly full.

## How many players

The load test `npm run load` fills one realm with burrows that are all awake at once. A step has 100 ms of time. These numbers come from one core of an Apple laptop:

| Burrows awake | Folk in them | Mean time of a step | Longest step | Memory |
| --- | --- | --- | --- | --- |
| 50 | 947 | 14 ms | 23 ms | 0.6 GB |
| 100 | 2,395 | 28 ms | 46 ms | 0.9 GB |
| 200 | 5,734 | 55 ms | 105 ms | 1.4 GB |

The test leaves out the cost of sending to browsers. A small rented machine is often two to four times slower than this laptop. Run the test on your own machine before you raise `cap`.

A burrow sleeps about 20 seconds after its player leaves, and it then costs nothing. So the number of players online decides the load, and the number of accounts does not. Friends who build together in one burrow cost as much as one player.

The server uses one core. For more players, run more servers, each with its own realms and its own data folder.

## What it stores

The server stores a name, a salted hash of the password, and the burrows of each player. It also stores the guilds, their codes and their last messages. It asks for no email address, so it cannot reset a password. The person who runs the server can remove an account from `accounts.json` while the server is stopped.

The server limits connections, messages and sign-in tries for each address. It has no tools to moderate the chat. Think about that before you open a realm to strangers.

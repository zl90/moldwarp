// Gives a server a new world, now or later, and brings an old world back. It works while the server runs, and also while it is stopped.
//   npm run world                                   shows every server in the data folder
//   npm run world -- reset free --in 10m            a new world for The Free Burrows in ten minutes. The players see how long is left
//   npm run world -- cancel free                    takes that back
//   npm run world -- restore free 2026-12-27-150000 brings an old world back, with its burrows
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Folder } from './store.mjs';
import { ORDER, badOrder, done, oldWorlds, readOrder, stampOf } from './renew.mjs';

const HELP = `Give a server a new world, or bring an old one back.

  npm run world                          show the servers and their worlds
  npm run world -- reset <server>        make a new world. The old one is kept
  npm run world -- cancel <server>       cancel a planned reset or restore
  npm run world -- restore <server> <old world>

<server> is a name from the list, or all. Options for reset and restore:

  --in 10m         how long the players are warned. Use s, m or h. The usual time is 10m
  --now            without a warning
  --why "text"     a line for the players
  --size vast      pocket, small, medium, large, huge or vast. Without it, the usual size for this server
  --years 200      years of history before the first player comes
  --seed 1234      the seed of the land. Without it, a random one
  --name "text"    a new name for the server

DATA is the folder with the data of the servers. If you do not set it, the tool uses the folder named data in the game folder.`;
const UNIT = { s: 1, m: 60, h: 3600 }, FLAGS = new Set(['in', 'why', 'size', 'years', 'seed', 'name', 'about']);
export function spanOf(t) { const m = /^(\d{1,5})([smh]?)$/.exec(t); return m ? Number(m[1]) * UNIT[m[2] || 'm'] : NaN; }
export function inWords(s) {
  if (s < 90) return `${Math.max(0, Math.round(s))} seconds`;
  return s < 5400 ? `${Math.round(s / 60)} minutes` : `${Math.round(s / 360) / 10} hours`;
}
export function readArgs(l) {
  const o = { words: [], flags: {} };
  for (let k = 0; k < l.length; k++) {
    if (!l[k].startsWith('--')) { o.words.push(l[k]); continue; }
    const f = l[k].slice(2);
    if (f === 'now') { o.flags.in = '0s'; continue; }
    if (!FLAGS.has(f)) throw new Error(`There is no option --${f}.`);
    if (l[k + 1] === undefined) throw new Error(`--${f} needs a value.`);
    o.flags[f] = l[++k];
  }
  return o;
}
async function lives(path) {
  const pid = Number(await readFile(join(path, 'lock'), 'utf8').catch(() => 0));
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
// Every folder with a server.json: the data folder itself, or the folders in it.
export async function servers(root) {
  const l = [];
  for (const n of ['', ...(await readdir(root).catch(() => [])).sort()]) {
    const path = join(root, n);
    if (!(await stat(join(path, 'server.json')).catch(() => null))) continue;
    const home = new Folder(path);
    l.push({ key: n || basename(root), path, home, world: await home.json('server.json', {}), runs: await lives(path), order: await readOrder(home), old: await oldWorlds(path) });
  }
  return l;
}
function show(l) {
  for (const s of l) {
    const { rules = {}, seed, name, id } = s.world;
    console.log(`${s.key.padEnd(12)} ${name} (${id}), ${s.runs ? 'running' : 'stopped'}. A ${rules.size} world with ${rules.years} years of history, seed ${seed}.`);
    if (s.order && s.order.bad) console.log(`${' '.repeat(13)}${ORDER} makes no sense: ${s.order.bad}`);
    else if (s.order) console.log(`${' '.repeat(13)}Planned: ${s.order.do} ${s.order.at > Date.now() && s.runs ? `in ${inWords((s.order.at - Date.now()) / 1000)}` : 'as soon as it runs'}.`);
    for (const n of s.old) console.log(`${' '.repeat(13)}Old world: ${n}`);
  }
  if (!l.length) console.log('There is no server in this data folder yet. Start one first.');
}
export async function command(args, root) {
  const { words: [what = 'list', which, from], flags } = readArgs(args), l = await servers(root);
  if (what === 'help') { console.log(HELP); return; }
  if (what === 'list') { show(l); return; }
  if (!['reset', 'cancel', 'restore'].includes(what)) throw new Error(`There is no command ${what}.\n\n${HELP}`);
  if (!which) throw new Error(`Say which server: ${l.map(s => s.key).join(', ')} or all.`);
  const chosen = which === 'all' ? l : l.filter(s => [s.key, s.world.id, s.world.name].some(n => String(n).toLowerCase() === which.toLowerCase()));
  if (!chosen.length) throw new Error(`There is no server ${which}. These exist: ${l.map(s => s.key).join(', ')}.`);
  if (what === 'restore' && chosen.length > 1) throw new Error('Bring back one world at a time.');
  for (const s of chosen) {
    if (what === 'cancel') { await done(s.home); console.log(s.order ? `${s.world.name} keeps its world.` : `Nothing was planned for ${s.world.name}.`); continue; }
    const wait = spanOf(flags.in || '10m'), at = Date.now() + wait * 1000, num = k => (flags[k] === undefined ? undefined : Number(flags[k]));
    if (!Number.isFinite(wait)) throw new Error('--in needs a time such as 30s, 10m or 2h.');
    if (what === 'restore' && !s.old.includes(from)) throw new Error(s.old.length ? `Say which old world: ${s.old.join(', ')}.` : 'This server has no old worlds yet.');
    const o = JSON.parse(JSON.stringify({ do: what, at, why: flags.why || '', to: stampOf(at), from: what === 'restore' ? from : undefined, seed: num('seed'), size: flags.size, years: num('years'), name: flags.name, about: flags.about })), bad = badOrder(o);
    if (bad) throw new Error(bad);
    await s.home.saveJson(ORDER, o);
    const next = what === 'reset' ? 'gets a new world' : `goes back to the world ${from}`;
    let when = `is stopped. It ${next} when it starts.`;
    if (s.runs) when = wait ? `${next} in ${inWords(wait)}. The players see this now. To stop it: npm run world -- cancel ${s.key}` : `${next} now.`;
    console.log(`${s.world.name} ${when}`);
    console.log(`The present world will be kept as ${o.to}.`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) command(process.argv.slice(2), process.env.DATA || fileURLToPath(new URL('../data', import.meta.url))).catch(e => { console.error(e.message); process.exit(1); });

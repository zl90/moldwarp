// A new world for a server that already runs one. The wish is a file in the data folder, order.json, so that it works on a running
// server, on a stopped one, and after a crash in the middle. The old world is never deleted. It moves to old/<name>, and can come back.
//   { do: 'reset' | 'restore', at: when, why: a line for the players, to: the folder for the old world, from: the world to bring back, seed, size, years, name, about }
import { copyFile, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { join } from 'node:path';
import { SIZES } from '../src/world/dims.js';
import { WORLDS, ownWorld } from './worlds.mjs';

export const ORDER = 'order.json', OLD = 'old';
const KEEP = ['server.json', 'players.json']; // copied, because the running server still needs them
const isWorld = n => /^[a-z0-9_-]+\.gz$/i.test(n);
const there = f => stat(f).then(() => true, () => false);
const two = n => String(n).padStart(2, '0');
export function stampOf(t) { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`; }

// Why an order makes no sense, or ''.
export function badOrder(o) {
  if (!o || typeof o !== 'object' || !['reset', 'restore'].includes(o.do)) return 'It must say reset or restore.';
  if (!Number.isFinite(o.at)) return 'It has no time.';
  if (!/^[\w-]{1,60}$/.test(o.to || '')) return 'It has no folder for the old world.';
  if (o.do === 'restore') return /^[\w-]{1,60}$/.test(o.from || '') ? '' : 'It does not say which old world to bring back.';
  if (o.size !== undefined && !Object.hasOwn(SIZES, o.size)) return `The size must be one of ${Object.keys(SIZES).join(', ')}.`;
  if (o.years !== undefined && !(Number.isInteger(o.years) && o.years >= 1 && o.years <= 1000)) return 'The years must be a whole number from 1 to 1000.';
  return o.seed === undefined || (Number.isInteger(o.seed) && o.seed > 0) ? '' : 'The seed must be a whole number above 0.';
}
export async function readOrder(home) {
  let o;
  try { o = await home.json(ORDER, null); } catch { return { bad: `${ORDER} is not JSON.` }; }
  if (!o) return null;
  const bad = badOrder(o);
  return bad ? { bad } : o;
}
// The worlds that were put away, the newest first.
export async function oldWorlds(path) {
  const l = await readdir(join(path, OLD)).catch(() => []), out = [];
  for (const n of l.sort().reverse()) if (await there(join(path, OLD, n, 'world.gz'))) out.push(n);
  return out;
}
// What the next world is like: what the order says, then what this version of the game has for this server, then what the server had.
export function nextWorld(was, o) {
  const base = WORLDS.find(w => w.id === was.id) || ownWorld(1, { pvp: was.rules.pvp });
  return { ...was, name: o.name || was.name, about: o.about ?? was.about, seed: o.seed || randomInt(1, 1e9), made: Date.now(), rules: { ...was.rules, size: o.size || base.rules.size, years: o.years || base.rules.years } };
}
// Puts the present world away and prepares the next one. Every step can be done twice, so after a crash the same order is carried out again.
export async function carryOut(home, was, o, log = () => {}) {
  if (o.do === 'restore' && !await there(join(home.path, OLD, o.from, 'world.gz'))) throw new Error(`There is no old world named ${o.from}.`);
  try { return await change(home, was, o, log); } catch (e) { await putBack(home, o).catch(x => log(`putting the old world back: ${x.message}`)); throw e; }
}
async function putBack(home, o) {
  const box = join(home.path, OLD, o.to), l = await readdir(box).catch(() => []);
  if (l.includes('world.gz')) for (const n of (await readdir(home.path)).filter(isWorld)) await rm(join(home.path, n)); // what the next world left
  for (const n of l) await rename(join(box, n), join(home.path, n));
}
async function change(home, was, o, log) {
  const box = join(home.path, OLD, o.to), at = n => join(home.path, n);
  await mkdir(box, { recursive: true });
  if (!await there(join(box, 'world.gz'))) { // the world itself goes last, so its presence tells that everything is there
    for (const n of KEEP) if (await there(at(n)) && !await there(join(box, n))) await copyFile(at(n), join(box, n));
    const l = (await readdir(home.path)).filter(isWorld).sort((a, b) => (a === 'world.gz') - (b === 'world.gz') || (a === 'realm.gz') - (b === 'realm.gz'));
    for (const n of l) await rename(at(n), join(box, n));
  } else for (const n of (await readdir(home.path)).filter(isWorld)) await rm(at(n)); // half of the next world, from a start that did not finish
  let next = nextWorld(was, o), sides = {};
  if (o.do === 'restore') {
    const from = join(home.path, OLD, o.from);
    const old = JSON.parse(String(await home.read(join(OLD, o.from, 'server.json')))), folk = await home.json(join(OLD, o.from, 'players.json'), {});
    for (const n of (await readdir(from)).filter(isWorld)) await copyFile(join(from, n), at(n));
    next = { ...old, id: was.id, name: was.name, about: was.about, made: Date.now() };
    sides = Object.fromEntries(Object.entries(folk).map(([id, p]) => [id, p.side]));
  }
  await home.saveJson('server.json', next);
  const folk = await home.json('players.json', {}); // the passes stay good, so nobody has to sign in again
  for (const id in folk) folk[id].side = sides[id] || 0;
  for (const id in sides) if (!folk[id] && sides[id]) folk[id] = { id, side: sides[id], passes: [] };
  await home.saveJson('players.json', folk);
  log(`The old world of ${was.name} is in ${join(OLD, o.to)}.`);
  return next;
}
export const done = home => rm(join(home.path, ORDER), { force: true });

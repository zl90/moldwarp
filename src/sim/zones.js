// Marks and areas the player paints on the map.
import { W, H, L, T, F, MATS, CATS, CROPS, ZONES } from '../data.js';
import { release, setTile, indexZone } from './core.js';
import { cryptName } from './crypt.js';
import { computeLoose } from './jobs.js';

const at = (x, y, z) => x + y * W + z * L;
export function* rect(x0, y0, x1, y1, z) {
  for (let y = Math.max(1, Math.min(y0, y1)); y <= Math.min(H - 2, Math.max(y0, y1)); y++) for (let x = Math.max(1, Math.min(x0, x1)); x <= Math.min(W - 2, Math.max(x0, x1)); x++) yield at(x, y, z);
}
export function designate(G, tool, r, z, depth = 1, prio = 0) {
  let n = 0;
  for (let k = 0; k < depth && z - k >= 1; k++) for (const i of rect(r.x0, r.y0, r.x1, r.y1, z - k)) if (one(G, tool, i, prio)) n++;
  return n;
}
function unmark(G, i) {
  const o = G.desig.get(i);
  if (!o) return false;
  if (o.w) { const u = G.unitById.get(o.w); if (u) release(G, u); }
  return G.desig.delete(i);
}
function one(G, tool, i, prio) {
  const t = G.tile[i], hid = !G.seen[i], m = MATS[G.mat[i]], fl = G.flag[i], rock = hid || (t === T.WALL && m.k !== 'bedrock'), bare = (t === T.FLOOR || t === T.SHRUB || t === T.RAMP) && !G.bAt[i] && G.water[i] < 4 && !(fl & (F.SOURCE | F.ICE));
  const put = k => { const o = G.desig.get(i); if (o && o.t === k) { if (o.p === prio) return false; o.p = prio; return true; } unmark(G, i); G.desig.set(i, { t: k, w: 0, fail: 0, p: prio }); return true; };
  const o = G.desig.get(i);
  switch (tool) {
    case 'cancel': return unmark(G, i);
    case 'dig': return rock && !(o && ['stair', 'ramp', 'pit'].includes(o.t)) && put('dig');
    case 'ramp': return rock && put('ramp');
    case 'stair': return (rock || bare) && put('stair');
    case 'pit': return (rock || bare) && i >= 2 * L && put('pit');
    case 'chop': return !hid && (t === T.TREE || t === T.FUNGUS) && put('chop');
    case 'pick': return !hid && t === T.SHRUB && put('pick');
    case 'smooth': {
      if (hid || ![T.WALL, T.FLOOR].includes(t) || !['stone', 'ore', 'gem', 'fuel'].includes(m.k) || fl & (F.GRASS | F.ENGRAVED)) return false;
      return put(fl & F.SMOOTH ? 'engrave' : 'smooth');
    }
    case 'unmake': return !hid && !!(fl & F.BUILT) && put('unmake');
    case 'dump': case 'forbid': case 'claim': case 'melt': return markItems(G, tool, i, prio);
    default: return false;
  }
}
function markItems(G, tool, i, prio) {
  let n = 0;
  for (const id of G.itemsAt.get(i) || []) {
    const it = G.items.get(id);
    if (tool === 'dump') { it.mark = 'dump'; it.dp = prio; it.forbid = 0; } else if (tool === 'forbid') it.forbid = 1; else if (tool === 'claim') { it.forbid = 0; it.mark = 0; it.melt = 0; } else if (MATS[it.m].k === 'metal' && it.t !== 'bar') it.melt = 1; else continue;
    n++;
  }
  return n > 0;
}
const HOLDS = { stock: 1, farm: 1 };
export const DEFAULT_CATS = c => c !== 'refuse' && c !== 'stone' && c !== 'corpse';
export function zoneTiles(G, type, r, z) {
  const tiles = [];
  for (const i of rect(r.x0, r.y0, r.x1, r.y1, z)) {
    const t = G.tile[i];
    if (!G.seen[i]) continue;
    if (type === 'pond') { if (t === T.AIR && G.tile[i - L] !== T.WALL) tiles.push(i); continue; }
    if (t !== T.FLOOR && t !== T.SHRUB && !(t === T.RAMP && ['pasture', 'burrow', 'hall'].includes(type)) && !(t === T.STAIR && type === 'burrow')) continue;
    if (HOLDS[type] && (G.zAt[i] || (G.bAt[i] && type === 'farm'))) continue;
    if (type === 'farm' && !(MATS[G.mat[i]].k === 'soil' || G.flag[i] & F.MUD)) continue;
    tiles.push(i);
  }
  return tiles;
}
export function addZone(G, type, r, z, opt = {}) {
  const tiles = zoneTiles(G, type, r, z);
  if (!tiles.length) return null;
  if (opt.into) { const zn = G.zones.find(q => q.id === opt.into); if (zn && zn.type === type) { grow(G, zn, tiles); return zn; } }
  const zn = { id: G.nid++, type, tiles: [] };
  if (type === 'stock') { zn.cats = {}; for (const c in CATS) zn.cats[c] = opt.cats ? !!opt.cats[c] : DEFAULT_CATS(c); }
  if (type === 'farm') { zn.crop = G.flag[tiles[0]] & F.OUTSIDE ? 'hedgeberry' : 'gloomcap'; zn.plan = null; }
  if (type === 'burrow' || type === 'temple') zn.n = `${ZONES[type].n} ${G.zones.filter(q => q.type === type).length + 1}`;
  if (type === 'crypt') zn.n = cryptName(G.zones.filter(q => q.type === type).length);
  G.zones.push(zn);
  grow(G, zn, tiles);
  return zn;
}
function grow(G, zn, tiles) {
  const s = new Set(zn.tiles);
  for (const i of tiles) {
    if (s.has(i)) continue;
    s.add(i);
    if (zn.type === 'farm') { if (G.tile[i] === T.SHRUB) setTile(G, i, T.FLOOR); G.farm.set(i, { crop: null, g: 0, w: 0, wait: 0 }); }
  }
  zn.tiles = [...s];
  indexZone(G, zn);
  if (zn.type === 'stock') computeLoose(G);
}
export function shrink(G, r, z) { // rub out zone tiles
  let n = 0;
  const cut = new Set(rect(r.x0, r.y0, r.x1, r.y1, z));
  for (const zn of [...G.zones]) {
    const left = zn.tiles.filter(i => !cut.has(i));
    if (left.length === zn.tiles.length) continue;
    n += zn.tiles.length - left.length;
    for (const i of zn.tiles) if (cut.has(i)) forget(G, zn, i);
    if (!left.length) { delZone(G, zn); continue; }
    zn.tiles = left;
    indexZone(G, zn);
  }
  return n;
}
function forget(G, z, i) { if (HOLDS[z.type]) G.zAt[i] = 0; if (z.type === 'farm') G.farm.delete(i); }
export function delZone(G, z) {
  for (const i of z.tiles) forget(G, z, i);
  G.zones.splice(G.zones.indexOf(z), 1);
  G.zset.delete(z.id);
  for (const u of G.units) { if (u.ward === z.id) u.ward = 0; if (u.pen === z.id) u.pen = 0; }
}
export const cropsFor = (G, z) => { const under = !(G.flag[z.tiles[0]] & F.OUTSIDE); return Object.keys(CROPS).filter(c => !!CROPS[c].under === under); };

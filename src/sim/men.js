// Those who travel between maps. On the world map a fighter is a light record, and on a battlefield a living creature.
import { ITEMS, UNITS, WORTH } from '../data.js';
import { addItem } from './core.js';
import { addUnit } from './units.js';
import { refresh } from './body.js';

const SLOTS = ['weapon', 'shield', 'helm', 'plate', 'mail', 'gaunt', 'greaves', 'tunic', 'trousers', 'cloak', 'hood', 'shoes', 'crutch'];
const KEEP = ['name', 'peo', 'fem', 'col', 'hat', 'lvl', 'numb', 'title', 'sapper', 'lord', 'boss', 'sp', 'pwx', 'desc', 'hero', 'body', 'power', 'beast'];
const round = n => Math.round(n * 100) / 100;

// Something that happened on this map and that the realm must know. The server reads these after each tick.
export function deed(G, d) {
  if (!G.realm) return;
  G.deeds.push({ ...d, q: G.deedN = (G.deedN || 0) + 1, t: G.tick });
  while (!G.field && G.deeds.length && G.tick - G.deeds[0].t > 6000) G.deeds.shift();
}
export const gear = it => {
  const o = { t: it.t, m: it.m };
  for (const k of ['q', 'boon', 'name', 'hero', 'deco', 'rid', 'val', 'desc', 'rare']) if (it[k]) o[k] = it[k];
  if (it.n > 1) o.n = it.n;
  return o;
};
// Write a fighter down. The times of wounds become ages, because each map has its own clock.
export function recordOf(G, u) {
  const r = { uid: u.uid || u.id, k: u.k === 'mole' ? 'host' : u.k, blood: round(u.blood), arms: [] };
  for (const k of KEEP) if (u[k]) r[k] = u[k];
  if (u.at) r.at = { ...u.at };
  r.sk = {};
  for (const s in u.sk) if (u.sk[s] >= 1) r.sk[s] = Math.round(u.sk[s]);
  if (u.wo.length) r.wo = u.wo.map(w => ({ ...w, t: w.t - G.tick }));
  if (u.scars && u.scars.length) r.scars = u.scars.map(s => ({ ...s }));
  for (const s of SLOTS) { const it = G.items.get(u.eq[s]); if (it) r.arms.push([s, gear(it)]); }
  const b = G.items.get(u.eq.quiver);
  if (b) r.bolts = { m: b.m, n: b.n };
  if (u.ammo) r.ammo = u.ammo;
  if (u.host && u.kills) r.kills = u.kills.length;
  return r;
}
// Set a fighter down on this map.
export function enterMan(G, r, i, o = {}) {
  const u = addUnit(G, UNITS[r.k] ? r.k : 'host', i, { name: r.name || UNITS[r.k].n, uid: r.uid, ...o });
  for (const k of KEEP) if (r[k] && k !== 'name') u[k] = r[k];
  if (r.fem !== undefined) u.fem = r.fem;
  if (r.at) u.at = { ...r.at };
  u.sk = { ...r.sk };
  u.blood = r.blood ?? 100;
  u.wo = (r.wo || []).map(w => ({ ...w, t: w.t + G.tick }));
  if (r.scars) u.scars = r.scars.map(s => ({ ...s }));
  for (const [s, it] of r.arms || []) { if (!ITEMS[it.t]) continue; const q = addItem(G, it.t, it.m, -1, { ...it }); q.res = q.held = u.id; u.eq[s] = q.id; }
  if (r.bolts && r.bolts.n > 0) { const q = addItem(G, 'bolt', r.bolts.m, -1, { n: r.bolts.n }); q.res = q.held = u.id; u.eq.quiver = q.id; }
  if (r.ammo) u.ammo = r.ammo;
  refresh(u);
  return u;
}
// Bring what a fighter lived through back into the one who left home.
export function mergeMan(G, u, r) {
  for (const s in r.sk || {}) u.sk[s] = Math.max(u.sk[s] || 0, r.sk[s]);
  u.blood = r.blood ?? u.blood; u.numb = r.numb || 0;
  u.wo = (r.wo || []).map(w => ({ ...w, t: w.t + G.tick }));
  if (r.scars) u.scars = r.scars.map(s => ({ ...s }));
  const b = G.items.get(u.eq.quiver);
  if (b) { if (r.bolts && r.bolts.n > 0) b.n = Math.min(b.n, r.bolts.n); else { G.items.delete(b.id); const s = G.byT.get('bolt'); if (s) s.delete(b); delete u.eq.quiver; } }
  u.out = 0; u.prone = 0; u.hold = null; u.grip = 0; u.trance = 0;
  refresh(u);
}
// How strong a fighter is, as one number. The world map shows it, and warlords count by it.
export function mightOf(r) {
  const d = UNITS[r.k] || UNITS.host, sk = r.sk || {}, best = Math.max(0, ...['sword', 'axe', 'spear', 'maul', 'dagger', 'shot', 'wrestle'].map(k => sk[k] || 0));
  const arms = (r.arms || []).reduce((a, [s]) => a + ({ weapon: 4, mail: 2, plate: 2, helm: 1, shield: 1.5 }[s] || 0), 0);
  return Math.round(((WORTH[r.k] || d.pw) + (r.lvl || 0) * 1.2 + Math.sqrt(best + (sk.fight || 0)) * .22 + arms) * Math.max(.2, (r.blood ?? 100) / 100) * (r.lord ? 2 : 1));
}

// A scripted player: digs a burrow, sets up industry and defends it. Used by the tests and for screenshots.
import { genTerrain, DEFAULTS } from '../src/world/terrain.js';
import { startHistory, stepYear } from '../src/world/history.js';
import { siteInfo, findSites } from '../src/world/site.js';
import { W, L, N, T, TPD, BUILD, MATS } from '../src/data.js';
import * as S from '../src/sim/sim.js';
import * as C from '../src/sim/core.js';
import { kit } from '../src/sim/embark.js';
import { designate, addZone, delZone } from '../src/sim/zones.js';
import { placeBuilding, addOrder, canPlace } from '../src/sim/build.js';
import { newSquad, enlist } from '../src/sim/squads.js';
import { trade, sellable, offerOf, priceOf, answer } from '../src/sim/visitors.js';

export function makeWorld(seed = 5, years = 60, size = 'small') {
  const w = genTerrain(seed, { ...DEFAULTS, size });
  startHistory(w, years);
  while (w.year < years) stepYear(w);
  return w;
}
export function start(seed = 5, k = 'balanced', want = { water: 1, metal: 1 }) {
  const w = makeWorld(seed), hits = findSites(w, want).filter(i => !siteInfo(w, i % w.ww, (i / w.ww) | 0).aquifer), i = hits[(seed * 7) % hits.length];
  return S.newGame(w, siteInfo(w, i % w.ww, (i / w.ww) | 0), kit(k), 'Testdeep');
}
const R = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
export class Bot {
  constructor(G) {
    this.G = G;
    this.x = C.X(G.start); this.y = C.Y(G.start); this.top = C.Z(G.start);
    this.z = this.top - 5;
    if (this.G.site.aquifer) this.z = this.top - 7;
    this.stage = 0;
    this.todo = [];
  }
  dig(a, b, c, d, z = this.z) { designate(this.G, 'dig', R(this.x + a, this.y + b, this.x + c, this.y + d), z); }
  put(type, dx, dy, z = this.z, o = {}) { this.todo.push([type, this.x + dx, this.y + dy, z, o]); }
  zone(type, a, b, c, d, z = this.z, o = {}) { return addZone(this.G, type, R(this.x + a, this.y + b, this.x + c, this.y + d), z, o); }
  shop(type) { return [...this.G.buildings.values()].find(b => b.type === type && b.built); }
  order(shop, r, mode, n) { const b = this.shop(shop); if (!b || b.orders.some(o => o.r === r)) return; addOrder(this.G, b, r, mode, n); }
  begin() {
    const { G, x, y, top } = this;
    const sx = x + 2;
    designate(G, 'stair', R(sx, y, sx + 1, y), top, top - this.z + 1);
    this.dig(1, -1, 4, 1); // landing
    this.dig(5, 0, 26, 1); this.dig(-20, 0, 0, 1); this.dig(2, 2, 3, 16); this.dig(2, -16, 3, -2);
    this.dig(5, 3, 16, 9); this.dig(7, 2, 8, 2); // store
    this.dig(5, -8, 16, -2); this.dig(8, -1, 9, -1); // workshops
    this.dig(-12, -8, -1, -2); this.dig(-6, -1, -5, -1); // hall
    this.dig(-12, 3, -1, 9); this.dig(-6, 2, -5, 2); // more workshops
    for (let k = 0; k < 6; k++) { this.dig(18 + k * 4 - 1, 3, 18 + k * 4, 5); this.dig(18 + k * 4 - 1, 2, 18 + k * 4 - 1, 2); if (18 + k * 4 > 26) this.dig(26, 0, 18 + k * 4, 1); }
    designate(G, 'chop', R(x - 22, y - 22, x + 22, y + 22), top);
    designate(G, 'pick', R(x - 14, y - 14, x + 14, y + 14), top);
    this.zone('stock', -4, 3, 0, 6, top, { cats: { wood: 1, food: 1, drink: 1, seeds: 1, cont: 1, furn: 1, bars: 1, gear: 1, cloth: 1, ore: 1 } });
    this.zone('pasture', -10, -9, -4, -3, top);
    const p = G.zones.find(q => q.type === 'pasture');
    if (p) for (const u of G.units) if (u.tamed && ['sheep', 'goat', 'cow'].includes(u.k)) u.pen = p.id;
    this.farm = 0;
    for (let r = 8; r < 34 && this.farm < 20; r += 2) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
      const f = this.farm < 20 && addZone(G, 'farm', R(x + a, y + b, x + a + 4, y + b + 3), top);
      if (!f) continue;
      if (f.tiles.length > 5) this.farm += f.tiles.length; else delZone(G, f);
    }
    this.put('carpenter', 5, -8); this.put('mason', 9, -8); this.put('still', 13, -8); this.put('kitchen', -12, 3); this.put('farmshop', -8, 3); this.put('crafter', -4, 3);
    this.put('loom', -12, 7); this.put('tailor', -8, 7); this.put('butcher', -4, 7);
    this.put('tinker', 5, -4); this.put('smelter', 9, -4); this.put('smithy', 13, -4);
    this.put('post', 6, 4, top);
    for (let k = 0; k < 4; k++) { this.put('table', -11 + k * 3, -6); this.put('chair', -10 + k * 3, -6); this.put('chair', -11 + k * 3, -5); }
    for (let k = 0; k < 6; k++) this.put('bed', 18 + k * 4, 5);
    for (let k = 0; k < 6; k++) this.put('door', 18 + k * 4 - 1, 2);
    this.put('statue', -7, -8); this.put('coffin', 2, 15); this.put('coffin', 3, 15); this.put('coffin', 2, 13); this.put('coffin', 3, 13); this.put('coffin', 2, 11);
    for (let k = 0; k < 5; k++) this.put('ctrap', 5 + k, k % 2); for (let k = 0; k < 4; k++) this.put('trap', -1 - k, k % 2);
    this.put('dummy', 2, -15); this.put('bed', 2, -12); this.put('bed', 3, -10);
  }
  shaft() { designate(this.G, 'stair', R(this.x + 2, this.y, this.x + 3, this.y), this.top, this.top - this.z + 1); }
  step() { // call once a day
    const { G } = this;
    if (!this.stage) { this.begin(); this.stage = 1; }
    this.todo = this.todo.filter(([t, x, y, z, o]) => {
      const c = canPlace(G, t, x, y, z);
      if (!c.tiles) return true;
      if (BUILD[t].grp === 'Furniture' || ['door', 'dummy'].includes(t)) { const item = BUILD[t].need[0][0]; if (![...C.ofType(G, item)].some(i => !i.res)) return true; }
      return !placeBuilding(G, t, x, y, z, o);
    });
    if (this.stage === 1 && G.walk[this.x + 10 + (this.y + 5) * W + this.z * L]) { this.zone('stock', 5, 3, 16, 9); this.zone('hall', -12, -8, -1, -2); this.zone('tavern', -12, -8, -1, -2); this.zone('hospital', 2, -13, 3, -9); this.zone('barracks', 2, -16, 3, -14); this.zone('tomb', 2, 10, 3, 16); this.stage = 2; }
    this.order('carpenter', 'w_bed', 'keep', 2); this.order('carpenter', 'w_barrel', 'keep', 4); this.order('carpenter', 'w_bin', 'keep', 2); this.order('carpenter', 'w_splint', 'keep', 2); this.order('carpenter', 'w_bucket', 'keep', 2);
    this.order('mason', 's_table', 'keep', 1); this.order('mason', 's_chair', 'keep', 2); this.order('mason', 's_door', 'keep', 1); this.order('mason', 's_coffin', 'keep', 1); this.order('mason', 's_statue', 'keep', 1); this.order('mason', 's_block', 'keep', 8);
    this.order('still', 'b_brew', 'keep', 60); this.order('kitchen', 'k_simple', 'keep', 40); this.order('kitchen', 'k_fine', 'keep', 30); this.order('butcher', 'u_butcher', 'inf', 1);
    this.order('crafter', 'c_stone', 'keep', 30); this.order('crafter', 'c_mug', 'keep', 12); this.order('farmshop', 'h_thresh', 'keep', 6); this.order('farmshop', 'h_spin', 'keep', 6); this.order('loom', 'l_cloth', 'keep', 6); this.order('tailor', 'e_tunic', 'keep', 2); this.order('tailor', 'e_trousers', 'keep', 2);
    this.order('tinker', 't_gear', 'keep', 6); this.order('smelter', 'f_smelt', 'inf', 1); this.order('smithy', 'm_spear', 'keep', 2); this.order('smithy', 'm_helm', 'keep', 2); this.order('smithy', 'm_mail', 'keep', 2); this.order('carpenter', 'w_shield', 'keep', 2); this.order('carpenter', 'w_cage', 'keep', 2); this.order('smelter', 'f_bronze', 'inf', 1);
    const d = C.day(G);
    if (d < 12) this.shaft(); // damp or hot rock stops the diggers, so mark the shaft again
    if (d % 7 === 1) { designate(G, 'chop', R(this.x - 30, this.y - 30, this.x + 30, this.y + 30), this.top); designate(G, 'pick', R(this.x - 24, this.y - 24, this.x + 24, this.y + 24), this.top); }
    if (d === 8) designate(G, 'stair', R(this.x + 2, this.y, this.x + 3, this.y), this.z - 1, 4);
    if (d === 12) for (const z of [this.z - 2, this.z - 4]) designate(G, 'dig', R(this.x - 20, this.y, this.x + 24, this.y), z);
    if (d % 3 === 0 && d > 14) this.veins();
    const men = C.folk(G).filter(u => !u.child);
    if (men.length >= 12 && !G.squads.length) { const s = newSquad(G); s.uni = 'light'; }
    const sq = G.squads[0];
    if (sq && sq.men.length < Math.min(8, Math.floor(men.length / 4))) { const u = men.filter(m => !m.squad && !m.hum).sort((a, b) => (b.sk.fight || 0) - (a.sk.fight || 0))[0]; if (u) enlist(G, u, sq); }
    for (const p of [...G.petitions]) answer(G, p.id, true);
    if (d === 40) this.more();
    if (G.caravan && G.caravan.here && !G.caravan.leaving && !this.dealt) { this.dealt = G.caravan.leave; this.deal(); } else if (!G.caravan) this.dealt = 0;
  }
  more() { const y0 = 7; for (let k = 0; k < 6; k++) { this.dig(18 + k * 4 - 1, 6 + y0 - 6, 18 + k * 4 - 1, 6 + y0 - 6); } for (let k = 0; k < 5; k++) { this.dig(-17 - 0 + 0, 3 + k * 3, -14, 4 + k * 3); this.put('bed', -17, 3 + k * 3); this.put('bed', -14, 4 + k * 3); } this.dig(-15, 2, -15, 17); }
  veins() { const { G } = this; let n = 0; for (let i = L; i < N && n < 25; i++) if (G.seen[i] && G.tile[i] === T.WALL && !G.desig.has(i) && C.Z(i) < this.z + 1 && ['copper ore', 'iron ore', 'tin ore', 'coal', 'garnet', 'amber'].some(m => m === C_MAT(G, i))) { G.desig.set(i, { t: 'dig', w: 0, fail: 0, p: 0 }); n++; } }
  deal() {
    const { G } = this, c = G.caravan, goods = sellable(G).filter(i => ['trinket', 'mug'].includes(i.t));
    const buy = [], sell = [];
    let worth = goods.reduce((a, i) => a + offerOf(G, i), 0) * .8, cost = 0;
    for (const g of c.goods) { const p = priceOf(G, g); if (['bar', 'cloth', 'meal', 'drink', 'log'].includes(g.t) && cost + p < worth) { cost += p; buy.push(g.id); } }
    for (const i of goods) { if (worth <= 0) break; sell.push(i.id); }
    worth = 0;
    this.result = trade(G, sell, buy);
  }
  run(days, each) {
    for (let d = 0; d < days && !this.G.over; d++) { this.step(); for (let k = 0; k < TPD; k++) S.tick(this.G); if (each) each(this.G, d); }
    return this.G;
  }
}
const C_MAT = (G, i) => MATS[G.mat[i]].n;

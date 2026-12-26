// Preparing the journey: seven settlers with skills, and goods bought with points.
import { MATS, ITEMS, baseName } from '../data.js';
export const POINTS = 1250, SKILL_COST = 5;
// key: [item, material, count per unit, cost, extra]
export const GOODS = {
  pick: ['pick', 'copper', 1, 40], axe: ['axe', 'copper', 1, 40], sword: ['sword', 'bronze', 1, 55], spear: ['spear', 'copper', 1, 35], bow: ['bow', 'ash', 1, 35], bolts: ['bolt', 'copper', 25, 20], shield: ['shield', 'oak', 1, 15], helm: ['helm', 'bronze', 1, 30], mail: ['mail', 'hide', 1, 25],
  stout: ['drink', 'gloomcap', 10, 15, { drink: 'gloomcap stout' }], ale: ['drink', 'barrowcorn', 10, 15, { drink: 'barrow ale' }], wine: ['drink', 'hedgeberry', 10, 18, { drink: 'hedgeberry wine' }], meals: ['meal', 'nothing', 10, 25, { dish: 'travel pie' }], cheese: ['cheese', 'cheese', 6, 14], fish: ['fish', 'brook trout', 6, 10],
  gcaps: ['seed', 'gloomcap', 5, 5], bcorn: ['seed', 'barrowcorn', 5, 5], silk: ['seed', 'silkroot', 5, 5], beet: ['seed', 'emberbeet', 5, 6], berry: ['seed', 'hedgeberry', 5, 5], flax: ['seed', 'flax', 5, 5], turnip: ['seed', 'field turnip', 5, 5],
  log: ['log', 'wood', 1, 4], block: ['block', 'granite', 4, 6], gear: ['gear', 'granite', 1, 12], barrel: ['barrel', 'wood', 1, 7], bin: ['bin', 'wood', 1, 7], bucket: ['bucket', 'wood', 1, 5], barrow: ['barrow', 'wood', 1, 14], bag: ['bag', 'linen', 1, 6], cloth: ['cloth', 'linen', 1, 10], thread: ['thread', 'linen', 1, 7], hide: ['hide', 'hide', 1, 8], soap: ['soap', 'soapstuff', 1, 8], splint: ['splint', 'wood', 1, 4],
  coal: ['ore', 'coal', 1, 6], copper: ['bar', 'copper', 1, 10], tin: ['bar', 'tin', 1, 10], iron: ['bar', 'iron', 1, 24], bed: ['bed', 'wood', 1, 14],
};
export const BEASTS = { hen: 10, duck: 12, sheep: 34, goat: 32, pig: 38, cow: 65, hound: 30, kit: 22, beetle: 50 };
const BASE_GOODS = { pick: 2, axe: 1, stout: 4, ale: 2, meals: 3, gcaps: 2, bcorn: 1, silk: 1, log: 8, bucket: 1, barrel: 2, thread: 2, cloth: 2, splint: 1 };
export const KITS = {
  balanced: { goods: { ...BASE_GOODS, berry: 1, block: 2, gear: 2, coal: 2, spear: 1, shield: 1 }, beasts: { hen: 3, sheep: 2, kit: 1 } },
  larder: { goods: { ...BASE_GOODS, stout: 6, ale: 4, wine: 2, meals: 6, cheese: 2, beet: 2, berry: 2, turnip: 1 }, beasts: { hen: 4, goat: 2 } },
  builders: { goods: { ...BASE_GOODS, log: 24, block: 10, gear: 6, bin: 4, barrow: 2, bed: 3, bag: 2 }, beasts: { beetle: 1 } },
  wardens: { goods: { ...BASE_GOODS, sword: 2, spear: 1, bow: 1, bolts: 2, shield: 3, helm: 3, mail: 3, soap: 2 }, beasts: { hound: 3 } },
};
const CREW = [['dig', 5, 'stone', 1], ['dig', 5, 'engrave', 2], ['chop', 3, 'carpentry', 5], ['stone', 5, 'build', 3], ['farm', 5, 'brew', 4], ['cook', 4, 'diagnose', 2, 'surgery', 2], ['mechanic', 2, 'spear', 3, 'fight', 3]];
const FIGHTERS = { 5: ['sword', 4, 'shield', 3, 'cook', 2], 6: ['spear', 4, 'fight', 4, 'mechanic', 1] };
export function kit(k) {
  const crew = CREW.map((c, i) => {
    const l = k === 'wardens' && FIGHTERS[i] ? FIGHTERS[i] : c, sk = {};
    for (let q = 0; q < l.length; q += 2) sk[l[q]] = l[q + 1];
    return { peo: 'mole', sk };
  });
  return { goods: { ...KITS[k].goods }, beasts: { ...KITS[k].beasts }, crew };
}
export function spent(p) {
  let n = 0;
  for (const k in p.goods) n += GOODS[k][3] * p.goods[k];
  for (const k in p.beasts) n += BEASTS[k] * p.beasts[k];
  for (const c of p.crew) for (const s in c.sk) n += SKILL_COST * c.sk[s];
  return n;
}
function plainName([t, m, , , o]) {
  if (o) return o.drink || o.dish;
  if (t === 'fish' || t === 'seed') return baseName({ t }, ITEMS[t], MATS.find(q => q.n === m));
  const d = ITEMS[t];
  return `${d.nomat || m === 'wood' ? '' : `${m} `}${t === 'ore' ? '' : d.n || t}`.trim();
}
export const goodName = k => { const g = GOODS[k]; return g[2] > 1 ? `${plainName(g)} ×${g[2]}` : plainName(g); };

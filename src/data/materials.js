// Materials. h: digging hardness. v: value. edge: how well a blade of it cuts. hard: resistance as armour. wt: weight.
export const MATS = [
  { n: 'nothing', k: 'none', c: '#000000', v: 0 },
  // soils
  { n: 'loam', k: 'soil', c: '#6b4a2e', v: 0, h: .35 }, { n: 'red clay', k: 'soil', c: '#8a4a34', v: 0, h: .4, clay: 1 }, { n: 'peat', k: 'soil', c: '#4a3a2a', v: 0, h: .3 }, { n: 'sand', k: 'soil', c: '#b89f68', v: 0, h: .3, sand: 1 },
  // stones
  { n: 'chalk', k: 'stone', c: '#b9b3a2', v: 1, h: .8, flux: 1 }, { n: 'limestone', k: 'stone', c: '#9c927c', v: 1, h: .9, flux: 1 }, { n: 'slate', k: 'stone', c: '#5b6675', v: 1, h: 1 }, { n: 'sandstone', k: 'stone', c: '#a9764f', v: 1, h: .9 },
  { n: 'granite', k: 'stone', c: '#7d7379', v: 1, h: 1.3, safe: 1 }, { n: 'basalt', k: 'stone', c: '#474a52', v: 1, h: 1.4, safe: 1 }, { n: 'marble', k: 'stone', c: '#cfcbd6', v: 3, h: 1.2, flux: 1 }, { n: 'schist', k: 'stone', c: '#6c7a6a', v: 1, h: 1.1 },
  { n: 'ice', k: 'ice', c: '#b8dcf0', v: 0, h: .5 }, { n: 'emberglass', k: 'stone', c: '#2c2438', v: 4, h: 1.6, safe: 1, edge: 1.7 }, { n: 'rootrock', k: 'bedrock', c: '#2a2430', v: 0, h: 99 },
  // ores
  { n: 'copper ore', k: 'ore', c: '#c0703a', v: 3, h: 1.1, bar: 'copper' }, { n: 'tin ore', k: 'ore', c: '#b8b8a8', v: 3, h: 1.1, bar: 'tin' }, { n: 'zinc ore', k: 'ore', c: '#8c98a0', v: 3, h: 1.1, bar: 'zinc' }, { n: 'lead ore', k: 'ore', c: '#6c7078', v: 3, h: 1, bar: 'lead' },
  { n: 'iron ore', k: 'ore', c: '#a0523c', v: 5, h: 1.3, bar: 'iron' }, { n: 'silver ore', k: 'ore', c: '#d4dce4', v: 8, h: 1.3, bar: 'silver' }, { n: 'gold ore', k: 'ore', c: '#e8c040', v: 15, h: 1.3, bar: 'gold' }, { n: 'heartsilver ore', k: 'ore', c: '#7ff0e0', v: 60, h: 2.4, bar: 'heartsilver' },
  { n: 'coal', k: 'fuel', c: '#26262c', v: 3, h: 1 },
  // gems
  { n: 'garnet', k: 'gem', c: '#c8324a', v: 12, h: 1.2 }, { n: 'amber', k: 'gem', c: '#f0a030', v: 10, h: 1 }, { n: 'moss agate', k: 'gem', c: '#5fae6a', v: 10, h: 1.1 }, { n: 'moonstone', k: 'gem', c: '#c4d8f8', v: 18, h: 1.2 }, { n: 'amethyst', k: 'gem', c: '#a060d8', v: 20, h: 1.3 }, { n: 'fire opal', k: 'gem', c: '#ff7840', v: 35, h: 1.5 }, { n: 'sapphire', k: 'gem', c: '#3c68e0', v: 45, h: 1.6 },
  // woods
  { n: 'oak', k: 'wood', c: '#8a6236', v: 1 }, { n: 'birch', k: 'wood', c: '#c4ad84', v: 1 }, { n: 'pine', k: 'wood', c: '#9a6c40', v: 1 }, { n: 'willow', k: 'wood', c: '#8c8250', v: 1 }, { n: 'ash', k: 'wood', c: '#b09468', v: 1 }, { n: 'ferntree', k: 'wood', c: '#7a5444', v: 1 }, { n: 'lanternstalk', k: 'wood', c: '#6f8fb8', v: 2 }, { n: 'bloodcap', k: 'wood', c: '#a83c4c', v: 3 },
  // metals
  { n: 'copper', k: 'metal', c: '#d07a40', v: 4, edge: 1.1, hard: 1.1, wt: 1.1 }, { n: 'tin', k: 'metal', c: '#c8c8bc', v: 3, edge: .7, hard: .7, wt: .9 }, { n: 'zinc', k: 'metal', c: '#a0b0b8', v: 3, edge: .7, hard: .7, wt: .9 }, { n: 'lead', k: 'metal', c: '#747a88', v: 3, edge: .4, hard: .5, wt: 1.6 },
  { n: 'bronze', k: 'metal', c: '#c89a48', v: 8, edge: 1.4, hard: 1.4, wt: 1.1 }, { n: 'brass', k: 'metal', c: '#e0bc58', v: 9, edge: 1, hard: 1, wt: 1.1 }, { n: 'iron', k: 'metal', c: '#9aa0a8', v: 10, edge: 1.5, hard: 1.5, wt: 1 }, { n: 'steel', k: 'metal', c: '#c8d0dc', v: 25, edge: 2, hard: 2.1, wt: 1 },
  { n: 'silver', k: 'metal', c: '#e4ecf4', v: 15, edge: .8, hard: .8, wt: 1.5 }, { n: 'gold', k: 'metal', c: '#f4cc48', v: 30, edge: .5, hard: .6, wt: 2 }, { n: 'heartsilver', k: 'metal', c: '#90fff0', v: 200, edge: 3.4, hard: 3.4, wt: .3 },
  // crops and what comes from them
  { n: 'gloomcap', k: 'plant', c: '#8d6aa8', v: 2 }, { n: 'barrowcorn', k: 'plant', c: '#d8b858', v: 2 }, { n: 'silkroot', k: 'plant', c: '#dfe4d0', v: 2 }, { n: 'emberbeet', k: 'plant', c: '#c84848', v: 3 }, { n: 'hedgeberry', k: 'plant', c: '#5868c0', v: 2 }, { n: 'dimblewort', k: 'plant', c: '#5a78d8', v: 2 }, { n: 'oilnut', k: 'plant', c: '#a88840', v: 2 }, { n: 'field turnip', k: 'plant', c: '#d8a8c0', v: 2 }, { n: 'marsh rice', k: 'plant', c: '#c8d890', v: 2 }, { n: 'sweet clover', k: 'plant', c: '#78b858', v: 2 }, { n: 'flax', k: 'plant', c: '#90a8e0', v: 2 }, { n: 'mournbell', k: 'plant', c: '#e8e8f0', v: 5 },
  // cloth and beast products
  { n: 'silkroot thread', k: 'cloth', c: '#e0dcc8', v: 3, hard: .25 }, { n: 'linen', k: 'cloth', c: '#c8d0e0', v: 3, hard: .25 }, { n: 'wool', k: 'cloth', c: '#d8d4cc', v: 4, hard: .3 }, { n: 'web silk', k: 'cloth', c: '#d0c8e8', v: 10, hard: .5 },
  { n: 'hide', k: 'leather', c: '#94683c', v: 3, hard: .5 }, { n: 'bone', k: 'bone', c: '#e8e0cc', v: 2, edge: .8, hard: .7, wt: .6 }, { n: 'flesh', k: 'meat', c: '#b85048', v: 2 }, { n: 'brook trout', k: 'meat', c: '#88a8b0', v: 2 }, { n: 'cave eel', k: 'meat', c: '#c8b0c0', v: 4 },
  { n: 'egg', k: 'food', c: '#f0e8d0', v: 2 }, { n: 'milk', k: 'food', c: '#f8f8f0', v: 2 }, { n: 'cheese', k: 'food', c: '#f0d060', v: 6 }, { n: 'honey', k: 'food', c: '#f0b030', v: 6 }, { n: 'flour', k: 'food', c: '#ece0c0', v: 4 }, { n: 'tallow', k: 'food', c: '#f0e8c8', v: 2 }, { n: 'oil', k: 'food', c: '#d8c050', v: 3 },
  // made stuffs
  { n: 'clear glass', k: 'glass', c: '#a8e0d8', v: 5, edge: .9 }, { n: 'crystal glass', k: 'glass', c: '#e0f4ff', v: 12, edge: 1 }, { n: 'earthenware', k: 'ceramic', c: '#c07850', v: 3 }, { n: 'glazed ware', k: 'ceramic', c: '#5898b0', v: 6 }, { n: 'ash heap', k: 'powder', c: '#908c88', v: 1 }, { n: 'dimble dye', k: 'powder', c: '#4868e0', v: 8 }, { n: 'soapstuff', k: 'soap', c: '#d8f0d0', v: 5 }, { n: 'paper', k: 'paper', c: '#f0ead8', v: 4 }, { n: 'plaster', k: 'powder', c: '#e8e4dc', v: 2 },
];
export const M = {};
MATS.forEach((m, i) => { m.id = i; M[m.n] = i; });
export const isWood = m => MATS[m].k === 'wood';

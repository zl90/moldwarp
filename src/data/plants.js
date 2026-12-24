// Crops. under: grows in the dark. days: time to ripen. Uses: drink, mill (flour or dye), thresh (thread), press (oil).
const ALL = [0, 1, 2, 3];
export const CROPS = {
  gloomcap: { under: 1, seasons: ALL, days: 3.5, drink: 'gloomcap stout', eat: 1 }, barrowcorn: { under: 1, seasons: [0, 1, 2], days: 6, drink: 'barrow ale', mill: 'flour' },
  silkroot: { under: 1, seasons: [0, 1, 2], days: 5, thresh: 'silkroot thread' }, emberbeet: { under: 1, seasons: [2, 3], days: 5, drink: 'emberbeet brandy', eat: 1 }, dimblewort: { under: 1, seasons: [0, 1, 2], days: 5, mill: 'dye' }, oilnut: { under: 1, seasons: [1, 2], days: 6, press: 'oil', eat: 1 },
  hedgeberry: { under: 0, seasons: [0, 1, 2], days: 6, drink: 'hedgeberry wine', eat: 1 }, 'field turnip': { under: 0, seasons: [0, 1, 2], days: 5, eat: 1, drink: 'turnip spirit' }, 'marsh rice': { under: 0, seasons: [1, 2], days: 7, mill: 'flour', drink: 'rice beer' }, 'sweet clover': { under: 0, seasons: [0, 1], days: 5, drink: 'clover mead', eat: 1 }, flax: { under: 0, seasons: [0, 1, 2], days: 6, thresh: 'linen' },
  mournbell: { under: 0, seasons: [0], days: 7, drink: 'mournbell cordial', rare: 1 },
};
export const WILD_PLANTS = { over: ['hedgeberry', 'hedgeberry', 'field turnip', 'sweet clover', 'flax', 'marsh rice'], under: ['gloomcap', 'gloomcap', 'silkroot', 'emberbeet', 'dimblewort', 'oilnut'], glad: 'mournbell' };

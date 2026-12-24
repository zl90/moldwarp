// ---- Static game data for Moldwarp. All names, creatures and text are original. ----
export const W = 80, H = 80, D = 20, L = W * H, N = L * D;
export const TPD = 600;            // ticks per day
export const DPS = 7;              // days per season
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// tile types
export const T = { AIR: 0, WALL: 1, FLOOR: 2, RAMP: 3, STAIR: 4, TREE: 5, SHRUB: 6, EMBER: 7, BUILT: 8, FUNGUS: 9 };
// tile flags
export const F = { SOURCE: 1, MUD: 2, SMOOTH: 4, ENGRAVED: 8, GRASS: 16, OUTSIDE: 32, BLOOD: 64 };

export const MATS = [
  { n: 'nothing', k: 'none', c: '#000', v: 0 },
  // soils
  { n: 'loam', k: 'soil', c: '#6b4a2e', v: 0, h: .35 },
  { n: 'red clay', k: 'soil', c: '#8a4a34', v: 0, h: .4 },
  { n: 'peat', k: 'soil', c: '#4a3a2a', v: 0, h: .3 },
  { n: 'sand', k: 'soil', c: '#a88f5c', v: 0, h: .3 },
  // stones
  { n: 'chalk', k: 'stone', c: '#b9b3a2', v: 1, h: .8 },
  { n: 'limestone', k: 'stone', c: '#9c927c', v: 1, h: .9 },
  { n: 'slate', k: 'stone', c: '#5b6675', v: 1, h: 1 },
  { n: 'sandstone', k: 'stone', c: '#a9764f', v: 1, h: .9 },
  { n: 'granite', k: 'stone', c: '#7d7379', v: 1, h: 1.3 },
  { n: 'basalt', k: 'stone', c: '#474a52', v: 1, h: 1.4 },
  { n: 'marble', k: 'stone', c: '#cfcbd6', v: 3, h: 1.2 },
  { n: 'rootrock', k: 'bedrock', c: '#2a2430', v: 0, h: 99 },
  // ores
  { n: 'copper ore', k: 'ore', c: '#c0703a', v: 3, h: 1.1, bar: 'copper' },
  { n: 'tin ore', k: 'ore', c: '#b8b8a8', v: 3, h: 1.1, bar: 'tin' },
  { n: 'iron ore', k: 'ore', c: '#a0523c', v: 5, h: 1.3, bar: 'iron' },
  { n: 'silver ore', k: 'ore', c: '#d4dce4', v: 8, h: 1.3, bar: 'silver' },
  { n: 'gold ore', k: 'ore', c: '#e8c040', v: 15, h: 1.3, bar: 'gold' },
  { n: 'coal', k: 'fuel', c: '#26262c', v: 3, h: 1 },
  { n: 'heartsilver ore', k: 'ore', c: '#7ff0e0', v: 60, h: 2.4, bar: 'heartsilver' },
  // gems
  { n: 'garnet', k: 'gem', c: '#c8324a', v: 12, h: 1.2 },
  { n: 'amber', k: 'gem', c: '#f0a030', v: 10, h: 1 },
  { n: 'moss agate', k: 'gem', c: '#5fae6a', v: 10, h: 1.1 },
  { n: 'moonstone', k: 'gem', c: '#c4d8f8', v: 18, h: 1.2 },
  { n: 'amethyst', k: 'gem', c: '#a060d8', v: 20, h: 1.3 },
  { n: 'fire opal', k: 'gem', c: '#ff7840', v: 35, h: 1.5 },
  // woods
  { n: 'oak', k: 'wood', c: '#8a6236', v: 1 },
  { n: 'birch', k: 'wood', c: '#c4ad84', v: 1 },
  { n: 'pine', k: 'wood', c: '#9a6c40', v: 1 },
  { n: 'willow', k: 'wood', c: '#8c8250', v: 1 },
  { n: 'lanternstalk', k: 'wood', c: '#6f8fb8', v: 2 },
  // metals
  { n: 'copper', k: 'metal', c: '#d07a40', v: 6, dmg: 1.2, arm: 1.2 },
  { n: 'tin', k: 'metal', c: '#c8c8bc', v: 5, dmg: 1, arm: 1 },
  { n: 'bronze', k: 'metal', c: '#c89a48', v: 10, dmg: 1.45, arm: 1.45 },
  { n: 'iron', k: 'metal', c: '#9aa0a8', v: 12, dmg: 1.5, arm: 1.5 },
  { n: 'steel', k: 'metal', c: '#c8d0dc', v: 25, dmg: 1.9, arm: 1.9 },
  { n: 'silver', k: 'metal', c: '#e4ecf4', v: 18, dmg: 1.1, arm: 1 },
  { n: 'gold', k: 'metal', c: '#f4cc48', v: 35, dmg: 1, arm: 1 },
  { n: 'heartsilver', k: 'metal', c: '#90fff0', v: 150, dmg: 3, arm: 3 },
  // organics
  { n: 'gloomcap', k: 'plant', c: '#8d6aa8', v: 2 },
  { n: 'barrowcorn', k: 'plant', c: '#d8b858', v: 2 },
  { n: 'silkroot', k: 'plant', c: '#dfe4d0', v: 2 },
  { n: 'emberbeet', k: 'plant', c: '#c84848', v: 3 },
  { n: 'hedgeberry', k: 'plant', c: '#5868c0', v: 2 },
  { n: 'silk', k: 'cloth', c: '#e0dcc8', v: 4 },
  { n: 'hide', k: 'leather', c: '#94683c', v: 4 },
  { n: 'bone', k: 'bone', c: '#e8e0cc', v: 2 },
  { n: 'flesh', k: 'meat', c: '#b85048', v: 2 },
  { n: 'brook trout', k: 'meat', c: '#88a8b0', v: 2 },
];
export const M = {}; MATS.forEach((m, i) => { m.id = i; M[m.n] = i; });

// items: cat = stockpile category
export const CATS = {
  stone: 'Stone', wood: 'Wood', ore: 'Ore, bars & fuel', gems: 'Gems', food: 'Food & seeds', drink: 'Drink & barrels',
  furn: 'Furniture', goods: 'Crafts & cloth', gear: 'Arms & armour', refuse: 'Refuse',
};
export const ITEMS = {
  boulder: { n: 'boulder', cat: 'stone', g: '•', v: 1 },
  block: { n: 'block', cat: 'stone', g: '▪', v: 2 },
  log: { n: 'log', cat: 'wood', g: '=', v: 2 },
  ore: { n: '', cat: 'ore', g: '*', v: 1 },
  bar: { n: 'bar', cat: 'ore', g: '≡', v: 2 },
  charcoal: { n: 'charcoal', cat: 'ore', g: '*', v: 3, nomat: 1 },
  gem: { n: 'rough', pre: 1, cat: 'gems', g: '◊', v: 1 },
  cutgem: { n: 'cut', pre: 1, cat: 'gems', g: '♦', v: 3 },
  crop: { n: '', cat: 'food', g: '%', v: 1, eat: 'raw' },
  seed: { n: 'spores', cat: 'food', g: ':', v: .5 },
  meat: { n: 'meat', cat: 'food', g: '%', v: 2, eat: 'raw', nomat: 1 },
  fish: { n: 'brook trout', cat: 'food', g: 'α', v: 2, eat: 'raw', nomat: 1 },
  meal: { n: 'hot meal', cat: 'food', g: '%', v: 6, eat: 'meal', nomat: 1 },
  drink: { n: '', cat: 'drink', g: '~', v: 3 },
  barrel: { n: 'barrel', cat: 'drink', g: 'o', v: 4 },
  bed: { n: 'bed', cat: 'furn', g: 'Θ', v: 10 },
  table: { n: 'table', cat: 'furn', g: '╤', v: 10 },
  chair: { n: 'stool', cat: 'furn', g: '╥', v: 8 },
  door: { n: 'door', cat: 'furn', g: '+', v: 8 },
  statue: { n: 'statue', cat: 'furn', g: 'Ω', v: 25 },
  coffin: { n: 'coffin', cat: 'furn', g: '▭', v: 10 },
  chest: { n: 'chest', cat: 'furn', g: '⌂', v: 10 },
  gate: { n: 'gate', cat: 'furn', g: '#', v: 15 },
  gear: { n: 'cogset', cat: 'furn', g: '¤', v: 12 },
  dummy: { n: 'training post', cat: 'furn', g: 'I', v: 10 },
  lantern: { n: 'lantern', cat: 'furn', g: '¡', v: 14 },
  trinket: { n: 'trinket', cat: 'goods', g: '"', v: 9 },
  cloth: { n: 'cloth', cat: 'goods', g: '≈', v: 3 },
  hide: { n: 'hide', cat: 'goods', g: '[', v: 3, nomat: 1 },
  tunic: { n: 'waistcoat', cat: 'goods', g: '[', v: 12, wear: 'tunic' },
  spear: { n: 'spear', cat: 'gear', g: '/', v: 14, wear: 'weapon', dmg: 7, verb: ['stabs', 'skewers', 'jabs'] },
  maul: { n: 'maul', cat: 'gear', g: '\\', v: 14, wear: 'weapon', dmg: 8, verb: ['bashes', 'pounds', 'clobbers'] },
  shield: { n: 'shield', cat: 'gear', g: ')', v: 12, wear: 'shield', arm: 2 },
  helm: { n: 'helm', cat: 'gear', g: '^', v: 12, wear: 'helm', arm: 2 },
  mail: { n: 'mail coat', cat: 'gear', g: ']', v: 22, wear: 'mail', arm: 4 },
  bone: { n: 'bones', cat: 'refuse', g: '⌐', v: 1, nomat: 1 },
  corpse: { n: 'remains', cat: 'refuse', g: '‡', v: 0, nomat: 1 },
  relic: { n: 'relic', cat: 'goods', g: '✶', v: 400 },
};

export const LABORS = {
  dig: 'Digging', chop: 'Woodcutting', haul: 'Hauling', build: 'Building', carpentry: 'Carpentry', stone: 'Stonecutting',
  engrave: 'Smoothing & engraving', craft: 'Crafting', farm: 'Farming', gather: 'Foraging', brew: 'Brewing', cook: 'Cooking & butchery',
  smelt: 'Smelting', smith: 'Smithing', weave: 'Weaving', fish: 'Fishing', hunt: 'Hunting', heal: 'Healing',
};
export const SKILLS = { ...LABORS, fight: 'Fighting', dodge: 'Dodging', social: 'Gossip' };
export const RANKS = ['Green', 'Novice', 'Handy', 'Able', 'Skilled', 'Seasoned', 'Expert', 'Master', 'Grand Master', 'Fabled'];
export const QUAL = ['', 'neat', 'fine', 'splendid', 'exquisite', 'masterful'];
export const QMUL = [1, 1.5, 2, 3, 5, 10];

// need: [itemType | 'fuel' | 'rock', matKind?|null, count, matName?]
export const RECIPES = {
  w_bed: { n: 'Bed', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'bed', t: 90 },
  w_barrel: { n: 'Barrel', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'barrel', t: 60 },
  w_table: { n: 'Table', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'table', t: 80 },
  w_chair: { n: 'Stool', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'chair', t: 70 },
  w_door: { n: 'Door', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'door', t: 70 },
  w_chest: { n: 'Chest', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'chest', t: 70 },
  w_coffin: { n: 'Coffin', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'coffin', t: 70 },
  w_dummy: { n: 'Training post', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'dummy', t: 70 },
  w_spear: { n: 'Wooden spear', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'spear', t: 70 },
  w_shield: { n: 'Wooden shield', shop: 'carpenter', lab: 'carpentry', need: [['log']], out: 'shield', t: 70 },
  s_block: { n: 'Blocks (x4)', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'block', qty: 4, t: 60 },
  s_door: { n: 'Door', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'door', t: 80 },
  s_table: { n: 'Table', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'table', t: 90 },
  s_chair: { n: 'Stool', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'chair', t: 80 },
  s_statue: { n: 'Statue', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'statue', t: 140 },
  s_coffin: { n: 'Coffin', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'coffin', t: 90 },
  s_gate: { n: 'Gate', shop: 'mason', lab: 'stone', need: [['boulder'], ['boulder']], out: 'gate', t: 120 },
  s_gear: { n: 'Cogset', shop: 'mason', lab: 'stone', need: [['boulder']], out: 'gear', t: 100 },
  c_stone: { n: 'Stone trinkets (x3)', shop: 'crafter', lab: 'craft', need: [['boulder']], out: 'trinket', qty: 3, t: 90 },
  c_wood: { n: 'Wooden trinkets (x3)', shop: 'crafter', lab: 'craft', need: [['log']], out: 'trinket', qty: 3, t: 80 },
  c_bone: { n: 'Bone charms (x2)', shop: 'crafter', lab: 'craft', need: [['bone']], out: 'trinket', mat: 'bone', qty: 2, t: 80 },
  c_gem: { n: 'Cut gem', shop: 'crafter', lab: 'craft', need: [['gem']], out: 'cutgem', t: 90 },
  c_lantern: { n: 'Glow lantern', shop: 'crafter', lab: 'craft', need: [['rock'], ['crop', null, 'gloomcap']], out: 'lantern', t: 90 },
  b_brew: { n: 'Brew drink (needs barrel)', shop: 'still', lab: 'brew', need: [['brewable'], ['barrel']], out: 'drink', t: 80 },
  k_meal: { n: 'Cook meal (2 ingredients)', shop: 'kitchen', lab: 'cook', need: [['cookable'], ['cookable']], out: 'meal', t: 70 },
  k_butcher: { n: 'Butcher carcass', shop: 'kitchen', lab: 'cook', need: [['carcass']], out: 'meat', t: 80 },
  f_char: { n: 'Charcoal (x2)', shop: 'smelter', lab: 'smelt', need: [['log']], out: 'charcoal', qty: 2, t: 70 },
  f_smelt: { n: 'Smelt any ore', shop: 'smelter', lab: 'smelt', need: [['ore'], ['fuel']], out: 'bar', qty: 2, t: 90 },
  f_bronze: { n: 'Bronze (copper + tin)', shop: 'smelter', lab: 'smelt', need: [['bar', null, 'copper'], ['bar', null, 'tin'], ['fuel']], out: 'bar', mat: 'bronze', qty: 2, t: 100 },
  f_steel: { n: 'Steel (iron + 2 fuel)', shop: 'smelter', lab: 'smelt', need: [['bar', null, 'iron'], ['fuel'], ['fuel']], out: 'bar', mat: 'steel', t: 130 },
  m_spear: { n: 'Metal spear', shop: 'smithy', lab: 'smith', need: [['bar'], ['fuel']], out: 'spear', t: 120 },
  m_maul: { n: 'Metal maul', shop: 'smithy', lab: 'smith', need: [['bar'], ['fuel']], out: 'maul', t: 120 },
  m_helm: { n: 'Helm', shop: 'smithy', lab: 'smith', need: [['bar'], ['fuel']], out: 'helm', t: 110 },
  m_mail: { n: 'Mail coat', shop: 'smithy', lab: 'smith', need: [['bar'], ['bar'], ['fuel']], out: 'mail', t: 160 },
  m_shield: { n: 'Metal shield', shop: 'smithy', lab: 'smith', need: [['bar'], ['fuel']], out: 'shield', t: 110 },
  m_trinket: { n: 'Metal trinkets (x3)', shop: 'smithy', lab: 'smith', need: [['bar'], ['fuel']], out: 'trinket', qty: 3, t: 100 },
  m_statue: { n: 'Metal statue', shop: 'smithy', lab: 'smith', need: [['bar'], ['bar'], ['fuel']], out: 'statue', t: 180 },
  l_cloth: { n: 'Weave cloth', shop: 'loom', lab: 'weave', need: [['crop', null, 'silkroot']], out: 'cloth', mat: 'silk', t: 70 },
  l_tunic: { n: 'Silk waistcoat', shop: 'loom', lab: 'weave', need: [['cloth']], out: 'tunic', t: 90 },
  l_leather: { n: 'Leather waistcoat', shop: 'loom', lab: 'weave', need: [['hide']], out: 'tunic', mat: 'hide', t: 90 },
};

// buildings. need: items consumed. blocks: walk state
export const BUILD = {
  carpenter: { n: "Carpenter's bench", g: 'C', w: 3, h: 3, need: [['any']], shop: 1, grp: 'Workshops', d: 'Beds, barrels, doors and wooden arms from logs.' },
  mason: { n: "Stonecutter's yard", g: 'S', w: 3, h: 3, need: [['any']], shop: 1, grp: 'Workshops', d: 'Blocks, furniture, gates and cogsets from boulders.' },
  crafter: { n: "Tinker's table", g: 'T', w: 3, h: 3, need: [['any']], shop: 1, grp: 'Workshops', d: 'Trinkets to trade, cut gems, lanterns.' },
  still: { n: 'Stillhouse', g: 'B', w: 3, h: 3, need: [['any']], shop: 1, grp: 'Workshops', d: 'Brews crops and berries. Moles sulk without a proper drink.' },
  kitchen: { n: 'Kitchen', g: 'K', w: 3, h: 3, need: [['any']], shop: 1, grp: 'Workshops', d: 'Hot meals and butchery.' },
  loom: { n: "Weaver's nook", g: 'W', w: 3, h: 3, need: [['any']], shop: 1, grp: 'Workshops', d: 'Cloth and waistcoats from silkroot and hide.' },
  smelter: { n: 'Smelter', g: 'F', w: 3, h: 3, need: [['rock']], shop: 1, grp: 'Workshops', d: 'Charcoal, metal bars and alloys. Needs no fuel within 4 tiles of emberflow.' },
  smithy: { n: 'Smithy', g: 'A', w: 3, h: 3, need: [['rock'], ['rock']], shop: 1, grp: 'Workshops', d: 'Weapons, armour and metal finery.' },
  post: { n: 'Trading post', g: 'P', w: 3, h: 3, need: [['any'], ['any']], grp: 'Workshops', d: 'Caravans stop here each season but winter.' },
  bed: { n: 'Bed', g: 'Θ', w: 1, h: 1, need: [['bed']], grp: 'Furniture', d: 'Moles claim their own. Walls around it make a bedroom.' },
  table: { n: 'Table', g: '╤', w: 1, h: 1, need: [['table']], grp: 'Furniture', d: 'Put stools next to it for a dining hall.' },
  chair: { n: 'Stool', g: '╥', w: 1, h: 1, need: [['chair']], grp: 'Furniture', d: 'Moles eat here when it is beside a table.' },
  chest: { n: 'Chest', g: '⌂', w: 1, h: 1, need: [['chest']], grp: 'Furniture', d: 'Adds value to a room.' },
  statue: { n: 'Statue', g: 'Ω', w: 1, h: 1, need: [['statue']], grp: 'Furniture', d: 'Handsome. Lifts the spirits of passers-by.' },
  lantern: { n: 'Lantern', g: '¡', w: 1, h: 1, need: [['lantern']], grp: 'Furniture', d: 'A soft glow that adds value to a room.' },
  coffin: { n: 'Coffin', g: '▭', w: 1, h: 1, need: [['coffin']], grp: 'Furniture', d: 'Lay the dead to rest, or the living will fret.' },
  door: { n: 'Door', g: '+', w: 1, h: 1, need: [['door']], grp: 'Defence', d: 'Can be locked. Raiders will batter it.' },
  gate: { n: 'Gate', g: '#', w: 1, h: 1, need: [['gate'], ['gear']], grp: 'Defence', d: 'Unbreakable and watertight. Opened and shut by a lever.' },
  lever: { n: 'Lever', g: 'ò', w: 1, h: 1, need: [['gear']], grp: 'Defence', d: 'Works every gate on the same colour channel.' },
  trap: { n: 'Deadfall trap', g: '^', w: 1, h: 1, need: [['gear'], ['boulder']], grp: 'Defence', d: 'Drops a boulder on intruders. Must be reloaded.' },
  dummy: { n: 'Training post', g: 'I', w: 1, h: 1, need: [['dummy']], grp: 'Defence', d: 'Off-duty wardens practise here.' },
  wall: { n: 'Wall', g: '▓', w: 1, h: 1, need: [['any']], cons: 1, grp: 'Structures', d: 'A solid built wall.' },
  floor: { n: 'Floor / bridge', g: '.', w: 1, h: 1, need: [['any']], cons: 1, grp: 'Structures', d: 'Floors over open space or water below.' },
  stair: { n: 'Climbing shaft', g: 'X', w: 1, h: 1, need: [['any']], cons: 1, grp: 'Structures', d: 'Links to shafts directly above and below.' },
};

export const CROPS = {
  gloomcap: { under: 1, seasons: [0, 1, 2, 3], days: 3.5, drink: 'gloomcap stout' },
  barrowcorn: { under: 1, seasons: [0, 1, 2], days: 6, drink: 'barrow ale' },
  silkroot: { under: 1, seasons: [0, 1, 2], days: 5 },
  emberbeet: { under: 1, seasons: [2, 3], days: 5, drink: 'emberbeet brandy' },
  hedgeberry: { under: 0, seasons: [0, 1, 2], days: 6, drink: 'hedgeberry wine' },
};

export const PARTS = ['head', 'snout', 'chest', 'belly', 'left forepaw', 'right forepaw', 'left hindpaw', 'right hindpaw'];
export const UNITS = {
  mole: { n: 'mole', g: 'm', c: '#e8c89a', hp: 40, spd: 3, dmg: 4, verb: ['claws', 'scratches', 'headbutts'] },
  // wildlife
  rabbit: { n: 'rabbit', g: 'r', c: '#b09878', hp: 10, spd: 3, dmg: 1, wild: 1, prey: 1, meat: 1, verb: ['kicks'] },
  deer: { n: 'roe deer', g: 'd', c: '#b07840', hp: 35, spd: 3, dmg: 4, wild: 1, prey: 1, meat: 4, verb: ['kicks', 'butts'] },
  pheasant: { n: 'pheasant', g: 'p', c: '#c86838', hp: 8, spd: 3, dmg: 1, wild: 1, prey: 1, meat: 1, verb: ['pecks'] },
  fox: { n: 'fox', g: 'f', c: '#e07830', hp: 28, spd: 3, dmg: 6, wild: 1, pred: 1, meat: 2, verb: ['bites', 'nips'] },
  boar: { n: 'wild boar', g: 'b', c: '#6a5040', hp: 55, spd: 4, dmg: 8, wild: 1, meat: 5, verb: ['gores', 'tramples'] },
  // cavern life
  blindnewt: { n: 'blind newt', g: 'n', c: '#e8c0c8', hp: 12, spd: 5, dmg: 2, wild: 1, cave: 1, prey: 1, meat: 1, verb: ['nibbles'] },
  cavecrab: { n: 'lantern crab', g: 'c', c: '#70b0e0', hp: 40, spd: 6, dmg: 7, wild: 1, cave: 1, arm: 2, meat: 2, verb: ['pinches', 'crushes'] },
  gloomspider: { n: 'gloom spider', g: 's', c: '#9060b0', hp: 45, spd: 3, dmg: 10, cave: 1, hostile: 1, meat: 0, verb: ['bites', 'rakes'] },
  // foes
  magpie: { n: 'magpie thief', g: 'v', c: '#a8c0e8', hp: 14, spd: 2, dmg: 2, hostile: 1, thief: 1, verb: ['pecks'] },
  weasel: { n: 'weasel raider', g: 'w', c: '#d8803c', hp: 38, spd: 4, dmg: 7, hostile: 1, raider: 1, verb: ['slashes', 'bites', 'stabs'] },
  stoat: { n: 'stoat captain', g: 'W', c: '#f0e8d8', hp: 70, spd: 4, dmg: 11, arm: 3, hostile: 1, raider: 1, verb: ['cleaves', 'slashes'] },
  badger: { n: 'badger brute', g: 'B', c: '#d0d0d0', hp: 130, spd: 6, dmg: 17, arm: 3, hostile: 1, raider: 1, verb: ['mauls', 'crushes'] },
  dread: { n: 'dread', g: 'D', c: '#ff5070', hp: 260, spd: 4, dmg: 20, arm: 5, hostile: 1, boss: 1, verb: ['lashes', 'crushes', 'rends'] },
  unlit: { n: 'unlit one', g: 'U', c: '#8040ff', hp: 90, spd: 3, dmg: 15, arm: 3, hostile: 1, boss: 1, verb: ['chills', 'rends', 'engulfs'] },
  // visitors
  trader: { n: 'trader', g: 'h', c: '#d8b080', hp: 60, spd: 5, dmg: 6, friend: 1, verb: ['jabs'] },
};

export const NAMES = ['Burrel', 'Tansy', 'Hobb', 'Mirkin', 'Pip', 'Sorrel', 'Fennick', 'Umber', 'Thistle', 'Bramble', 'Wort', 'Tuppence', 'Moss', 'Quillon', 'Cobb', 'Nettle', 'Dapple', 'Rusk', 'Odger', 'Marl', 'Bettony', 'Clod', 'Figgin', 'Hazel', 'Juniper', 'Lob', 'Murgatroyd', 'Nub', 'Oswin', 'Parsnip', 'Rowan', 'Scuttle', 'Tolly', 'Yarrow', 'Wim', 'Barley', 'Dock', 'Ember', 'Fern', 'Gorse', 'Tuffet', 'Pudge', 'Sedge', 'Teasel', 'Bracken', 'Comfrey', 'Dibble', 'Elder', 'Grizzle', 'Mallow'];
export const SUR1 = ['Deep', 'Soft', 'Root', 'Dusk', 'Stone', 'Velvet', 'Candle', 'Mud', 'Long', 'Black', 'Copper', 'Under', 'Pebble', 'Worm', 'Bright', 'Blind', 'Broad', 'Quick'];
export const SUR2 = ['claw', 'paw', 'snout', 'delver', 'burrow', 'whisker', 'tunnel', 'shovel', 'barrow', 'digger', 'coat', 'hollow', 'heap', 'scratcher'];
export const PL1 = ['Tallow', 'Hollow', 'Umber', 'Thimble', 'Grub', 'Lantern', 'Barrow', 'Mossy', 'Copper', 'Whisker', 'Dusk', 'Bramble', 'Velvet', 'Kettle', 'Marrow', 'Candle'];
export const PL2 = ['deep', 'warren', 'hill', 'delve', 'mound', 'hold', 'burrow', 'under', 'root', 'gate', 'heath', 'down'];
export const TRAITS = [
  ['cheerful', 8], ['gloomy', -8], ['brave', 0], ['skittish', 0], ['hard-working', 0], ['idle', 0], ['fond of statues', 0], ['a slow eater', 0], ['fussy about bedding', -2], ['easily pleased', 5], ['a loud snorer', 0], ['suspicious of toads', 0], ['proud of their claws', 2], ['sentimental about pebbles', 2],
];
export const BIOMES = {
  forest: { n: 'Oakwood', c: '#3f7a3a', g: '♣', tree: .13, shrub: .05, wood: 'oak', soil: 3, sm: 'loam', grass: '#4c7d3a', danger: 'Moderate' },
  birch: { n: 'Birch downs', c: '#7fa650', g: '"', tree: .06, shrub: .06, wood: 'birch', soil: 3, sm: 'loam', grass: '#6d9446', danger: 'Low' },
  pine: { n: 'Pine highland', c: '#2c5f4c', g: '↑', tree: .12, shrub: .03, wood: 'pine', soil: 2, sm: 'loam', grass: '#46704a', danger: 'Moderate', hilly: 1 },
  marsh: { n: 'Willow marsh', c: '#587050', g: '≈', tree: .07, shrub: .1, wood: 'willow', soil: 4, sm: 'peat', grass: '#5c7440', danger: 'Moderate', wet: 1 },
  moor: { n: 'Heather moor', c: '#83647c', g: '~', tree: .015, shrub: .09, wood: 'birch', soil: 2, sm: 'peat', grass: '#7a6a5c', danger: 'High' },
  dunes: { n: 'Clay barrens', c: '#b08850', g: '.', tree: .01, shrub: .02, wood: 'pine', soil: 4, sm: 'red clay', grass: '#a08850', danger: 'High' },
  grass: { n: 'Windy grassland', c: '#8fae58', g: ',', tree: .02, shrub: .07, wood: 'birch', soil: 4, sm: 'loam', grass: '#7fa04c', danger: 'Low' },
  tundra: { n: 'Frost tundra', c: '#c4ced4', g: '_', tree: .008, shrub: .02, wood: 'pine', soil: 2, sm: 'peat', grass: '#b4c0c4', danger: 'High' },
  mountain: { n: 'Mountain', c: '#8a8a94', g: '▲', no: 1 },
  lake: { n: 'Lake', c: '#3a6c98', g: '≈', no: 1 },
  sea: { n: 'Cold sea', c: '#28486c', g: '≈', no: 1 },
};
export const LOADOUTS = {
  balanced: { n: 'Balanced', d: 'A bit of everything. Best for a first burrow.', items: { drink: 6, meal: 4, seed: 12, log: 6, barrel: 3, bed: 1, spear: 1, cloth: 1 } },
  larder: { n: 'Full larder', d: 'Plenty to eat and drink, few tools.', items: { drink: 11, meal: 8, seed: 20, log: 3, barrel: 3 } },
  builders: { n: 'Builders', d: 'Timber, blocks and cogsets. Thin rations.', items: { drink: 4, meal: 3, seed: 8, log: 14, barrel: 2, block: 12, gear: 3 } },
  wardens: { n: 'Wardens', d: 'Armed to the teeth, for dangerous country.', items: { drink: 5, meal: 4, seed: 8, log: 4, barrel: 2, spear: 3, shield: 3, helm: 2 } },
};
export function itemName(it) {
  const d = ITEMS[it.t], m = MATS[it.m] || MATS[0];
  if (it.name) return it.name;
  let s;
  if (it.t === 'corpse') s = (it.of || 'someone') + (it.mole ? '’s remains' : ' carcass');
  else if (it.t === 'drink') s = it.drink || 'gloomcap stout';
  else if (it.t === 'ore' || it.t === 'crop') s = m.n;
  else if (d.nomat) s = d.n;
  else if (d.pre) s = d.n + ' ' + m.n;
  else s = m.n + ' ' + d.n;
  if (it.q) s = QUAL[it.q] + ' ' + s;
  if (it.n > 1) s += ' (' + it.n + ')';
  return s;
}
export function itemValue(it) {
  if (it.t === 'relic') return it.val || 400;
  const m = MATS[it.m] || MATS[0], d = ITEMS[it.t];
  return Math.max(1, Math.round(d.v * Math.max(1, m.v || 1) * QMUL[it.q || 0] * (it.n || 1)));
}

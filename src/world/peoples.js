// The peoples of the world and the words used to name what they make. All original to Moldwarp.
import { NAMES, SUR1, SUR2, PL1, PL2 } from '../data/names.js';
import { pick, rnd } from '../rng.js';

export const PEOPLES = {
  mole: { n: 'moles', one: 'mole', civ: ['Realm', 'Delvings', 'Undermark', 'Commonwarren'], title: 'Elder', general: 'High Warden', priest: 'Lampkeeper', site: 'burrow', like: { forest: 3, birch: 3, pine: 4, moor: 2, grass: 2, marsh: 1, savanna: 1, mountain: 2 }, war: .5, life: [55, 90], c: '#e8c89a', elect: 1, craft: 3, faith: 1 },
  hedgehog: { n: 'hedgehogs', one: 'hedgehog', civ: ['Quill Road', 'Bramble League', 'Hedgemoot'], title: 'Reeve', general: 'Thornmarshal', priest: 'Vicar of Leaves', site: 'hedge-town', like: { birch: 4, grass: 4, forest: 2, savanna: 3 }, war: .45, life: [45, 75], c: '#a8c060', trade: 1, craft: 1, faith: 1.2 },
  vole: { n: 'water voles', one: 'water vole', civ: ['River Cantons', 'Reed Council', 'Paddle Guild'], title: 'Ferrymaster', general: 'Weir Captain', priest: 'Ripple-reader', site: 'river-port', like: { marsh: 3, forest: 2, birch: 2, grass: 2, mangrove: 3 }, river: 1, war: .3, life: [35, 60], c: '#60b0d8', trade: 1, craft: 1, faith: .8 },
  toad: { n: 'toads', one: 'toad', civ: ['Bog Court', 'Croaking Throne', 'Wet Assembly'], title: 'Baron', general: 'Bogreeve', priest: 'Mud Oracle', site: 'bog-hall', like: { marsh: 6, mangrove: 6, moor: 1, fernwood: 2 }, war: .7, life: [60, 130], c: '#88a048', trade: 1, craft: 1.4, faith: 1.5 },
  squirrel: { n: 'squirrels', one: 'squirrel', civ: ['Canopy Court', 'High Boughs', 'Acorn Chapter'], title: 'Bough-queen', general: 'Leap-captain', priest: 'Seed-singer', site: 'drey', like: { forest: 5, fernwood: 6, pine: 3 }, war: .6, life: [90, 170], c: '#e08a50', trade: 1, craft: 1, faith: 1.1, green: 1 },
  mouse: { n: 'mice', one: 'mouse', civ: ['Hearthlands', 'Barley Shires', 'Lantern Vale'], title: 'Hearthwarden', general: 'Gatekeeper', priest: 'Almoner', site: 'hall', like: { grass: 4, birch: 3, forest: 3, savanna: 2 }, war: .45, life: [45, 75], c: '#f0dcc0', trade: 1, craft: 1.3, faith: 1.6, elect: 1 },
  otter: { n: 'otters', one: 'otter', civ: ['Weirfolk', 'Long Current', 'Saltwhisker Clans'], title: 'Streamlord', general: 'Paddle-captain', priest: 'Tide-singer', site: 'holt', like: { marsh: 3, birch: 2, mangrove: 3, forest: 2, tundra: 1 }, river: 1, war: .8, life: [45, 75], c: '#a87848', trade: 1, craft: .8, faith: .7 },
  badger: { n: 'badgers', one: 'badger', civ: ['Iron Setts', 'Grey Hearths', 'Hill-Lords'], title: 'Hill-Lord', general: 'Shieldbearer', priest: 'Forge-speaker', site: 'sett', like: { pine: 4, moor: 2, forest: 1, mountain: 2 }, war: 1, life: [90, 150], c: '#d8d8e0', trade: 1, craft: 3, faith: .8 },
  weasel: { n: 'weasels', one: 'weasel', civ: ['Clan', 'Pack', 'Red Company', 'Long Tooth'], title: 'Warlord', general: 'Gnashmaster', priest: 'Bone-caller', site: 'den', like: { moor: 4, dunes: 3, grass: 2, tundra: 2, pine: 1, savanna: 2 }, war: 1.6, life: [30, 50], c: '#e0503a', foe: 1, craft: .5, faith: .5 },
  fox: { n: 'foxes', one: 'fox', civ: ['Ragged Banner', 'Smiling Court', 'Thirteen Cloaks'], title: 'Vizier', general: 'Knife-master', priest: 'Card-reader', site: 'camp', like: { forest: 2, moor: 3, birch: 2, savanna: 3, pine: 2 }, war: 1.2, life: [35, 60], c: '#f08030', foe: 1, craft: .7, faith: .9 },
  rat: { n: 'rats', one: 'rat', civ: ['Tallow Mob', 'Gutter Crown', 'Nine Tails'], title: 'Boss', general: 'Bruiser', priest: 'Whisperer', site: 'warrens', like: { dunes: 4, marsh: 2, desert: 4, grass: 2, tundra: 1, savanna: 2 }, war: 1.2, life: [25, 40], c: '#b06ad0', foe: 1, craft: .4, faith: .6, steal: 1 },
};

const FIRST = {
  hedgehog: ['Bristow', 'Prunella', 'Hodge', 'Quillet', 'Burdock', 'Maudlin', 'Teazle', 'Crispin', 'Dorrit', 'Fennimore', 'Gribble', 'Hesper', 'Ottoline', 'Pomfret', 'Winnow', 'Spindle'],
  vole: ['Eddy', 'Rill', 'Sculla', 'Withy', 'Paddock', 'Brook', 'Tibbet', 'Osier', 'Lockett', 'Merrow', 'Punt', 'Rushy', 'Sallow', 'Tansel', 'Wade', 'Ferris'],
  toad: ['Glorp', 'Wartle', 'Umbrous', 'Squelch', 'Pondicus', 'Grommel', 'Slaith', 'Bulbo', 'Croom', 'Dolorous', 'Fug', 'Humphrey', 'Morass', 'Quagley', 'Sodden', 'Velure'],
  squirrel: ['Arrel', 'Beechling', 'Cedra', 'Dartle', 'Elmsong', 'Flick', 'Hollin', 'Ivorel', 'Kestry', 'Larchen', 'Mastwin', 'Nutmeg', 'Rowanda', 'Skitter', 'Tarrow', 'Vesper'],
  mouse: ['Alder', 'Bettany', 'Colm', 'Dillweed', 'Edda', 'Fenn', 'Gilly', 'Harrow', 'Isolde', 'Jessamy', 'Kit', 'Linnet', 'Merrin', 'Nan', 'Orrin', 'Posy', 'Quill', 'Rosmund', 'Tamsin', 'Wendel'],
  otter: ['Braddock', 'Coracle', 'Deeping', 'Fathom', 'Gannet', 'Hawser', 'Keel', 'Leat', 'Marram', 'Nessa', 'Skerry', 'Spindrift', 'Thole', 'Wrack'],
  badger: ['Aldrun', 'Borgrim', 'Cragda', 'Durnhild', 'Eskmar', 'Fenrik', 'Grimmond', 'Hollgar', 'Ironda', 'Oakhelm', 'Stenna', 'Thornulf'],
  fox: ['Ambrose', 'Belladine', 'Corsair', 'Dusk', 'Farrow', 'Gambit', 'Isengrin', 'Jasper', 'Lackland', 'Maraud', 'Slyne', 'Vesparine'],
  weasel: ['Snikt', 'Redtooth', 'Vask', 'Issen', 'Skiv', 'Mordle', 'Ratch', 'Meg', 'Crimp', 'Nail', 'Thresh', 'Gash', 'Hask', 'Jorl', 'Sliver', 'Yark'],
  rat: ['Dregs', 'Fingers', 'Grease', 'Lank', 'Mudge', 'Nibs', 'Offal', 'Patch', 'Scabbet', 'Tatter', 'Wick', 'Candlefat', 'Drain', 'Pocket', 'Slops', 'Verminne'],
};
const EPITHET = ['the Stout', 'the Damp', 'Half-Ear', 'the Unwashed', 'the Clever', 'Thrice-Bitten', 'the Mild', 'the Dreadful', 'Pebble-Eyes', 'the Quiet', 'the Generous', 'Lanternjaw', 'the Tardy', 'the Bold', 'Longwhisker', 'the Unlucky', 'Nine-Toes', 'the Patient', 'the Loud', 'Ashfoot', 'the Second', 'Bent-Tail', 'the Hopeful', 'of the Hill', 'Copperbuckle', 'Mudlark', 'the Younger', 'the Elder', 'Thistledown', 'Applecheek', 'the Freckled', 'Nightjar', 'Barleycorn', 'the Early', 'Crumb', 'Fiddlepaw', 'of the Ford', 'the Solemn', 'Greyback', 'Bramblesnout', 'the Restless', 'Tallow', 'Quickstep', 'the Merry', 'Hollowell', 'Stonethrow', 'the Plain', 'Marshlight', 'Drumbelly', 'of No Fixed Hole', 'Longstride', 'the Curious', 'Winterborn', 'Saltlip', 'the Obstinate', 'Broomhandle', 'Candlewright', 'the Thin', 'Foxglove', 'Underbough', 'the Third', 'Rainwater', 'Sootwhistle', 'the Kind', 'Oatcake', 'Goodfellow', 'Thunderfoot', 'the Forgetful', 'Halfpenny', 'Lackaday'];
const SITE_WORDS = {
  hedgehog: [['Apple', 'Quill', 'Leaf', 'Snug', 'Bram', 'Thorn', 'Wicket', 'Honey'], ['hedge', 'ton', 'stead', 'garth', 'market', 'orchard']],
  vole: [['Reed', 'Ripple', 'Osier', 'Plash', 'Mill', 'Otter', 'Sluice', 'Rush'], ['bank', 'ford', 'wharf', 'lock', 'weir', 'staithe']],
  toad: [['Gloop', 'Murk', 'Squelch', 'Sump', 'Ooze', 'Damp', 'Wallop', 'Fug'], ['hall', 'mere', 'wallow', 'court', 'bog', 'seat']],
  squirrel: [['Acorn', 'Beech', 'High', 'Leap', 'Sway', 'Hazel', 'Sun', 'Twig'], ['bough', 'crown', 'nest', 'spire', 'canopy', 'perch']],
  mouse: [['Barley', 'Candle', 'Honey', 'Lark', 'Bell', 'Thatch', 'Clover', 'Wren'], ['hall', 'wick', 'barn', 'hearth', 'mead', 'stead', 'gate']],
  otter: [['Salt', 'Spray', 'Eddy', 'Kelp', 'Pool', 'Swift', 'Gravel'], ['holt', 'race', 'falls', 'landing', 'reach', 'pool']],
  badger: [['Iron', 'Grey', 'Cairn', 'Forge', 'Storm', 'Old', 'Hammer'], ['sett', 'helm', 'tor', 'hold', 'brow', 'crag']],
  fox: [['Cloak', 'Dagger', 'Smirk', 'Moon', 'Rook', 'Feather', 'Velvet'], ['camp', 'cross', 'hollow', 'covert', 'rest', 'bluff']],
  weasel: [['Gnaw', 'Red', 'Bone', 'Skulk', 'Rip', 'Ash', 'Snarl', 'Gore'], ['den', 'hole', 'scar', 'fang', 'pit', 'lair']],
  rat: [['Tallow', 'Grub', 'Slag', 'Rag', 'Soot', 'Dreg', 'Rind', 'Knuckle'], ['heap', 'cellar', 'gutter', 'sink', 'rook', 'warrens']],
};
const CIV_ADJ = {
  weasel: ['Bloodless', 'Ragged', 'Grinning', 'Sleepless', 'Rust', 'Howling', 'Crimson'],
  rat: ['Greasy', 'Many-Fingered', 'Laughing', 'Candle', 'Low', 'Sticky'],
  other: ['Old', 'Western', 'Lamplit', 'Steadfast', 'Upper', 'Mossy', 'Second', 'Golden', 'Quiet', 'Eastern', 'Rainward', 'Patient', 'Broad'],
};

export function personName(r, p, fam) {
  if (p === 'mole') return `${pick(r, NAMES)} ${fam || pick(r, SUR1) + pick(r, SUR2)}`;
  return `${pick(r, FIRST[p])} ${pick(r, EPITHET)}`;
}
export function placeName(r, p, taken) {
  for (let t = 0; t < 30; t++) {
    const n = p === 'mole' ? pick(r, PL1) + pick(r, PL2) : pick(r, SITE_WORDS[p][0]) + pick(r, SITE_WORDS[p][1]);
    if (!taken(n)) return n;
  }
  const base = p === 'mole' ? pick(r, PL1) + pick(r, PL2) : pick(r, SITE_WORDS[p][0]) + pick(r, SITE_WORDS[p][1]);
  return `${pick(r, ['New', 'Lower', 'Upper', 'Far', 'Little'])} ${base}`;
}
export const civName = (r, p) => `the ${pick(r, CIV_ADJ[p] || CIV_ADJ.other)} ${pick(r, PEOPLES[p].civ)}`;

// ---- relics ----
const RA = ['Patient', 'Sorrowful', 'Laughing', 'Ninth', 'Buried', 'Gilded', 'Weeping', 'Honest', 'Thirsty', 'Waking', 'Second-Best', 'Unfinished', 'Borrowed', 'Faithful', 'Crooked', 'Midnight', 'Forgiving', 'Narrow'];
const RB = ['Lantern', 'Root', 'Moon', 'Thumb', 'Kettle', 'Worm', 'Whisker', 'Threshold', 'Acorn', 'Hour', 'Spoon', 'Candle', 'Ladder', 'Pebble', 'Winter', 'Promise', 'Door', 'Echo'];
const RT = ['crown', 'goblet', 'spear', 'mask', 'ring', 'casket', 'horn', 'shield', 'music box', 'walking stick', 'amulet', 'maul', 'figurine', 'bell', 'mirror', 'harp'];
export const relicName = r => `the ${pick(r, RA)} ${pick(r, RB)}`;
export const relicType = r => pick(r, RT);

// ---- beasts: great dreads, and lesser horrors ----
const BODY = ['worm', 'centipede', 'heron', 'pike', 'toad', 'beetle', 'owl', 'slug', 'eel', 'hound', 'crab', 'moth', 'lizard', 'spider', 'newt'];
const COVER = ['wrapped in cold mist', 'plated in rust', 'covered in blinking eyes', 'made of wet clay', 'trailing black feathers', 'glowing from within', 'dripping hot wax', 'overgrown with thorns', 'carved from old ice', 'stitched from shed skins', 'crusted with salt', 'hollow as a bell'];
const HABIT = ['It hums as it hunts.', 'Lanterns go out when it is near.', 'It smells of old rain.', 'It never stops crying.', 'Its shadow moves on its own.', 'It speaks only in riddles.', 'It counts under its breath.', 'Milk turns sour when it passes.', 'It leaves no tracks.', 'It is always a little closer than it looks.'];
const BN1 = ['Oth', 'Mur', 'Skar', 'Vel', 'Gru', 'Hesh', 'Nog', 'Ulm', 'Yss', 'Dra', 'Quo', 'Bal', 'Thrum', 'Ix'];
const BN2 = ['amoth', 'gash', 'undre', 'ithrax', 'olloch', 'errow', 'umbel', 'azzik', 'orrin', 'ashka', 'iggoth', 'une'];
const LESSER = [['bog hag', 'A bent creature of roots and pondweed, with too many elbows.'], ['bone heron', 'A tall grey bird that has not been alive for some time.'], ['cellar giant', 'A huge pale shrew that lives under other people’s floors.'], ['thorn hound', 'A huge dog with sharp thorns in its fur.'], ['mire troll', 'A lump of mud that learned to hate.'], ['lamp-eater', 'A moth the size of a cart, always hungry for light.']];
export const POWERS = ['fire', 'dust', 'web', 'frost', 'none', 'none'];
export function makeBeast(r) {
  const body = pick(r, BODY);
  return { n: pick(r, BN1) + pick(r, BN2), body, rank: 'dread', power: pick(r, POWERS), desc: `A colossal ${body}, ${pick(r, COVER)}. ${pick(r, HABIT)}`, kills: 0, alive: true, home: 0 };
}
export function makeLesser(r) {
  const [body, desc] = pick(r, LESSER);
  return { n: `${pick(r, BN1)}${pick(r, ['', 'a', 'o', 'in', 'ek'])} the ${pick(r, ['Hungry', 'Old', 'Sly', 'Heavy', 'Hateful', 'Lonesome', 'Greedy'])}`, body, rank: 'lesser', power: 'none', desc, kills: 0, alive: true, home: 0 };
}

// ---- gods and orders ----
export const SPHERES = ['lamps', 'rain', 'roots', 'the dead', 'harvest', 'war', 'doors', 'cheese', 'secrets', 'rivers', 'stone', 'mothers', 'sleep', 'thieves', 'the moon', 'worms', 'fire', 'lost things', 'song', 'winter', 'bargains', 'dust', 'stars', 'healing'];
const G1 = ['Um', 'Bri', 'Old Mo', 'Sel', 'Tham', 'Wor', 'Hush', 'Lor', 'Ned', 'Ophe', 'Pell', 'Rau', 'Vee', 'Zin', 'Cal', 'Dru'];
const G2 = ['ble', 'dda', 'ther', 'wick', 'ora', 'mund', 'eth', 'low', 'iver', 'ana', 'gar', 'ossa'];
export function makeGod(r, p) {
  const s = [pick(r, SPHERES)];
  if (rnd(r) < .6) { const t = pick(r, SPHERES); if (t !== s[0]) s.push(t); }
  const form = PEOPLES[p].one;
  return { n: pick(r, G1) + pick(r, G2), p, spheres: s, desc: `${pick(r, ['Shown as', 'Imagined as', 'Said to be'])} ${pick(r, ['an old', 'a vast', 'a sleeping', 'a one-eyed', 'a smiling', 'a faceless'])} ${form} ${pick(r, ['carrying a lamp', 'wrapped in roots', 'with muddy paws', 'riding a snail', 'made of smoke', 'with a crown of candles'])}.` };
}
export const orderName = r => `the ${pick(r, ['Order', 'Fellowship', 'Society', 'Chapel', 'Brothers and Sisters', 'Keepers'])} of ${pick(r, ['the Lit Wick', 'the Open Paw', 'Still Water', 'the Seventh Root', 'the Kind Dark', 'Mended Things', 'the Low Door', 'the Last Crumb', 'Warm Stone', 'the Long Nap'])}`;

// ---- books, songs and dances ----
const TOPIC = ['the habits of worms', 'drainage', 'the correct depth of a grave', 'soup', 'the War', 'door hinges', 'the moon and its moods', 'mushroom husbandry', 'grief', 'arithmetic for traders', 'the shape of the world', 'polite conversation', 'bones and their mending', 'the names of stones', 'bridges', 'why rivers bend', 'heartsilver', 'the unlit', 'siegecraft', 'bee-keeping'];
export function makeBook(r) {
  const topic = pick(r, TOPIC);
  const kind = pick(r, ['treatise', 'manual', 'poem', 'memoir', 'atlas', 'essay', 'play', 'chronicle']);
  const n = pick(r, [`On ${topic}`, `Concerning ${topic}`, `A Short ${kind[0].toUpperCase() + kind.slice(1)} of ${topic}`, `${pick(r, RA)} ${pick(r, RB)}s`, `Against ${topic}`, `What My ${pick(r, ['Aunt', 'Mother', 'Neighbour', 'Barrel', 'Foot'])} Taught Me About ${topic}`]);
  return { n: `“${n[0].toUpperCase() + n.slice(1)}”`, kind, topic };
}
export const makeArt = r => {
  const kind = pick(r, ['song', 'dance', 'round', 'ballad', 'reel']);
  return { n: `“${pick(r, ['The', 'My', 'Our'])} ${pick(r, RA)} ${pick(r, RB)}”`, kind, mood: pick(r, ['slow', 'rowdy', 'mournful', 'dizzying', 'grand', 'cheeky']) };
};
export const bandName = r => `the ${pick(r, ['Rusty', 'Hungry', 'Merry', 'Barefoot', 'Broken', 'Crooked', 'Midnight', 'Free'])} ${pick(r, ['Knives', 'Lanterns', 'Whiskers', 'Spades', 'Crows', 'Buckets', 'Company', 'Few'])}`;
export const warName = r => `the War of the ${pick(r, ['Stolen Cheese', 'Three Ditches', 'Broken Lantern', 'Left Paw', 'Empty Barrel', 'Wet Boots', 'Insulted Aunt', 'Last Acorn', 'Two Bridges', 'Salted Well', 'Cold Supper', 'Wrong Hat', 'Long Fence', 'Torn Letter', 'Late Reply', 'Seven Geese'])}`;
// Hearth-houses: halls that keep healing, books and an open table for all comers.
export const houseName = r => `${pick(r, ['Larkspur', 'Honeystone', 'Saint Wick’s', 'Fallowbell', 'Applewell', 'Greycandle', 'Thornbless', 'Meadowsweet', 'Old Barley', 'Ninewells'])} ${pick(r, ['House', 'Cloister', 'Priory', 'Almshall', 'Hearth'])}`;
export const hordeName = r => `the ${pick(r, ['Red', 'Hundred-Knife', 'Black-Sail', 'Splintered', 'Howling', 'Tattered', 'Endless', 'Wolfskin'])} Horde`;
export const DISHES = ['chestnut and leek pasty', 'elderflower fizz', 'hot blackberry crumble', 'mushroom and barley pottage', 'honeyed oat farls', 'acorn bread with new cheese', 'watercress soup', 'pear and hazelnut tart', 'dandelion fritters', 'plum pudding as big as a barrel', 'onion gravy pie', 'candied violets', 'smoked trout on toast', 'gooseberry fool'];
export const RIDDLES = ['Where the shadow of the oldest door falls at noon', 'Count nine steps down, and trust the tenth', 'I sleep beneath the bell that never rang', 'Follow the river until it forgets its name', 'What the baker buried, the winter kept', 'Look for me where three roads quarrel'];

export const VALUES = ['craft', 'peace', 'valour', 'learning', 'song', 'trade', 'family', 'cunning', 'faith', 'nature', 'feasting'];

// Labours, skills and rank names.
export const LABOR_GROUPS = {
  'Stone and wood': { dig: 'Digging', chop: 'Woodcutting', carpentry: 'Carpentry', stone: 'Stonecutting', engrave: 'Engraving', build: 'Building', mechanic: 'Cogs and traps' },
  'Crafts': { craft: 'Crafting', gemcut: 'Gem cutting', glass: 'Glassmaking', pottery: 'Pottery', book: 'Bookbinding', bone: 'Bone carving' },
  'Metal': { smelt: 'Smelting', weapon: 'Weapon making', armour: 'Armour making', metal: 'Metal goods' },
  'Cloth': { weave: 'Weaving', sew: 'Tailoring', leather: 'Leatherwork', tan: 'Tanning', dye: 'Dyeing', spin: 'Wool spinning' },
  'Food': { farm: 'Farming', gather: 'Foraging', brew: 'Brewing', cook: 'Cooking', butcher: 'Butchering', mill: 'Milling', thresh: 'Thread making', fish: 'Fishing', cheese: 'Cheesemaking', bees: 'Bee-keeping' },
  'Animals': { hunt: 'Hunting', trap: 'Trapping', train: 'Animal training', herd: 'Herding' },
  'Care': { diagnose: 'Finding wounds', heal: 'Bandaging', surgery: 'Surgery', bones: 'Setting bones', nurse: 'Nursing' },
  'General': { haul: 'Carrying', clean: 'Cleaning', soap: 'Charcoal and soap', lever: 'Pulling levers', siege: 'Siege engines', pump: 'Pumping' },
};
export const LABORS = Object.assign({}, ...Object.values(LABOR_GROUPS));
export const OFF_AT_FIRST = ['hunt', 'siege', 'pump', 'trap'];
export const COMBAT = { axe: 'Axes', sword: 'Swords', maul: 'War hammers', spear: 'Spears', knife: 'Knives', whip: 'Whips', shot: 'Crossbows', wrestle: 'Wrestling', dodge: 'Dodging', shield: 'Shields', armourUse: 'Wearing armour', fight: 'Fighting', tactics: 'Tactics', disc: 'Discipline' };
export const SOCIAL = { social: 'Conversation', leader: 'Leadership', comfort: 'Comforting', judge: 'Reading people', appraise: 'Judging prices', ledger: 'Record keeping', organise: 'Organising', teach: 'Teaching', music: 'Music', dance: 'Dancing', poetry: 'Poetry', scholar: 'Book learning', pray: 'Prayer', sneak: 'Sneaking', climb: 'Climbing', swim: 'Swimming' };
export const SKILLS = { ...LABORS, ...COMBAT, ...SOCIAL };
export const RANKS = ['Beginner', 'Novice', 'Fair', 'Able', 'Capable', 'Skilled', 'Seasoned', 'Adept', 'Expert', 'Professional', 'Accomplished', 'Great', 'Master', 'High Master', 'Grand Master', 'Legendary'];
export const rankOf = n => RANKS[Math.max(0, Math.min(15, n))];
// Experience needed for a level grows with each level.
export const xpFor = lv => 60 * lv + 14 * lv * (lv - 1);
export function levelOf(xp) {
  if (!xp) return 0;
  let n = 0;
  while (n < 20 && xp >= xpFor(n + 1)) n++;
  return n;
}
// The trade name a mole is known by.
export const TRADE = { dig: 'Digger', chop: 'Woodcutter', carpentry: 'Carpenter', stone: 'Stonecutter', engrave: 'Engraver', build: 'Builder', mechanic: 'Mechanic', craft: 'Crafter', gemcut: 'Gemcutter', glass: 'Glassmaker', pottery: 'Potter', book: 'Bookbinder', bone: 'Bonecarver', smelt: 'Smelter', weapon: 'Weaponsmith', armour: 'Armourer', metal: 'Metalcrafter', weave: 'Weaver', sew: 'Tailor', leather: 'Leatherworker', tan: 'Tanner', dye: 'Dyer', spin: 'Spinner', farm: 'Farmer', gather: 'Forager', brew: 'Brewer', cook: 'Cook', butcher: 'Butcher', mill: 'Miller', thresh: 'Thread maker', fish: 'Fisher', cheese: 'Cheesemaker', bees: 'Bee-keeper', hunt: 'Hunter', trap: 'Trapper', train: 'Trainer', herd: 'Herder', diagnose: 'Doctor', heal: 'Medic', surgery: 'Surgeon', bones: 'Bone doctor', nurse: 'Nurse', soap: 'Soapmaker', siege: 'Engineer', music: 'Musician', scholar: 'Scholar', poetry: 'Poet' };

// Labours, skills and rank names.
export const LABOR_GROUPS = {
  'Rock and wood': { dig: 'Digging', chop: 'Woodcutting', carpentry: 'Carpentry', stone: 'Stonecutting', engrave: 'Engraving', build: 'Building', mechanic: 'Machinery' },
  'Crafts': { craft: 'Crafting', gemcut: 'Gem cutting', glass: 'Glassmaking', pottery: 'Pottery', book: 'Bookbinding', bone: 'Bone carving' },
  'Metal': { smelt: 'Smelting', weapon: 'Weaponsmithing', armour: 'Armouring', metal: 'Metalcraft' },
  'Cloth': { weave: 'Weaving', sew: 'Tailoring', leather: 'Leatherwork', tan: 'Tanning', dye: 'Dyeing', spin: 'Spinning' },
  'Food': { farm: 'Farming', gather: 'Foraging', brew: 'Brewing', cook: 'Cooking', butcher: 'Butchery', mill: 'Milling', thresh: 'Threshing', fish: 'Fishing', cheese: 'Cheesemaking', bees: 'Bee-keeping' },
  'Beasts': { hunt: 'Hunting', trap: 'Trapping', train: 'Animal training', herd: 'Herding' },
  'Care': { diagnose: 'Diagnosis', heal: 'Wound dressing', surgery: 'Surgery', bones: 'Bone setting', nurse: 'Nursing' },
  'Common': { haul: 'Hauling', clean: 'Cleaning', soap: 'Soap and ash', lever: 'Lever pulling', siege: 'Siege engines', pump: 'Pumping' },
};
export const LABORS = Object.assign({}, ...Object.values(LABOR_GROUPS));
export const OFF_AT_FIRST = ['hunt', 'siege', 'pump', 'trap'];
export const COMBAT = { axe: 'Axes', sword: 'Swords', maul: 'Mauls', spear: 'Spears', knife: 'Knives', whip: 'Whips', shot: 'Marksmanship', wrestle: 'Wrestling', dodge: 'Dodging', shield: 'Shields', armourUse: 'Armour use', fight: 'Fighting', tactics: 'Tactics', disc: 'Discipline' };
export const SOCIAL = { social: 'Conversation', leader: 'Leadership', comfort: 'Consoling', judge: 'Judging intent', appraise: 'Appraisal', ledger: 'Record keeping', organise: 'Organising', teach: 'Teaching', music: 'Music', dance: 'Dancing', poetry: 'Poetry', scholar: 'Scholarship', pray: 'Contemplation', sneak: 'Sneaking', climb: 'Climbing', swim: 'Swimming' };
export const SKILLS = { ...LABORS, ...COMBAT, ...SOCIAL };
export const RANKS = ['Dabbling', 'Novice', 'Fair', 'Able', 'Capable', 'Skilled', 'Seasoned', 'Adept', 'Expert', 'Professional', 'Accomplished', 'Great', 'Master', 'High Master', 'Grand Master', 'Fabled'];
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
export const TRADE = { dig: 'Digger', chop: 'Woodcutter', carpentry: 'Carpenter', stone: 'Stonecutter', engrave: 'Engraver', build: 'Builder', mechanic: 'Tinkerer', craft: 'Crafter', gemcut: 'Gemcutter', glass: 'Glassmaker', pottery: 'Potter', book: 'Bookbinder', bone: 'Bonecarver', smelt: 'Smelter', weapon: 'Weaponsmith', armour: 'Armourer', metal: 'Metalcrafter', weave: 'Weaver', sew: 'Tailor', leather: 'Leatherworker', tan: 'Tanner', dye: 'Dyer', spin: 'Spinner', farm: 'Farmer', gather: 'Forager', brew: 'Brewer', cook: 'Cook', butcher: 'Butcher', mill: 'Miller', thresh: 'Thresher', fish: 'Fisher', cheese: 'Cheesemaker', bees: 'Bee-keeper', hunt: 'Hunter', trap: 'Trapper', train: 'Trainer', herd: 'Herder', diagnose: 'Physician', heal: 'Dresser', surgery: 'Surgeon', bones: 'Bonesetter', nurse: 'Nurse', soap: 'Soapmaker', siege: 'Engineer', music: 'Musician', scholar: 'Scholar', poetry: 'Poet' };

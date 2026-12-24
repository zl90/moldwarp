// Anatomy. Part: [name, size, flags, region, parent].
// Flags: v vital, b brain, g grasp, s stance, e sight, o inside, n neck, r breath, l limb, w wing, a artery near the skin,
// u upper spine, d lower spine, c claw or toe, i rib, m stomach or guts, y bleeds within, j joint, ~ no bone.
// Region: what armour covers it. Parent: the part it hangs from. Losing the parent loses it as well.
// Wounds refer to parts by position, so new parts must go at the END of a list to keep old saves right.
const FOLK_PARTS = [
  ['head', 7, '', 'head'], ['skull', 3, 'bo', 'head'], ['snout', 2, '', 'head'], ['left eye', .5, 'e~', 'head'], ['right eye', .5, 'e~', 'head'], ['left ear', .5, '~', 'head'], ['right ear', .5, '~', 'head'], ['neck', 2, 'na', 'neck'],
  ['chest', 15, '', 'chest'], ['heart', 1.4, 'vo~', 'chest'], ['lungs', 3, 'ro~', 'chest'], ['belly', 13, '~', 'belly'], ['liver', 2, 'oy~', 'belly'], ['guts', 4, 'om~', 'belly'],
  ['left arm', 6, 'la', 'arm', 'left shoulder'], ['right arm', 6, 'la', 'arm', 'right shoulder'], ['left forepaw', 3, 'g', 'paw', 'left elbow'], ['right forepaw', 3, 'g', 'paw', 'right elbow'],
  ['left leg', 8, 'la', 'leg', 'left hip'], ['right leg', 8, 'la', 'leg', 'right hip'], ['left hindpaw', 3, 's', 'foot', 'left knee'], ['right hindpaw', 3, 's', 'foot', 'right knee'],
  ['jaw', 1.2, '', 'head'], ['teeth', .4, '', 'head', 'jaw'], ['tongue', .3, 'o~', 'head'], ['throat', .8, 'a~', 'neck'],
  ['left shoulder', 2.5, 'j', 'chest'], ['right shoulder', 2.5, 'j', 'chest'], ['left elbow', 1, 'j', 'arm', 'left arm'], ['right elbow', 1, 'j', 'arm', 'right arm'],
  ['left hip', 2, 'j', 'leg'], ['right hip', 2, 'j', 'leg'], ['left knee', 1.2, 'j', 'leg', 'left leg'], ['right knee', 1.2, 'j', 'leg', 'right leg'],
  ['left ribs', 3, 'oi', 'chest'], ['right ribs', 3, 'oi', 'chest'], ['upper spine', 1.5, 'ou', 'chest'], ['lower spine', 1.5, 'od', 'belly'],
  ['stomach', 2, 'om~', 'belly'], ['spleen', 1, 'oy~', 'belly'], ['left kidney', .8, 'oy~', 'belly'], ['right kidney', .8, 'oy~', 'belly'], ['tail', 1.5, '', 'tail'],
  ...['left', 'right'].flatMap(s => ['thumb', 'fore', 'middle', 'outer'].map(c => [`${s} ${c} claw`, .25, 'c', 'paw', `${s} forepaw`])),
  ...['left', 'right'].flatMap(s => ['inner', 'middle', 'outer'].map(c => [`${s} ${c} toe`, .25, 'c', 'foot', `${s} hindpaw`])),
];
const BEAST_PARTS = [
  ['head', 8, '', 'head'], ['skull', 3, 'bo', 'head'], ['left eye', .5, 'e~', 'head'], ['right eye', .5, 'e~', 'head'], ['neck', 4, 'na', 'neck'], ['body', 24, '', 'chest'], ['heart', 1.5, 'vo~', 'chest'], ['lungs', 3, 'ro~', 'chest'], ['guts', 5, 'om~', 'belly'],
  ['left foreleg', 6, 'sa', 'leg'], ['right foreleg', 6, 'sa', 'leg'], ['left hindleg', 7, 'sa', 'leg'], ['right hindleg', 7, 'sa', 'leg'], ['tail', 3, '', 'tail'],
  ['muzzle', 2, '', 'head'], ['jaw', 1.5, '', 'head'], ['teeth', .5, '', 'head', 'jaw'], ['tongue', .4, 'o~', 'head'], ['left ear', .7, '~', 'head'], ['right ear', .7, '~', 'head'], ['throat', 1, 'a~', 'neck'],
  ['left shoulder', 3, '', 'chest'], ['right shoulder', 3, '', 'chest'], ['haunches', 5, '', 'belly'], ['belly', 7, '~', 'belly'], ['left ribs', 3, 'oi', 'chest'], ['right ribs', 3, 'oi', 'chest'], ['upper spine', 1.5, 'ou', 'chest'], ['lower spine', 1.5, 'od', 'belly'],
  ['stomach', 2.5, 'om~', 'belly'], ['liver', 2, 'oy~', 'belly'], ['spleen', 1, 'oy~', 'belly'], ['kidneys', 1.4, 'oy~', 'belly'],
  ['left forefoot', 1.5, 'c', 'foot', 'left foreleg'], ['right forefoot', 1.5, 'c', 'foot', 'right foreleg'], ['left hindfoot', 1.5, 'c', 'foot', 'left hindleg'], ['right hindfoot', 1.5, 'c', 'foot', 'right hindleg'],
];
const BIRD_PARTS = [
  ['head', 5, '', 'head'], ['skull', 2, 'bo', 'head'], ['beak', 2, '', 'head'], ['neck', 3, 'na', 'neck'], ['body', 18, '', 'chest'], ['heart', 1.5, 'vo~', 'chest'], ['left wing', 7, 'wa', 'wing'], ['right wing', 7, 'wa', 'wing'], ['left leg', 3, 's', 'leg'], ['right leg', 3, 's', 'leg'],
  ['left eye', .5, 'e~', 'head'], ['right eye', .5, 'e~', 'head'], ['lungs', 2.5, 'ro~', 'chest'], ['gizzard', 2, 'om~', 'belly'], ['guts', 3, 'om~', 'belly'], ['liver', 1.5, 'oy~', 'belly'], ['breastbone', 2, 'oi', 'chest'], ['upper spine', 1, 'ou', 'chest'], ['lower spine', 1, 'od', 'belly'], ['left talons', .8, 'c', 'foot', 'left leg'], ['right talons', .8, 'c', 'foot', 'right leg'], ['tail feathers', 2, '~', 'tail'],
];
const SNAKE_PARTS = [
  ['head', 6, '', 'head'], ['skull', 2, 'bo', 'head'], ['neck', 4, 'na', 'neck'], ['body', 26, '', 'chest'], ['heart', 1.3, 'vo~', 'chest'], ['tail', 8, 's', 'tail'],
  ['left eye', .5, 'e~', 'head'], ['right eye', .5, 'e~', 'head'], ['fangs', .5, '', 'head', 'jaw'], ['jaw', 1.5, '', 'head'], ['lung', 3, 'ro~', 'chest'], ['guts', 5, 'om~', 'belly'], ['liver', 2, 'oy~', 'belly'], ['ribs', 5, 'oi', 'chest'], ['upper spine', 2, 'ou', 'chest'], ['lower spine', 3, 'od', 'belly'],
];
const BUG_PARTS = [
  ['head', 7, 'b', 'head'], ['body', 20, '', 'chest'], ['heart', 1.5, 'vo~', 'chest'], ['left foreleg', 4, 's', 'leg'], ['right foreleg', 4, 's', 'leg'], ['left midleg', 4, 's', 'leg'], ['right midleg', 4, 's', 'leg'], ['left hindleg', 4, 's', 'leg'], ['right hindleg', 4, 's', 'leg'],
  ['left eyes', .8, 'e~', 'head'], ['right eyes', .8, 'e~', 'head'], ['left feeler', .5, '~', 'head'], ['right feeler', .5, '~', 'head'], ['jaws', 1.5, '', 'head'], ['abdomen', 12, '~', 'belly'], ['guts', 4, 'om~', 'belly'], ['nerve cord', 1, 'ou~', 'belly'], ['breathing tubes', 2, 'ro~', 'belly'],
];
const SHADE_PARTS = [['head', 8, '~', 'head'], ['body', 26, '~', 'chest'], ['cold heart', 2, 'vo~', 'chest'], ['left arm', 7, 'g~', 'arm'], ['right arm', 7, 'g~', 'arm'], ['hollow face', 2, 'e~', 'head'], ['trailing cloak', 6, '~', 'tail']];
const SEVER = /arm|leg|paw|wing|ear|tail|neck|beak|claw|toe|elbow|knee|jaw|teeth|fangs|tongue|foot|talons|feeler|eye|face|cloak/;
function build(L) {
  const P = L.map(([n, z, f, r]) => ({ n, z, f, r, sev: !/[ovbd]/.test(f.replace('~', '')) && SEVER.test(n), bone: !f.includes('~'), fr: frail(z, f) }));
  P.forEach((p, k) => { p.up = L[k][4] ? P.findIndex(q => q.n === L[k][4]) : -1; });
  P.forEach((p, k) => { p.kids = P.map((q, i) => (q.up === k ? i : -1)).filter(i => i >= 0); });
  return P;
}
function frail(z, f) { // how readily a blow ruins it
  if (f.includes('j')) return 1.1;
  if (z < 1) return 1.3;
  return z < 2 ? 1.15 : 1;
}
export const BODIES = { folk: build(FOLK_PARTS), beast: build(BEAST_PARTS), bird: build(BIRD_PARTS), snake: build(SNAKE_PARTS), bug: build(BUG_PARTS), shade: build(SHADE_PARTS) };
// What a blade meets on the way in, by kind of body.
export const COAT = { folk: 'fur', beast: 'hide', bird: 'feathers', snake: 'scales', bug: 'shell', shade: 'shadow' };

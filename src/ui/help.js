// The guide, settings, and leaving the game.
import { btn, chips, esc, on, redraw, sheet } from './dom.js';
import { app, V } from './state.js';
import { ic } from './glyphs.js';
import { BARKS, wearBark } from './skin.js';
import * as Audio from '../audio.js';

const H = [
  ['First steps', ['Tap Dig, choose Shaft, set a depth of 4 or 5, and tap a tile of open ground. Then choose Dig, press [down] to go down, and drag out rooms beside the shaft.', 'Mark Fell trees and Gather plants on the surface. You need logs for beds and barrels.', 'Under Areas, mark a stockpile below ground, a farm plot in soil, and a gathering hall.', 'Build a carpenter’s bench, a stonecutter’s yard and a stillhouse. Tap each one to give it orders.', 'Moles need drink more than water. Brew gloomcaps before the first barrels run dry.']],
  ['Moving about', ['Drag to move the map. Pinch to zoom. [up] and [down] change level. The strip between them shows every level of the hill: slide a finger along it to go deeper. Pale marks are folk, red marks are foes.', 'While a tool is open, one finger marks and two fingers move the map.', 'Tap anything to look at it. Tap a warning to see where it happened.', 'The [letter] button changes between tiles and ASCII at any time. [areas] shows your areas.', 'With a keyboard: arrows move, < and > change level, space pauses, and t changes the graphics.', 'Pull the top of a page down to put it away.']],
  ['Food and farming', ['Cave crops grow in soil or mud without the sun. Sun crops need open soil. Each has its seasons.', 'Brewing and eating raw plants give seeds back. Cooking them returns fewer.', 'A kitchen turns two to four ingredients into meals. Fine meals please folk.', 'To farm on bare stone, flood it a little first. Mud makes it fertile.']],
  ['Beds, rooms and moods', ['Give everyone a bed. A private room with smooth or engraved walls keeps folk happy.', 'Folk have needs, friends, grudges and dreams. Tap somebody and read their Mind.', 'Too much strain ends in tantrums or gloom. Good drink, fine rooms, taverns and temples help.', 'Now and then somebody hears the Hum. They claim a workshop and ask for odd things. Bring them, and a relic is born. Fail, and they may never recover.']],
  ['Workshops and offices', ['An order can make a set number, keep some in store, or run for ever.', 'With a steward, work orders under Stores feed every workshop for you.', 'A ledger-keeper makes the counts exact. A broker gets better prices. A physician speeds healing.', 'Leaders make demands. Meet them, or somebody pays for it.']],
  ['Metal', ['Smelt ore into bars, with coal or charcoal as fuel. Copper and tin make bronze. Iron, coal and flux stone make steel.', 'Close to the emberflow, a smelter or smithy needs no fuel. It is also a fine way to lose a miner.']],
  ['Defence', ['Raise a squad early under Folk, then Squads. Choose a kit, make arms, and mark a barracks.', 'Cage traps, stonefall traps, drawbridges and gates all need cogsets from a tinker’s shop.', 'Link a lever to a gate or drawbridge by giving both the same channel colour.', 'The [bell] button calls everyone inside and all squads to arms.', 'Bury the dead in coffins, or carve them a slab. Otherwise they may walk.']],
  ['Fighting and wounds', ['Every blow lands on one part of the body, from the skull to a single claw. Armour helps only the parts that it covers.', 'A broken arm drops its weapon. A cut nerve or a hurt spine can cripple for life. A leg that will not mend needs a crutch.', 'Fighting costs breath. Tired fighters miss more and are easier to hit. Heavy armour and mauls tire them sooner.', 'Fighters charge, bash with shields, wrestle, throw, lock joints and choke. Nobody can guard against three at once.', 'Blunt weapons bruise and break bones through armour. Blades and points do better on bare fur.', 'The Health page of anybody shows a chart of the body, with each wound and old scar.', 'Tend the hurt in an infirmary with thread, splints, cloth and soap. Doctors draw out bolts first.']],
  ['Water, damp and depth', ['Digging stops when the rock is damp or hot. Mark it again if you mean it.', 'Smooth a seeping wall to seal it. Pumps, wheels, axles and gearboxes move water where you want it.', 'Wide halls need pillars. An unsupported roof comes down.', 'The deeper you go, the richer it gets. Something under the heartsilver is best left asleep.']],
  ['The wide world', ['Caravans come in spring, summer and autumn if you have a trading post.', 'Squads can raid, scout, bring home relics and free stolen children under More, then Wide world.', 'If you retire a burrow, it lives on in the same world. You can read about it in Legends and settle again nearby.']],
];
export function help(back) { sheet('How to play', () => H.map(([t, l]) => `<h3>${t}</h3><ul>${l.map(p => `<li>${esc(p).replace(/\[(\w+)\]/g, (_, n) => ic(n))}</li>`).join('')}</ul>`).join(''), { tall: 1, back }); }
function opts() {
  sheet('Settings', () => `<h3>Graphics</h3>${chips([['0', 'Tiles'], ['1', 'ASCII']], 'sascii', V.ascii ? '1' : '0')}<h3>Pages</h3>${chips(BARKS, 'sbark', V.bark)}<h3>Sound</h3><div class="chips">${btn('Sound effects', 'ssfx', { cls: Audio.opt.sfx ? 'on' : '' })}${btn('Music', 'smusic', { cls: Audio.opt.music ? 'on' : '' })}</div>
  <h3>Danger</h3><div class="chips">${btn('Pause on grave news', 'spause', { cls: V.autoPause ? 'on' : '' })}${app.G ? btn('Peaceful: no raids or beasts', 'speace', { cls: app.G.peace ? 'on' : '' }) : ''}</div>`, { back: app.G ? 'more' : undefined });
}
on({
  help: () => help('more'), thelp: () => help(), opts,
  sascii: d => { V.ascii = d.k === '1'; app.savePrefs(); app.look(); redraw(); },
  sbark: d => { V.bark = d.k; wearBark(); app.savePrefs(); redraw(); },
  ssfx: () => { Audio.opt.sfx = !Audio.opt.sfx; app.savePrefs(); redraw(); }, smusic: () => { Audio.opt.music = !Audio.opt.music; Audio.music(Audio.opt.music); app.savePrefs(); redraw(); },
  spause: () => { V.autoPause = !V.autoPause; app.savePrefs(); redraw(); }, speace: () => { app.G.peace = !app.G.peace; redraw(); },
});

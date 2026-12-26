// The title, and what a settler would like to know about a square.
import { BIOMES } from '../data/biomes.js';
import { $, esc, cap, btn, kv, on, hideSheet } from './dom.js';
import { ROCKS, MARK } from '../world/lands.js';
import { rich } from './legends.js';
import { playScene } from './scene.js';

export const setup = { world: null, site: null, app: null };
const screen = h => { $('#screen').innerHTML = h; };
export const clearScreen = () => screen('');
export const OFFLINE = 'https://zl90.github.io/moldwarp-offline/'; // the game for one player, in a repository of its own

export function title() {
  setup.app.leaveGame(); hideSheet();
  const last = setup.app.last();
  screen(`<div class="full title"><canvas id="scene"></canvas><div class="name"><h1>Moldwarp</h1><p>Dig a burrow. Mind the damp. Do not wake what sleeps below.</p></div><div class="btns">${[
    last ? btn(`Go on in ${esc(last.burrow || last.name)}<small>${last.burrow ? `on ${esc(last.name)}` : 'You have no burrow there yet'}</small>`, 'r_last', { cls: 'pri full-w' }) : '',
    btn(`${last ? 'Choose a server' : 'Play'}<small>One world on each server, with room for 100 players</small>`, 'online', { cls: last ? 'full-w' : 'pri full-w' }),
    btn('How to play', 'thelp'), `<a href="${OFFLINE}">Play alone, offline</a>`,
  ].join('')}</div></div>`);
  playScene($('#scene'));
}

const an = n => `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`;
const far = d => { if (d < 5) return 'very near'; if (d < 12) return 'near'; return d < 25 ? 'some way off' : 'far away'; };
const warmWord = t => { if (t < .25) return 'freezing'; if (t < .4) return 'cold'; return t < .65 ? 'mild' : 'hot'; };
const soilWord = s => { if (s > 3) return 'deep'; return s > 2 ? 'good' : 'thin'; };
const waterWord = s => { if (s.river === 2) return 'a great river'; if (s.river) return 'a river'; return s.brook ? 'a brook' : 'a small spring'; };
const DANGER = { High: 'ill', Low: 'good', Moderate: '' };
const says = l => l.filter(Boolean).map(([k, v, c]) => [k, cap(v), c]);
export function factsOf(w, s) { // what a settler would like to know about a square
  const B = BIOMES[s.biome], near = o => (o ? `${rich(w, `{c${o.civ}}`)}, ${far(o.d)}` : 'none left'), extra = [s.volcano && 'fire-mountain', s.clay && 'clay', s.sand && 'sand', s.aquifer && 'wet stone', s.marble && 'marble', s.hills && 'hills'].filter(Boolean);
  const trade = s.traders.filter(t => t.d < 40).sort((a, b) => a.d - b.d).slice(0, 3).map(near).join('; ');
  return kv(says([
    ['Land', `${B.n}, ${warmWord(s.temp)}`], ['Mood', `${s.mood}`, s.align === 'blight' ? 'ill' : ''],
    s.taken !== undefined && ['Here stands', rich(w, `{s${s.taken}}`)],
    s.ok && ['Water', waterWord(s)], s.ok && ['Soil', soilWord(s.soil)], s.ok && s.rock && ['Rock', `${ROCKS[s.rock].n.toLowerCase()}, ${ROCKS[s.rock].d}`], s.mark !== null && ['Landmark', `${rich(w, `{l${s.mark}}`)}, ${an(MARK[w.marks[s.mark].k])}`], s.ok && ['Metals', s.metal.toLowerCase()], s.ok && ['Also', extra.join(', ') || 'nothing unusual'],
    s.ok && ['Danger', s.danger.toLowerCase(), DANGER[s.danger]], s.ok && ['Raiders', near(s.foe)], s.ok && ['Kin', near(s.home)], s.ok && ['Traders', trade || 'none in reach'],
    s.beast !== null && s.beastD < 15 && ['Beast', `${rich(w, `{b${s.beast}}`)}, ${far(s.beastD)}`, 'ill'], s.spire && ['Spire', `${rich(w, `{s${s.spire.id}}`)}, ${far(s.spire.d)}`, 'ill'],
  ]));
}
on({ title, mapback: () => setup.app.warMap() });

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
  screen(`<div class="full title"><canvas id="scene"></canvas><div class="name"><h1>Moldwarp</h1><p>Dig a home for your moles. Do not wake what sleeps below.</p></div><div class="btns">${[
    last ? btn(`${last.burrow ? 'Continue' : 'Back to'} ${esc(last.burrow || last.name)}<small>${last.burrow ? `On the server ${esc(last.name)}` : 'You have no burrow there yet'}</small>`, 'r_last', { cls: 'pri full-w' }) : '',
    btn(`${last ? 'Choose a server' : 'Play'}<small>Online, with up to 100 players on each server</small>`, 'online', { cls: last ? 'full-w' : 'pri full-w' }),
    btn('How to play', 'thelp'), `<a href="${OFFLINE}">Play alone, offline</a>`,
  ].join('')}</div></div>`);
  playScene($('#scene'));
}

const an = n => `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`;
const far = d => { if (d < 5) return 'very near'; if (d < 12) return 'near'; return d < 25 ? 'quite far' : 'far away'; };
const warmWord = t => { if (t < .25) return 'freezing'; if (t < .4) return 'cold'; return t < .65 ? 'mild' : 'hot'; };
const soilWord = s => { if (s > 3) return 'deep'; return s > 2 ? 'medium' : 'thin'; };
const waterWord = s => { if (s.river === 2) return 'a big river'; if (s.river) return 'a river'; return s.brook ? 'a stream' : 'a small spring'; };
const DANGER = { High: 'ill', Low: 'good', Moderate: '' };
const says = l => l.filter(Boolean).map(([k, v, c]) => [k, cap(v), c]);
export function factsOf(w, s) { // what a settler would like to know about a square
  const B = BIOMES[s.biome], near = o => (o ? `${rich(w, `{c${o.civ}}`)} (${far(o.d)})` : 'none'), extra = [s.volcano && 'a volcano', s.clay && 'clay', s.sand && 'sand', s.aquifer && 'wet rock that can flood tunnels', s.marble && 'marble', s.hills && 'hills'].filter(Boolean);
  const trade = s.traders.filter(t => t.d < 40).sort((a, b) => a.d - b.d).slice(0, 3).map(near).join(', ');
  return kv(says([
    ['Land', `${B.n}, ${warmWord(s.temp)}`], ['Nature', `${s.mood}`, s.align === 'blight' ? 'ill' : ''],
    s.taken !== undefined && ['Built here', rich(w, `{s${s.taken}}`)],
    s.ok && ['Water', waterWord(s)], s.ok && ['Soil', soilWord(s.soil)], s.ok && s.rock && ['Rock', `${ROCKS[s.rock].n.toLowerCase()}, ${ROCKS[s.rock].d}`], s.mark !== null && ['Landmark', `${rich(w, `{l${s.mark}}`)}, ${an(MARK[w.marks[s.mark].k])}`], s.ok && ['Metal ore', { Poor: 'little', Fair: 'some', Rich: 'a lot' }[s.metal] || s.metal.toLowerCase()], s.ok && ['Also here', extra.join(', ') || 'nothing special'],
    s.ok && ['Danger', s.danger.toLowerCase(), DANGER[s.danger]], s.ok && ['Enemies', near(s.foe)], s.ok && ['Other moles', near(s.home)], s.ok && ['Traders', trade || 'none close enough'],
    s.beast !== null && s.beastD < 15 && ['Monster', `${rich(w, `{b${s.beast}}`)} (${far(s.beastD)})`, 'ill'], s.spire && ['Spire', `${rich(w, `{s${s.spire.id}}`)} (${far(s.spire.d)})`, 'ill'],
  ]));
}
on({ title, mapback: () => setup.app.warMap() });

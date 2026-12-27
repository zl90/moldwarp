// Preparing the journey: a name, a crew, skills and a cart full of goods.
import { LOADOUTS, PL1, PL2, UNITS, LABOR_GROUPS, COMBAT, SKILLS, NAMES, MATS } from '../data.js';
import { POINTS, SKILL_COST, GOODS, BEASTS, kit, spent, goodName } from '../sim/embark.js';
import { $, esc, cap, btn, on, sheet, redraw, hideSheet, toast, whenUp, showTab } from './dom.js';
import { SUR1, SUR2 } from '../data/names.js';
import { app } from './state.js';
import { pic, paintAll } from './icons.js';
import { setup } from './setup.js';
import { ic } from './glyphs.js';
import { itemColour } from '../render/cell.js';

const any = a => a[Math.floor(Math.random() * a.length)];
const placeName = () => { const a = any(PL1), b = any(PL2.filter(q => q[0].toLowerCase() !== a[a.length - 1])); return a + b; };
const person = () => `${any(NAMES)} ${any(SUR1)}${any(SUR2)}`;
const P = { kit: 'balanced', plan: null, name: '', tab: 'kit' };
const MAXSK = 5, MAXALL = 12;
function fresh(k) { P.kit = k; P.plan = kit(k); P.plan.crew.forEach((c, i) => { c.name = (P.names = P.names || Array.from({ length: 7 }, person))[i]; }); }
export function prepare() {
  if (!setup.site || !setup.site.ok) return;
  P.names = null; fresh(P.kit); P.name = placeName(); P.tab = 'kit';
  draw();
}
const TABS = [['kit', 'Start'], ['crew', 'Moles'], ['goods', 'Goods'], ['beasts', 'Animals']];
function draw() {
  const left = POINTS - spent(P.plan), y = $('.full .body') ? $('.full .body').scrollTop : 0;
  $('#screen').innerHTML = `<div class="full"><header>${btn(ic('left'), 'mapback', { aria: 'Back' })}<h2>New burrow</h2><b class="${left < 0 ? 'ill' : 'gold'}">${left} points left</b></header><div class="tabs">${TABS.map(([k, n]) => btn(n, 'ptab', { k, cls: P.tab === k ? 'on' : '' })).join('')}</div><div class="body">${BODY[P.tab]()}</div><div class="foot">${btn('Start my burrow', 'embark', { cls: 'pri wide', off: left < 0 })}</div></div>`;
  $('.full .body').scrollTop = P.same ? y : 0; showTab($('.full .tabs'));
  P.same = false;
  paintAll($('#screen'));
}
const again = () => { if ($('#screen .foot [data-a=embark]')) whenUp('prepare', () => { if ($('#screen .foot [data-a=embark]')) { keep(); P.same = true; draw(); } }); };
const keep = () => { const e = $('#bname'); if (e) P.name = e.value; };
const step = (n, a, d) => `${btn(ic('minus'), a, { ...d, n: -1, off: !n, aria: 'Less' })}<b class="n">${n}</b>${btn(ic('plus'), a, { ...d, n: 1, aria: 'More' })}`;
const good = k => { const [t, m] = GOODS[k]; return pic(`i:${t}:${itemColour({ t, m: Math.max(0, MATS.findIndex(q => q && q.n === (m === 'wood' ? 'oak' : m))), bm: MATS.findIndex(q => q && q.n === 'oak') })}`); };
const GROUPS = { 'Tools, weapons and armour': ['pick', 'axe', 'sword', 'spear', 'bow', 'bolts', 'shield', 'helm', 'mail'], 'Food and drink': ['stout', 'ale', 'wine', 'meals', 'cheese', 'fish'], 'Seeds': ['gcaps', 'bcorn', 'silk', 'beet', 'berry', 'flax', 'turnip'] };
const BODY = {
  kit: () => `<h3>Name of your burrow</h3><div class="row"><input id="bname" class="grow" maxlength="28" value="${esc(P.name)}" autocomplete="off" aria-label="Burrow name">${btn(ic('dice'), 'pname', { aria: 'Random name' })}</div><h3>Choose your supplies</h3><div class="grid">${Object.entries(LOADOUTS).map(([k, l]) => btn(`<b>${l.n}</b><small>${l.d}</small>`, 'pkit', { k, cls: `card ${P.kit === k ? 'on' : ''}` })).join('')}</div><p class="dim">Pick one and start, or change the details under Moles, Goods and Animals. Everything costs points. Points that you do not spend are lost.</p><h3>Your seven moles</h3>${P.plan.crew.map(crewRow).join('')}`,
  crew: () => `<p class="dim">Tap a mole to change their name and skills. Each skill level costs ${SKILL_COST} points.</p>${P.plan.crew.map(crewRow).join('')}`,
  goods: () => { const seen = new Set(Object.values(GROUPS).flat()), rest = Object.keys(GOODS).filter(k => !seen.has(k)); return Object.entries({ ...GROUPS, 'Everything else': rest }).map(([g, l]) => `<h3>${g}</h3>${l.map(k => `<div class="li">${good(k)}<span class="grow"><b>${esc(cap(goodName(k)))}</b><small>${GOODS[k][3]} points</small></span>${step(P.plan.goods[k] || 0, 'pgood', { k })}</div>`).join('')}`).join(''); },
  beasts: () => Object.entries(BEASTS).map(([k, c]) => `<div class="li"><span class="grow"><b>${cap(UNITS[k].n)}</b><small>${c} points. ${[UNITS[k].eggs && 'Lays eggs', UNITS[k].milk && 'Gives milk', UNITS[k].wool && 'Gives wool', UNITS[k].graze && 'Eats grass', UNITS[k].war && 'Can be trained to fight', UNITS[k].pet && 'Makes a good pet'].filter(Boolean).join(', ')}</small></span>${step(P.plan.beasts[k] || 0, 'pbeast', { k })}</div>`).join(''),
};
const skills = c => Object.entries(c.sk).filter(q => q[1]).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${SKILLS[s].toLowerCase()} ${n}`).join(', ');
const crewRow = (c, i) => btn(`${pic(`f:${c.peo}:${i % 6}`)}<span class="grow"><b>${esc(c.name)}</b><small>${esc(cap(skills(c))) || 'No skills'}</small></span>`, 'pmole', { k: i, cls: 'li' });
function mole(i) {
  const c = P.plan.crew[i];
  sheet(`Mole ${i + 1}`, () => {
    const all = Object.values(c.sk).reduce((a, n) => a + n, 0);
    return `<div class="row"><input id="mname" class="grow" maxlength="32" value="${esc(c.name)}" data-change="mname" data-k="${i}" aria-label="Name">${btn(ic('dice'), 'mrnd', { k: i, aria: 'Random name' })}</div><p class="dim">${all} of ${MAXALL} skill levels used. ${POINTS - spent(P.plan)} points left to spend.</p>${Object.entries({ ...LABOR_GROUPS, Fighting: COMBAT, Leading: { appraise: SKILLS.appraise, organise: SKILLS.organise, ledger: SKILLS.ledger, leader: SKILLS.leader, scholar: SKILLS.scholar, music: SKILLS.music } }).map(([g, l]) => `<h3>${g}</h3>${Object.entries(l).map(([k, n]) => `<div class="li"><span class="grow">${n}</span>${step(c.sk[k] || 0, 'mskill', { k, i })}</div>`).join('')}`).join('')}`;
  }, { tall: 1 });
}
on({
  pick: prepare, ptab: d => { keep(); P.tab = d.k; draw(); }, pkit: d => { keep(); fresh(d.k); again(); }, pname: () => { P.name = placeName(); $('#bname').value = P.name; },
  pgood: d => { const g = P.plan.goods; g[d.k] = Math.max(0, Math.min(60, (g[d.k] || 0) + +d.n)); again(); }, pbeast: d => { const g = P.plan.beasts; g[d.k] = Math.max(0, Math.min(12, (g[d.k] || 0) + +d.n)); again(); },
  pmole: d => mole(+d.k), mname: (d, el) => { if (el.value.trim()) P.plan.crew[+d.k].name = el.value.trim(); again(); }, mrnd: d => { P.plan.crew[+d.k].name = person(); redraw(); again(); },
  mskill: d => {
    const s = P.plan.crew[+d.i].sk, all = Object.values(s).reduce((a, n) => a + n, 0), n = (s[d.k] || 0) + +d.n;
    if (+d.n > 0 && (n > MAXSK || all >= MAXALL)) { toast(n > MAXSK ? `A mole can start with level ${MAXSK} at most.` : `A mole can have ${MAXALL} skill levels in total. Lower another skill first.`); return; }
    if (n > 0) s[d.k] = n; else delete s[d.k];
    redraw(); again();
  },
  embark: () => {
    keep();
    const left = POINTS - spent(P.plan);
    if (left < 0) { toast('You spent too many points. Remove some goods, animals or skills.'); return; }
    if (!P.plan.goods.pick && !P.sure) { P.sure = 1; toast('You have no pick, so nobody can dig! Add one under Goods, or tap again to start anyway.', 1); return; }
    P.sure = 0;
    hideSheet();
    app.start(setup.world, setup.site, P.plan, P.name.trim() || placeName());
  },
});

// Legends browser: read the simulated history of the world.
import { getRef, PEOPLES, ageName, WW, WH } from './worldgen.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const rich = (w, t) => { let s = ''; let p = 0; const re = /\{(\w\d+)\}/g; let m; while ((m = re.exec(t))) { s += esc(t.slice(p, m.index)); const o = getRef(w, m[1]); let n = o ? o.n : '???'; if (m.index === 0) n = n[0].toUpperCase() + n.slice(1); s += `<a class="ref" data-a="ref" data-k="${m[1]}">${esc(n)}</a>`; p = re.lastIndex; } return s + esc(t.slice(p)); };
const TABS = [['events', 'Timeline'], ['c', 'Peoples'], ['s', 'Places'], ['f', 'Folk'], ['a', 'Relics'], ['b', 'Dreads'], ['w', 'Wars']];
let W0, SH, BK, st = { tab: 'events', page: 0, all: false }, hist = [];
export function legends(w, sheet, back) { W0 = w; SH = sheet; BK = back; hist = []; show('events'); }
const evs = l => l.map(e => `<div class="ev"><b>${e.y}</b>${rich(W0, e.t)}</div>`).join('') || '<p class="dim">Nothing recorded.</p>';
const tabs = () => TABS.map(([k, n]) => `<button data-a="ltab" data-k="${k}" class="${st.tab === k ? 'on' : ''}">${n}</button>`).join('');
const link = (k, o, sub) => `<button class="li" data-a="ref" data-k="${k}${o.id}"><span class="grow"><b>${esc(o.n)}</b><small>${sub}</small></span></button>`;
const civ = i => W0.civs[i].n, yrs = f => f.dead !== null ? `${f.born} to ${f.dead}` : `born ${f.born}`;
function show(tab, page = 0) {
  st.tab = tab; st.page = page; const w = W0, P = 60; let L, f;
  if (tab === 'events') { L = st.all ? w.events : w.events.filter(e => e.big); f = l => evs(l); } else if (tab === 'c') { L = w.civs; f = l => l.map(c => link('c', c, `${PEOPLES[c.p].n}, ${c.alive ? c.sites.map(i => w.sites[i]).filter(s => s.civ === c.id && s.pop > 0).length + ' settlements' : 'fallen'}`)).join(''); } else if (tab === 's') { L = w.sites.slice().sort((a, b) => b.pop - a.pop); f = l => l.map(s => link('s', s, s.pop ? `${s.kind} of ${s.pop}, ${esc(civ(s.civ))}` : `ruin, ${esc(s.how || '')}`)).join(''); }
  else if (tab === 'f') { L = w.figs.filter(q => q.role !== 'commoner').sort((a, b) => b.kills - a.kills || a.born - b.born); f = l => l.map(q => link('f', q, `${q.role}, ${yrs(q)}`)).join(''); } else if (tab === 'a') { L = w.relics; f = l => l.map(a => link('a', a, `${a.type}, made ${a.made}`)).join(''); } else if (tab === 'b') { L = w.beasts; f = l => l.map(b => link('b', b, `${b.body}, ${b.alive ? 'still abroad' : 'dead'}, ${b.kills} victims`)).join(''); } else { L = w.wars; f = l => l.map(v => link('w', v, `${v.start} to ${v.end ?? 'now'}, ${v.dead} dead`)).join(''); }
  const n = Math.max(1, Math.ceil(L.length / P));
  SH(`Legends of ${w.name}`, () => `${tab === 'events' ? `<div class="row" style="margin-bottom:6px"><span class="grow dim">Year ${w.year}, ${ageName(w)}</span><button data-a="lall" class="${st.all ? 'on' : ''}">Every event</button></div>` : ''}${f(L.slice(page * P, page * P + P)) || '<p class="dim">None.</p>'}${n > 1 ? `<div class="row" style="margin-top:10px"><button data-a="lpg" data-k="${page - 1}" ${page ? '' : 'disabled'}>‹ Earlier</button><span class="grow" style="text-align:center">${page + 1} / ${n}</span><button data-a="lpg" data-k="${page + 1}" ${page < n - 1 ? '' : 'disabled'}>Later ›</button></div>` : ''}`, { tall: true, back: BK, tabs: tabs() });
}
function entry(ref) {
  const w = W0, o = getRef(w, ref), k = ref[0]; if (!o) return; const r = (q, i) => i === null || i === undefined ? 'unknown' : rich(w, `{${q}${i}}`); let h = '';
  if (k === 'f') h = `<p>${o.role === 'commoner' ? 'One' : esc(o.role)} of the ${PEOPLES[o.p].n} of ${r('c', o.civ)}. Born in ${o.born}${o.dead !== null ? `, ${esc(o.how)} in ${o.dead}` : ', still living'}.${o.kills ? ` ${o.kills} notable kill${o.kills > 1 ? 's' : ''}.` : ''}</p>${o.parent !== null ? `<p>Child of ${r('f', o.parent)}.</p>` : ''}${o.spouse !== null ? `<p>Married to ${r('f', o.spouse)}.</p>` : ''}${o.kids.length ? `<p>Children: ${o.kids.map(q => r('f', q)).join(', ')}.</p>` : ''}`;
  if (k === 's') h = `<p>A ${o.kind} in ${esc(w.regions[w.region[o.at]].n)}, founded ${o.founded}. ${o.pop ? `Home to ${o.pop} of ${r('c', o.civ)}.` : `In ruins since ${o.ruin}: ${esc(o.how || '')}.`}</p>`;
  if (k === 'c') { const S = o.sites.map(i => w.sites[i]).filter(s => s.civ === o.id && s.pop > 0); h = `<p>A people of ${PEOPLES[o.p].n}. ${o.alive ? `Led by ${r('f', o.leader)}. ${S.reduce((a, s) => a + s.pop, 0)} souls.` : 'No more.'}</p>${S.length ? `<p>Settlements: ${S.map(s => r('s', s.id)).join(', ')}.</p>` : ''}`; }
  if (k === 'a') h = `<p>A ${o.type} made by ${r('f', o.maker)} in ${o.made}. ${o.state === 'held at' ? `Kept at ${r('s', o.at)}.` : `Hoarded by ${r('b', o.beast)}.`}</p>`;
  if (k === 'b') h = `<p>${esc(o.desc)}</p><p>${o.kills} victims. ${o.alive ? 'It still lives.' : `Dead${o.died ? ` since ${o.died}` : ''}.`}</p>`;
  if (k === 'w') h = `<p>${r('c', o.a)} against ${r('c', o.b)}, ${o.start} to ${o.end ?? 'the present'}. ${o.battles} battles, ${o.dead} dead.</p>`;
  const l = w.events.filter(e => e.t.includes(`{${ref}}`)); SH(o.n[0].toUpperCase() + o.n.slice(1), () => h + '<h3>History</h3>' + evs(l), { tall: true, back: 'lback', tabs: tabs() });
}
export function legendAction(a, k) { if (a === 'ltab') { hist = []; show(k); } else if (a === 'lall') { st.all = !st.all; show('events'); } else if (a === 'lpg') show(st.tab, +k); else if (a === 'ref') { hist.push(k); entry(k); } else if (a === 'lback') { hist.pop(); if (hist.length) entry(hist[hist.length - 1]); else show(st.tab, st.page); } else return false; return true; }

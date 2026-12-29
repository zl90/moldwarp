// Creatures that walk on two legs: the settlement’s peoples, traders, and vermin. 20×24 pixels, facing right.
import { FOLK } from '../data/creatures.js';
import { sprite, shade } from './paint.js';

const COATS = ['#a83c3c', '#3c6ca8', '#4a8c4c', '#c09030', '#7a4c9c', '#3c9090', '#b0603c', '#5c6c4c'];
const PINK = '#eaa39c', INK = '#120e18', WHITE = '#f4efe6', STEEL = '#c4ccd8';

// Each head is drawn in a 20×24 frame. The face looks right.
const HEAD = {
  mole(r, p) { r(6, 4, 9, 8, p.f); r(5, 6, 11, 5, p.f); r(7, 3, 6, 1, p.l); r(15, 8, 3, 3, p.f); r(17, 8, 2, 2, PINK); r(18, 7, 1, 1, PINK); r(12, 7, 1, 1, p.eye); r(8, 5, 4, 1, p.l); r(14, 11, 2, 1, p.d); },
  mouse(r, p) { r(4, 0, 5, 5, p.f); r(5, 1, 3, 3, PINK); r(11, 0, 5, 5, p.d); r(12, 1, 3, 3, PINK); r(6, 4, 9, 8, p.f); r(7, 4, 6, 1, p.l); r(14, 8, 3, 3, p.l); r(17, 8, 1, 1, PINK); r(12, 6, 2, 2, p.eye); r(12, 6, 1, 1, WHITE); r(15, 10, 4, 1, 'rgba(255,255,255,.4)'); },
  vole(r, p) { r(5, 2, 3, 3, p.d); r(12, 2, 3, 3, p.d); r(5, 4, 11, 8, p.f); r(6, 3, 8, 1, p.l); r(14, 7, 4, 4, p.l); r(17, 7, 1, 2, '#3a2820'); r(12, 6, 2, 2, p.eye); r(12, 6, 1, 1, WHITE); r(15, 11, 1, 1, '#e8c860'); },
  hedgehog(r, p) {
    r(3, 3, 9, 10, p.d); r(2, 5, 9, 7, p.d);
    for (let k = 0; k < 11; k++) r(2 + (k * 5) % 9, 2 + ((k * 3) % 10), 1, 2, '#e0d0a8');
    r(9, 5, 7, 7, '#d8b888'); r(9, 5, 7, 1, '#ecd4a8'); r(15, 8, 3, 2, '#d8b888'); r(18, 8, 1, 1, INK); r(12, 7, 2, 2, p.eye); r(12, 7, 1, 1, WHITE); r(7, 4, 2, 2, '#c09868');
  },
  squirrel(r, p) { r(6, 0, 2, 5, p.f); r(6, 0, 1, 2, p.d); r(12, 0, 2, 5, p.f); r(13, 0, 1, 2, p.d); r(6, 4, 9, 8, p.f); r(7, 4, 6, 1, p.l); r(13, 8, 4, 3, WHITE); r(16, 8, 1, 1, INK); r(12, 6, 2, 2, p.eye); r(12, 6, 1, 1, WHITE); r(14, 11, 2, 1, WHITE); },
  otter(r, p) { r(5, 4, 2, 2, p.d); r(13, 3, 2, 2, p.d); r(6, 3, 9, 9, p.f); r(5, 6, 11, 5, p.f); r(7, 3, 6, 1, p.l); r(13, 7, 5, 4, '#dcc4a0'); r(16, 7, 2, 1, INK); r(12, 5, 2, 2, p.eye); r(12, 5, 1, 1, WHITE); r(15, 9, 4, 1, 'rgba(255,255,255,.4)'); },
  badger(r, p) { r(5, 2, 2, 3, p.d); r(13, 2, 2, 3, p.d); r(6, 3, 10, 9, WHITE); r(5, 5, 11, 6, WHITE); r(7, 3, 2, 9, '#26242e'); r(12, 3, 2, 7, '#26242e'); r(15, 7, 3, 4, WHITE); r(17, 7, 1, 2, INK); r(12, 6, 1, 1, '#f8d878'); },
  hare(r, p) { r(6, 0, 2, 6, p.f); r(7, 0, 1, 5, PINK); r(10, 0, 2, 6, p.f); r(11, 1, 1, 4, PINK); r(6, 0, 2, 1, INK); r(10, 0, 2, 1, INK); r(6, 5, 9, 7, p.f); r(7, 5, 5, 1, p.l); r(14, 8, 3, 3, WHITE); r(16, 8, 1, 1, PINK); r(12, 7, 2, 2, p.eye); r(12, 7, 1, 1, WHITE); r(15, 11, 1, 1, WHITE); r(7, 9, 2, 2, p.l); },
  toad(r, p) { r(5, 5, 12, 7, p.f); r(7, 2, 3, 4, p.f); r(12, 2, 3, 4, p.f); r(8, 3, 2, 2, '#f0d850'); r(13, 3, 2, 2, '#f0d850'); r(9, 3, 1, 2, INK); r(14, 3, 1, 2, INK); r(6, 9, 11, 1, p.d); r(6, 6, 2, 1, p.l); r(10, 7, 1, 1, p.d); },
  rat(r, p) { r(5, 1, 3, 4, p.d); r(6, 2, 1, 2, PINK); r(11, 1, 3, 4, p.f); r(12, 2, 1, 2, PINK); r(6, 4, 8, 7, p.f); r(7, 4, 5, 1, p.l); r(13, 7, 4, 3, p.f); r(16, 8, 3, 2, p.l); r(18, 8, 1, 1, PINK); r(11, 6, 2, 1, '#ff4030'); r(16, 10, 1, 2, '#f0e0a0'); },
  weasel(r, p) { r(6, 2, 2, 2, p.d); r(12, 2, 2, 2, p.d); r(6, 3, 8, 7, p.f); r(7, 3, 5, 1, p.l); r(13, 6, 4, 3, p.f); r(12, 8, 4, 2, '#f0dcb8'); r(16, 6, 1, 1, INK); r(11, 5, 2, 1, '#ff4030'); r(7, 10, 6, 3, '#f0dcb8'); },
  fox(r, p) { r(5, 0, 1, 5, p.f); r(6, 1, 2, 4, p.f); r(5, 0, 1, 2, INK); r(12, 1, 2, 4, p.f); r(14, 0, 1, 4, p.f); r(14, 0, 1, 2, INK); r(5, 4, 10, 7, p.f); r(6, 4, 7, 1, p.l); r(10, 8, 6, 3, WHITE); r(14, 7, 4, 2, p.f); r(18, 7, 1, 1, INK); r(11, 6, 2, 1, '#ffe040'); r(5, 9, 3, 3, WHITE); },
  wildcat(r, p) { r(5, 1, 3, 4, p.f); r(12, 1, 3, 4, p.f); r(6, 2, 1, 2, PINK); r(13, 2, 1, 2, PINK); r(5, 4, 11, 8, p.f); r(6, 4, 1, 3, p.d); r(9, 4, 1, 2, p.d); r(12, 4, 1, 2, p.d); r(5, 8, 2, 1, p.d); r(13, 8, 4, 3, '#efe0c0'); r(16, 8, 1, 1, PINK); r(11, 6, 3, 1, '#a0ff50'); r(14, 11, 1, 2, WHITE); r(16, 11, 1, 2, WHITE); },
};
HEAD.stoat = HEAD.weasel;
const TAIL = {
  mouse(r) { r(2, 16, 1, 4, PINK); r(3, 19, 3, 1, PINK); r(1, 15, 1, 2, PINK); }, rat(r) { r(1, 15, 1, 5, '#c08890'); r(2, 20, 4, 1, '#c08890'); r(2, 14, 1, 2, '#c08890'); }, vole(r, p) { r(2, 18, 4, 1, p.d); r(1, 17, 1, 1, p.d); },
  squirrel(r, p) { r(1, 6, 5, 13, p.f); r(0, 8, 2, 8, p.f); r(2, 5, 3, 1, p.l); r(3, 7, 1, 10, p.l); r(4, 18, 3, 2, p.d); }, otter(r, p) { r(1, 19, 6, 3, p.f); r(0, 20, 2, 2, p.d); }, fox(r, p) { r(1, 13, 4, 6, p.f); r(0, 11, 3, 4, WHITE); r(3, 18, 4, 2, p.f); }, weasel(r, p) { r(2, 15, 2, 4, p.f); r(1, 13, 2, 2, INK); r(3, 18, 3, 1, p.f); }, wildcat(r, p) { r(1, 10, 2, 8, p.f); r(1, 9, 2, 2, INK); r(1, 13, 2, 1, p.d); r(2, 17, 5, 2, p.f); }, badger(r, p) { r(3, 17, 3, 2, p.l); },
};
TAIL.stoat = TAIL.weasel;
TAIL.hare = r => { r(2, 16, 3, 3, WHITE); r(3, 15, 2, 1, WHITE); };
const HAT = {
  1(r) { r(6, 3, 10, 1, '#5c3e26'); r(7, 1, 7, 2, '#8a6236'); r(7, 1, 7, 1, '#a87c48'); },
  2(r) { r(6, 2, 9, 2, '#c89a48'); r(6, 2, 9, 1, '#e8c070'); r(13, 0, 2, 3, WHITE); r(13, 0, 2, 1, '#ffb030'); },
  3(r) { r(5, 2, 10, 2, '#b04848'); r(4, 3, 2, 6, '#b04848'); r(5, 2, 10, 1, '#d06858'); r(4, 8, 1, 2, '#8c3838'); },
  4(r) { r(7, 0, 7, 3, '#2a2632'); r(5, 3, 11, 1, '#2a2632'); r(7, 2, 7, 1, '#b04848'); },
  5(r) { r(4, 3, 13, 1, '#e0c468'); r(7, 1, 7, 2, '#e0c468'); r(7, 2, 7, 1, '#5c8c4c'); r(12, 1, 2, 1, '#f080a0'); },
  7(r) { r(6, 2, 9, 2, '#4a2030'); r(5, 3, 11, 1, '#6c3048'); r(7, 0, 1, 3, '#d04040'); r(6, 0, 1, 2, '#ff6050'); },
};
const wood = '#8a6236';
const HELD = {
  spear(r, m) { r(17, 1, 1, 21, wood); r(16, 1, 3, 2, m); r(17, 0, 1, 1, m); }, sword(r, m) { r(17, 6, 1, 11, m); r(18, 7, 1, 9, shade(m, -.3)); r(16, 17, 4, 1, '#c8a040'); r(17, 18, 1, 2, wood); }, dagger(r, m) { r(17, 12, 1, 5, m); r(16, 17, 3, 1, '#c8a040'); },
  axe(r, m) { r(16, 5, 1, 16, wood); r(17, 5, 3, 5, m); r(19, 5, 1, 5, shade(m, .4)); }, maul(r, m) { r(16, 6, 1, 15, wood); r(14, 4, 6, 4, m); r(14, 4, 6, 1, shade(m, .4)); }, pick(r, m) { r(16, 5, 1, 16, wood); r(13, 5, 7, 1, m); r(12, 6, 2, 1, m); r(19, 6, 1, 2, m); }, whip(r) { r(16, 14, 2, 1, '#6c4830'); r(18, 11, 1, 3, '#6c4830'); r(19, 8, 1, 3, '#6c4830'); },
  bow(r) { r(14, 15, 6, 1, wood); r(18, 11, 1, 9, '#a87c48'); r(17, 11, 1, 1, '#a87c48'); r(17, 19, 1, 1, '#a87c48'); }, hoe(r) { r(16, 4, 1, 17, wood); r(17, 4, 3, 1, STEEL); }, hammer(r) { r(16, 11, 1, 8, wood); r(15, 9, 4, 3, '#707888'); }, bucket(r) { r(15, 18, 4, 4, wood); r(15, 18, 4, 1, '#70b0e0'); },
};
function body(r, p) {
  const { c } = p, l = shade(c, .25), d = shade(c, -.3);
  r(7, 20, 2, 3, p.legs); r(11, 20, 2, 3, p.legs); r(6, 22, 3, 1, p.feet); r(11, 22, 4, 1, p.feet);
  r(6, 12, 8, 8, c); r(5, 13, 10, 6, c); r(6, 12, 8, 1, l); r(10, 13, 1, 6, d); r(11, 14, 1, 1, '#ffe080'); r(11, 17, 1, 1, '#ffe080'); r(6, 19, 8, 1, d);
  if (p.dress) { r(5, 18, 10, 3, c); r(5, 20, 10, 1, d); r(7, 14, 5, 6, '#e8dcc4'); }
  if (p.mail) for (let k = 0; k < 12; k++) r(6 + (k * 3) % 8, 13 + ((k * 2) % 6), 1, 1, shade(c, -.35));
  r(3, 13, 2, 5, d); r(14, 13, 2, 5, l);
  if (p.big) { r(2, 16, 3, 4, PINK); r(2, 20, 1, 1, WHITE); r(4, 20, 1, 1, WHITE); r(14, 16, 4, 4, PINK); r(14, 20, 1, 1, WHITE); r(17, 20, 1, 1, WHITE); } else { r(3, 18, 2, 2, p.paw); r(14, 18, 2, 2, p.paw); }
}
function lying(r, p) {
  r(2, 17, 15, 5, p.f); r(4, 16, 8, 1, p.l); r(3, 18, 9, 5, p.c); r(3, 18, 9, 1, shade(p.c, .25)); r(13, 16, 5, 6, p.f); r(17, 18, 2, 2, p.big ? PINK : p.l); r(15, 18, 2, 1, INK);
}
const VERMIN = { thief: 'rat', snatcher: 'fox', weasel: 'weasel', rat: 'rat', foxguard: 'fox', stoat: 'stoat', wildcat: 'wildcat' };
const RAGS = { rat: '#6c5a40', weasel: '#5c4030', fox: '#4a4a5c', stoat: '#6a2c80', wildcat: '#5c3c2c' };
const TOOL = { dig: 'pick', chop: 'axe', farm: 'hoe', build: 'hammer', stone: 'hammer', weapon: 'hammer', armour: 'hammer', metal: 'hammer', carpentry: 'hammer', engrave: 'hammer', mechanic: 'hammer' };
export function lookOf(G, u) {
  const vermin = u.k === 'warlord' ? u.sp : VERMIN[u.k], peo = u.peo || (u.k === 'trader' ? 'toad' : 'mole'), mail = G.items.get(u.eq.mail) || G.items.get(u.eq.plate), w = G.items.get(u.eq.weapon);
  let tool = w ? w.t : '';
  if (!w && u.job && u.job.lab && u.job.type !== 'haul') tool = TOOL[u.job.lab] || '';
  return { sp: vermin || peo, vermin: !!vermin, husk: u.k === 'husk', ghost: u.k === 'ghost' || !!u.shade, col: u.col || 0, hat: u.child || vermin ? 0 : u.hat || 0, cap: u.k === 'stoat', fem: u.fem && u.k !== 'guest' && u.k !== 'ally', child: !!u.child, mail: !!mail, helm: !!u.eq.helm, shield: !!u.eq.shield, tool, asleep: !!u.asleep, mad: !!u.berserk, hum: !!u.hum, tint: u.k === 'trader' ? 4 : 0, wmat: w ? 1 : 0, lord: u.k === 'warlord' ? 1 : 0 };
}
export function folkSprite(o, flip) {
  const key = `F${Object.values(o).join()}${flip ? 'f' : ''}`;
  return sprite(key, (r0, x) => {
    if (flip) { x.translate(20, 0); x.scale(-1, 1); }
    const fur = FOLK[o.sp];
    let f = fur ? fur.fur[o.col % 6] : { rat: '#8c7c94', weasel: '#c87838', fox: '#e07828', stoat: '#e8dcc8', wildcat: '#b89c60', toad: '#7c9c44' }[o.sp];
    if (o.husk) f = '#7c9478';
    if (o.ghost) x.globalAlpha = .55;
    let c = COATS[(o.col * 5 + o.hat + o.tint) % COATS.length];
    if (o.vermin) c = RAGS[o.sp];
    if (o.mail) c = '#9ca4b4';
    if (o.husk) c = '#5c5c50';
    let eye = INK;
    if (o.mad || o.husk) eye = '#ff3828'; else if (o.hum) eye = '#70f0ff';
    const p = { f, l: shade(f, .2), d: shade(f, -.3), c, eye, legs: o.sp === 'badger' ? '#2c2a34' : shade(f, -.35), feet: o.sp === 'mole' ? PINK : shade(f, -.5), paw: ['mouse', 'rat'].includes(o.sp) ? PINK : shade(f, -.1), big: o.sp === 'mole', mail: o.mail, dress: o.fem && !o.mail && !o.vermin && !o.child };
    if (o.asleep) { lying(r0, p); return; }
    if (o.child) { x.translate(3, 7); x.scale(.7, .7); }
    if (o.lord) { r0(1, 11, 7, 11, '#7c1c28'); r0(1, 11, 1, 11, '#a83440'); r0(2, 21, 6, 1, '#4c1018'); }
    if (TAIL[o.sp]) TAIL[o.sp](r0, p);
    body(r0, p);
    if (o.lord) r0(5, 11, 10, 2, '#d8c8a8');
    HEAD[o.sp](r0, p);
    if (o.helm) { r0(6, 2, 10, 3, '#8c94a4'); r0(6, 2, 10, 1, STEEL); r0(6, 5, 2, 4, '#8c94a4'); r0(10, 0, 2, 2, '#c84040'); } else if (o.cap) HAT[7](r0); else if (HAT[o.hat]) HAT[o.hat](r0);
    if (o.lord) { r0(5, 0, 1, 3, '#e8dcc0'); r0(4, 0, 1, 2, '#e8dcc0'); r0(15, 0, 1, 3, '#e8dcc0'); r0(16, 0, 1, 2, '#e8dcc0'); r0(6, 3, 10, 1, '#d8a838'); }
    if (HELD[o.tool]) HELD[o.tool](r0, o.vermin ? '#b89858' : STEEL);
    if (o.shield) { r0(1, 13, 6, 7, wood); r0(2, 20, 4, 1, wood); r0(1, 13, 6, 1, '#b08850'); r0(3, 15, 2, 3, '#c8a040'); }
  }, 20, 24);
}

// The panels of the tapestry: small woven pictures of what happened here. 64×40 pixels each.
import { sprite, shade, canvas } from './paint.js';
import { folkSprite } from './folk.js';
import { hash2 } from '../rng.js';

const LINEN = '#d8c8a0', EDGE = ['#8c3434', '#34608c', '#3c7448', '#a07428', '#6c4484', '#2c7474'];
const SKY = '#9cb8c0', DUSK = '#5c5478', CAVE = '#4c4450', FIELD = '#7c9450', FLOOR = '#8c7048', WOOD = '#7c5430', STEEL = '#b8c0c8', RED = '#a83c34', GOLD = '#d8a838', WHITE = '#efe6cc', INK = '#2c2430';
const LOOK = { col: 0, hat: 0, tint: 0, tool: '', fem: false };
const VERMIN = new Set(['rat', 'weasel', 'fox', 'stoat', 'wildcat']);

// A small helper kit for each picture: r draws a block, who draws a member of the cast.
function kit(r, x, p) {
  const n = p.cast.length;
  return {
    r, p,
    land(sky, floor, y = 29) { r(4, 4, 56, 32, sky); r(4, y, 56, 36 - y, floor); r(4, y, 56, 1, shade(floor, .2)); },
    who(k, a, b, o = {}) { // the k-th named person, or nobody when the story has fewer
      const c = n ? p.cast[k % n] : { sp: 'mole', col: k };
      x.drawImage(folkSprite({ ...LOOK, ...c, vermin: VERMIN.has(c.sp), ...o }, !!o.flip), a, b);
    },
    foe(sp, a, b, o = {}) { x.drawImage(folkSprite({ ...LOOK, sp, vermin: true, tool: 'spear', ...o }, true), a, b); },
    hill(a, b, w, c) { for (let k = 0; k < w; k++) { const h = Math.round(Math.sin(k / w * Math.PI) * b); r(a + k, 29 - h, 1, h, c); } },
    star(a, b, c = GOLD) { r(a, b - 2, 1, 5, c); r(a - 2, b, 5, 1, c); r(a - 1, b - 1, 3, 3, c); },
    tree(a, b) { r(a + 3, b + 8, 2, 29 - b - 8, WOOD); r(a, b + 2, 8, 6, '#4c7040'); r(a + 1, b, 6, 10, '#4c7040'); r(a + 2, b + 1, 2, 3, '#7c9c58'); },
  };
}
const SCENE = {
  found({ r, land, who, hill, tree }) { land(SKY, FIELD); hill(8, 15, 44, '#8ca45c'); r(46, 7, 6, 6, GOLD); r(45, 9, 8, 2, GOLD); tree(6, 10); r(28, 19, 10, 10, INK); r(30, 17, 6, 2, INK); r(27, 18, 1, 11, WOOD); r(38, 18, 1, 11, WOOD); who(0, 14, 12, { tool: 'pick' }); who(1, 40, 12, { tool: 'pick', flip: true }); },
  blade({ r, land, who, star }) { land(CAVE, '#6c6470'); for (let k = 0; k < 5; k++) r(12 + k * 10, 4, 3, 25, '#5c5460'); r(40, 25, 16, 6, '#a8a4ac'); r(40, 25, 16, 1, WHITE); r(47, 7, 3, 16, STEEL); r(48, 7, 1, 16, WHITE); r(44, 21, 9, 2, GOLD); r(47, 23, 3, 3, WOOD); star(40, 9); star(56, 14); who(0, 12, 12); who(1, 25, 14); },
  lord({ r, land, foe, hill, p }) { land(DUSK, '#5c5040'); hill(4, 9, 56, '#4c4458'); for (let k = 0; k < 5; k++) { r(6 + k * 11, 8 + (k % 2) * 2, 1, 21, WOOD); r(7 + k * 11, 8 + (k % 2) * 2, 5, 4, RED); } const l = ['rat', 'weasel', 'fox', 'stoat', 'wildcat'], s = p.seed; foe(l[s % 5], 40, 11); foe(l[(s + 1) % 5], 6, 11); foe('stoat', 22, 8, { helm: true, mail: true, tool: 'axe', lord: 1 }); },
  oath({ r, land, who, star, tree }) { land(SKY, FIELD); tree(5, 9); tree(51, 9); who(0, 14, 12); who(1, 30, 12, { flip: true }); r(29, 26, 6, 2, WHITE); star(32, 9); },
  feast({ r, land, who }) { land('#6c5040', FLOOR); r(8, 6, 1, 6, INK); r(6, 11, 5, 3, GOLD); r(54, 6, 1, 6, INK); r(52, 11, 5, 3, GOLD); who(0, 8, 8); who(1, 24, 7); who(2, 40, 8, { flip: true }); r(6, 25, 52, 3, WHITE); r(6, 28, 52, 2, shade(WHITE, -.2)); r(9, 30, 2, 5, WOOD); r(53, 30, 2, 5, WOOD); r(12, 22, 8, 3, GOLD); r(14, 20, 4, 2, '#c07838'); r(28, 21, 5, 4, RED); r(43, 21, 9, 4, '#7c9450'); r(45, 20, 4, 1, '#c84838'); r(37, 22, 2, 3, STEEL); },
  raid({ r, land, who, foe }) { land('#8c7068', '#6c5c40'); r(4, 6, 56, 2, '#a88078'); who(0, 8, 12, { tool: 'spear', shield: true, helm: true }); foe('weasel', 24, 11, { tool: 'sword' }); foe('rat', 38, 13); r(29, 13, 1, 3, GOLD); r(27, 14, 5, 1, GOLD); },
  relic({ r, land, who, star }) { land('#5c4c6c', FLOOR); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; r(43 + Math.round(Math.cos(a) * 11), 15 + Math.round(Math.sin(a) * 9), 2, 2, GOLD); } star(43, 15, WHITE); r(38, 23, 12, 7, '#a8a4ac'); r(36, 22, 16, 2, '#c8c4cc'); r(40, 16, 8, 6, GOLD); r(42, 17, 3, 3, WHITE); who(0, 12, 12); },
  beast({ r, land, who }) { land('#4c3c4c', '#5c4c44'); r(32, 10, 22, 16, '#6c2c34'); r(28, 8, 12, 11, '#6c2c34'); r(26, 13, 5, 5, '#6c2c34'); r(50, 6, 4, 8, '#6c2c34'); r(30, 5, 2, 4, INK); r(36, 5, 2, 4, INK); r(30, 11, 3, 2, GOLD); r(27, 17, 2, 2, WHITE); r(31, 18, 2, 2, WHITE); r(34, 25, 4, 5, '#4c1c24'); r(47, 25, 4, 5, '#4c1c24'); for (let k = 0; k < 4; k++) r(38 + k * 4, 7, 2, 4, '#8c4048'); who(0, 6, 12, { tool: 'spear' }); },
  wed({ r, land, who, star }) { land('#b89c94', FIELD); for (let k = 0; k < 9; k++) { const a = Math.PI * (1 + k / 8), c = ['#d87888', WHITE, GOLD][k % 3]; r(31 + Math.round(Math.cos(a) * 20), 25 + Math.round(Math.sin(a) * 19), 3, 3, c); r(31 + Math.round(Math.cos(a) * 20), 28 + Math.round(Math.sin(a) * 19), 2, 2, '#4c7040'); } who(0, 14, 11, { hat: 1 }); who(1, 31, 11, { hat: 5, flip: true }); star(32, 13, '#d87888'); },
  birth({ r, land, who, star }) { land('#54688c', FLOOR); star(12, 9, WHITE); star(50, 8, WHITE); r(46, 14, 3, 1, WHITE); r(25, 23, 14, 5, WOOD); r(24, 21, 2, 8, shade(WOOD, .2)); r(38, 21, 2, 8, shade(WOOD, .2)); r(23, 29, 18, 1, shade(WOOD, -.3)); r(27, 21, 10, 3, WHITE); r(29, 18, 6, 4, '#8c7468'); r(33, 20, 1, 1, INK); who(0, 5, 12); who(1, 40, 12, { flip: true }); },
  war({ r, land, who }) { land('#a89474', '#6c7444'); r(38, 10, 20, 19, '#8c8890'); for (let k = 0; k < 5; k++) r(38 + k * 4, 7, 3, 3, '#8c8890'); r(45, 19, 6, 10, INK); r(47, 3, 1, 5, WOOD); r(48, 3, 6, 3, '#34608c'); who(0, 6, 12, { tool: 'spear', shield: true }); who(1, 19, 12, { tool: 'sword', helm: true }); },
  book({ r, land, who }) { land('#6c5848', FLOOR); r(5, 6, 14, 20, WOOD); for (let y = 0; y < 3; y++) for (let k = 0; k < 6; k++) r(6 + k * 2, 8 + y * 6, 1, 4, EDGE[(k + y) % 6]); r(34, 22, 22, 2, WOOD); r(36, 24, 2, 6, WOOD); r(52, 24, 2, 6, WOOD); r(40, 17, 6, 5, WHITE); r(47, 17, 6, 5, WHITE); r(46, 18, 1, 4, INK); for (let k = 0; k < 2; k++) { r(41, 18 + k * 2, 4, 1, INK); r(48, 18 + k * 2, 4, 1, INK); } r(55, 14, 1, 8, WHITE); r(55, 12, 1, 2, GOLD); who(0, 20, 11); },
  deep({ r, land, who, star }) { land('#2c2438', '#3c3448'); for (const [a, h] of [[8, 9], [18, 6], [50, 11], [40, 5]]) for (let k = 0; k < h; k++) r(a + (k >> 1), 4 + k, Math.max(1, 5 - k), 1, '#4c4058'); for (const [a, c] of [[40, '#5c8cc0'], [50, '#8c5ca0'], [8, '#5c8cc0']]) { r(a + 2, 22, 2, 7, WHITE); r(a, 19, 7, 3, c); r(a + 1, 18, 5, 1, c); } star(34, 12, '#70c8d8'); star(46, 13, '#70c8d8'); who(0, 18, 12, { tool: 'pick' }); r(37, 21, 3, 4, GOLD); },
  office({ r, land, who, star }) { land('#7c3c44', FLOOR); for (const a of [5, 51]) { r(a, 4, 8, 22, '#34608c'); r(a + 1, 4, 1, 21, '#5c88b0'); } r(24, 26, 16, 4, '#a8a4ac'); r(24, 26, 16, 1, WHITE); star(32, 8); who(0, 22, 5, { hat: 4 }); },
  child({ r, land, who, tree }) { land(SKY, FIELD); tree(50, 8); r(6, 14, 14, 15, '#a08458'); for (let k = 0; k < 8; k++) r(5 + k, 14 - k, 16 - k * 2, 1, RED); r(10, 21, 6, 8, INK); r(11, 21, 4, 8, GOLD); who(0, 21, 12); who(1, 34, 12, { child: true, flip: true }); },
  year({ r, land, who, star, tree }) { land(DUSK, FIELD); r(44, 7, 8, 8, WHITE); r(42, 6, 6, 7, DUSK); star(12, 9, WHITE); star(26, 7, WHITE); star(57, 20, WHITE); tree(6, 12); r(26, 20, 12, 9, '#a08458'); r(24, 18, 16, 2, RED); r(30, 23, 4, 6, GOLD); who(0, 40, 12, { flip: true }); },
  grave({ r, land, who, tree }) { land('#7c8894', '#5c7048'); tree(50, 7); r(26, 14, 12, 16, '#9c98a0'); r(27, 12, 10, 2, '#9c98a0'); r(26, 14, 1, 16, '#c0bcc4'); r(30, 17, 5, 1, INK); r(32, 15, 1, 7, INK); r(24, 29, 16, 2, '#6c5c44'); r(28, 27, 2, 3, '#d87888'); r(33, 27, 2, 3, WHITE); who(0, 6, 12); who(1, 37, 12, { flip: true }); },
  build({ r, land, who }) { land(SKY, FIELD); const S = '#a8a098', D = shade(S, -.3); r(32, 12, 24, 17, S); for (let k = 0; k < 6; k++) r(32 + k * 4, 9, 2, 3, S); r(48, 5, 8, 24, D); for (let k = 0; k < 3; k++) r(48 + k * 3, 4, 2, 2, D); r(51, 9, 2, 5, INK); r(39, 20, 6, 9, INK); r(41, 14, 2, 4, '#58a0d0'); for (let y = 15; y < 29; y += 4) for (let k = 0; k < 4; k++) r(33 + k * 6 + (y % 8 ? 0 : 2), y, 3, 1, D); r(27, 7, 1, 22, WOOD); r(30, 7, 1, 22, WOOD); for (let y = 9; y < 29; y += 3) r(27, y, 4, 1, WOOD); who(0, 8, 12, { tool: 'maul' }); r(5, 26, 4, 3, S); },
  leaf({ r, land, p }) { land('#c8b888', '#c8b888', 35); for (let k = 0; k < 7; k++) { const a = 7 + k * 8, b = 9 + (k % 2) * 12; r(a, b, 5, 6, ['#4c7040', '#a07428', '#8c3434'][k % 3]); r(a + 1, b - 1, 3, 8, ['#4c7040', '#a07428', '#8c3434'][k % 3]); r(a + 2, b + 6, 1, 4, WOOD); r(a + 5, b + 9, 3, 3, '#a87c48'); r(a + 5, b + 8, 3, 1, WOOD); } const s = 8 + p.seed % 44; r(s, 31, 7, 2, '#b88868'); r(s + 1, 28, 4, 3, '#8c5c40'); r(s + 2, 29, 1, 1, '#d8a878'); r(s + 6, 29, 1, 2, '#b88868'); },
};
const drawn = p => (SCENE[p.sc] ? p.sc : 'year');
const nameOf = p => `P${p.sc}|${p.seed}|${p.q}|${(p.cast || []).map(c => `${c.sp}${c.col}${c.hat}${c.fem ? 1 : 0}`).join()}`;
export const panelArt = p => sprite(nameOf(p), (r, x) => {
  const q = { ...p, cast: p.cast || [], seed: p.seed || 0 }, c = EDGE[q.seed % EDGE.length];
  r(0, 0, 64, 40, c);
  x.save(); x.beginPath(); x.rect(4, 4, 56, 32); x.clip();
  SCENE[drawn(p)](kit(r, x, q));
  x.restore();
  for (let k = 0; k < 16; k++) { r(k * 4 + 1, 1, 2, 2, k % 2 ? LINEN : GOLD); r(k * 4 + 1, 37, 2, 2, k % 2 ? GOLD : LINEN); }
  for (let k = 1; k < 9; k++) { r(1, k * 4 + 1, 2, 2, k % 2 ? LINEN : GOLD); r(61, k * 4 + 1, 2, 2, k % 2 ? GOLD : LINEN); }
  for (let b = 0; b < 40; b++) for (let a = b % 2; a < 64; a += 2) r(a, b, 1, 1, `rgba(${(a + b) % 4 ? '40,24,16' : '255,240,210'},${.1 + hash2(a, b, 3) * .08})`); // the weave
}, 64, 40);

// The same pictures in letters: 16 across and 5 down. @ and & stand for the people of the story.
const TEXT = {
  found: ['  ☼             ', '     ▲▲▲▲       ', '   ▲▲▲▲▲▲▲▲  ♣  ', '  @\\ ▲▲∩▲▲ /&   ', '""""""""""""""""'], blade: ['║ ║ ║ ║ ║    ✶  ', '║ ║ ║ ║ ║   │   ', '║ ║ ║ ║ ║   │   ', '    @  &   ─┼─  ', '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓'], lord: ['⚑    ⚑    ⚑    ⚑', '│    │    │    │', '      ▲▲▲       ', ' r/  w/ Y/  f/  ', '................'], oath: ['       ✶        ', ' ♣           ♣  ', ' ♣           ♣  ', '     @ ══ &     ', '""""""""""""""""'],
  feast: ['  ¡          ¡  ', '                ', '   @   &   @    ', ' ═%═∪═♣═%═∪═♣═  ', ' ║            ║ '], raid: ['                ', '    /     /  /  ', '  @/ ✶ w/  r/   ', ' ♦              ', '................'], relic: ['     \\  │  /    ', '      \\ │ /     ', '   @  ─ ☼ ─     ', '       ╔═╗      ', '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓'], beast: ['        /\\_/\\   ', '   /   ( ◦ ◦ )  ', ' @/     \\ww/███ ', '         ███ ██ ', '................'],
  wed: ['    ✿ ✿ ✿ ✿     ', '  ✿         ✿   ', ' ✿    ♥      ✿  ', '     @ &        ', '""""""""""""""""'], birth: [' ·    ✶      ·  ', '    ·      ·    ', '  @   ╲◦╱   &   ', '      ╰─╯       ', '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓'], war: ['         ⚑      ', '   /  / ╦╩╦╩╦   ', ' @/ &/  ║ ║ ║   ', '        ║ ∩ ║   ', '""""""""""""""""'], book: ['╔════╗          ', '║≣≣≣≣║      ¡   ', '║≣≣≣≣║ @ ▐██▌   ', '║≣≣≣≣║  ══════  ', '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓'],
  deep: ['▼ ▼  ▼▼   ▼  ▼▼ ', '       ♦     ♦  ', '  ♠  @\\   ♠   ♠ ', '  │       │   │ ', '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓'], office: ['║║     ✶     ║║ ', '║║           ║║ ', '║║     @     ║║ ', '║║   ▄███▄   ║║ ', '▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓'], child: ['   ▲            ', '  ▲▲▲        ♣  ', ' ▲▲▲▲▲       ♣  ', ' ║ ∩ ║  @ &  │  ', '""""""""""""""""'], year: [' ·   ✶     )  · ', '    ·    ·      ', ' ♣    ▲▲▲       ', ' │    ║∩║    @  ', '""""""""""""""""'],
  build: ['         . . ▄█▄', ' ♣     █▄█▄█▄█¦█', '    @  █ ◊ ◊ ███', '  ▄ /  █  ∩  ███', '""""""""""""""""'],
  grave: ['             ♣  ', '      ╔═╗    ♣  ', '      ║+║    ♣  ', '   @  ║ ║  &    ', '""""""✿""✿""""""'], leaf: ['♣  ◦  ♠  ◦  ♣  ◦', '  ◦  ♣  ◦  ♠  ◦ ', '♠  ◦  ♣  ◦  ♠  ◦', '  ◦  ♠  ◦  ♣  ◦ ', '        @/      '],
};
export function panelText(p, letter) {
  const c = p.cast || [], a = c[0] ? letter(c[0]) : 'm', b = c[1] ? letter(c[1]) : a;
  return TEXT[drawn(p)].map(l => l.replaceAll('@', a).replaceAll('&', b));
}
const INKS = [['"♣♠', '#80b060'], ['✶☼¡⚑♥✿◦%', '#f0c860'], ['▓▒█▄.║╔╗═╦╩╚╝', '#a09080'], ['rwfY/', '#e07860'], ['♦∩+│─┼', '#90c0e0']];
const inkOf = ch => { const i = INKS.find(q => q[0].includes(ch)); return i ? i[1] : '#f0e0c0'; };
export function panelGlyphs(p, letter) {
  const cv = canvas(192, 120), x = cv.getContext('2d');
  x.fillStyle = '#0c0a10'; x.fillRect(0, 0, 192, 120);
  x.strokeStyle = EDGE[(p.seed || 0) % EDGE.length]; x.lineWidth = 4; x.strokeRect(2, 2, 188, 116);
  x.font = 'bold 17px "DejaVu Sans Mono", Menlo, Consolas, "Roboto Mono", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  panelText(p, letter).forEach((l, b) => [...l].forEach((ch, a) => { if (ch !== ' ') { x.fillStyle = inkOf(ch); x.fillText(ch, 13 + a * 11.1, 18 + b * 21); } }));
  return cv;
}
// The tapestry on the map: 48×16. Each panel is a block of its own colors, in the order it was hung.
const TONE = { build: ['#7c9450', '#a8a098'], found: ['#7c9450', '#9cb8c0'], blade: ['#4c4450', '#b8c0c8'], lord: ['#5c5478', '#a83c34'], oath: ['#7c9450', '#efe6cc'], feast: ['#8c7048', '#d8a838'], raid: ['#6c5c40', '#a83c34'], relic: ['#5c4c6c', '#d8a838'], beast: ['#4c3c4c', '#a83c34'], wed: ['#b89c94', '#d87888'], birth: ['#54688c', '#efe6cc'], war: ['#6c7444', '#8c8890'], book: ['#6c5848', '#efe6cc'], deep: ['#2c2438', '#5c8cc0'], office: ['#7c3c44', '#d8a838'], child: ['#7c9450', '#d8a838'], year: ['#5c5478', '#efe6cc'], grave: ['#7c8894', '#5c7048'], leaf: ['#c8b888', '#4c7040'] };
export const tapestryArt = panels => sprite(`H${(panels || []).map(p => drawn(p)).join()}`, r => {
  r(0, 0, 48, 2, '#6c4828'); r(0, 0, 48, 1, '#a87c48'); r(0, 0, 1, 3, GOLD); r(47, 0, 1, 3, GOLD);
  r(1, 2, 46, 12, '#8c3434'); r(2, 3, 44, 10, LINEN);
  for (let k = 0; k < 23; k++) r(1 + k * 2, 14, 1, 2, k % 2 ? GOLD : '#8c3434');
  (panels || []).slice(0, 12).forEach((p, k) => {
    const [a, b] = TONE[drawn(p)], x = 3 + (k % 6) * 7, y = 3 + (k / 6 | 0) * 5;
    r(x, y, 6, 4, a); r(x + 1, y + 2, 1, 2, b); r(x + 4, y + 1, 1, 3, b); r(x + 2, y, 2, 1, b);
  });
}, 48, 16);

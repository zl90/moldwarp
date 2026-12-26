// Runs the same burrow and the same battle in Node, Chrome, Firefox and WebKit, and compares every bit of the state.
// In a shared realm each device works out the fights by itself, so one different rounding would split the players.
// Needs `npm run pages` in another terminal, and `npx playwright install firefox webkit`.
//   node scripts/engines.mjs [address] [ticks, 6000]
import { chromium, firefox, webkit } from 'playwright';

const address = process.argv[2] || 'http://localhost:8080/', ticks = Number(process.argv[3]) || 6000;
async function play(base, n) { // this very function runs in every engine
  const at = f => import(`${base}${f}`), { realm, player, goodSpot, enter, arm, begin, turn } = await at('test/realm-kit.js'), { pack, unpack } = await at('src/realm/pack.js'), { strip, revive } = await at('src/sim/core.js'), { tick } = await at('src/sim/sim.js');
  const digest = o => { const b = pack(o); let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return `${b.length}:${(h >>> 0).toString(16)}`; };
  if (!globalThis.start) { // the first engine makes the states, and the others get them
    const { C, R, w } = realm({}, 4), a = await player(C, 'Ashdown', goodSpot(R, w)), out = {};
    arm(C, a.side, 20);
    await enter(C, a); begin(a); await turn(C, [a], 30);
    const War = await at('src/realm/war.js');
    War.sendRaid(C, R.sides[a.side], 24, 3);
    for (let k = 0; k < 6000 && !C.burrow(a.side).G.raid; k++) C.step();
    out.burrow = pack(strip(C.burrow(a.side).G));
    const { newField, join } = await at('src/sim/field.js'), { hordeMen } = await at('src/realm/men.js'), { makeRng } = await at('src/rng.js');
    let id = 5000;
    const rng = makeRng(9), sides = { 1: { id: 1, n: 'Reds', col: '#f66', team: 'a' }, 2: { id: 2, n: 'Blues', col: '#66f', team: 'b' } }, G = newField(w, 700, { sides });
    join(G, { host: 11, side: 1, dx: -1, dy: 0, bands: [{ n: 'Red band', men: hordeMen(rng, () => id++, 26, 'fox', 4) }] });
    join(G, { host: 12, side: 2, dx: 1, dy: 0, bands: [{ n: 'Blue band', men: hordeMen(rng, () => id++, 26, 'rat', 4) }] });
    out.battle = pack(strip(G));
    globalThis.start = out;
  }
  const seen = {};
  for (const k in globalThis.start) { const G = revive(unpack(globalThis.start[k])); seen[k] = []; for (let t = 1; t <= n && !G.over; t++) { tick(G); if (t % 100 === 0) seen[k].push(digest(strip(G))); } seen[k].push(`blows ${G.combat ? G.combat.length : 0}, dead ${G.units.length}`); }
  return seen;
}
const mine = await play(new URL('..', import.meta.url).href, ticks), start = {};
for (const k in globalThis.start) start[k] = Buffer.from(globalThis.start[k]).toString('base64');
console.log(`node ${process.version}: ${Object.entries(mine).map(([k, l]) => `${k}, ${l.at(-1)}`).join('; ')}`);
let bad = 0;
for (const [name, type, o] of [['chrome', chromium, { channel: 'chrome' }], ['firefox', firefox, {}], ['webkit', webkit, {}]]) {
  const b = await type.launch(o), p = await b.newPage();
  await p.goto(`${address}manifest.webmanifest`).catch(() => {});
  await p.goto(address);
  await p.evaluate(s => { globalThis.start = {}; for (const k in s) globalThis.start[k] = Uint8Array.from(atob(s[k]), c => c.charCodeAt(0)); }, start);
  const theirs = await p.evaluate(`(${play})(${JSON.stringify(address)}, ${ticks})`);
  for (const k in mine) { const d = mine[k].findIndex((h, i) => h !== theirs[k][i]); if (d >= 0) bad++; console.log(`${d < 0 ? 'ok  ' : 'FAIL'} ${name}, ${k}: ${d < 0 ? `the same for ${mine[k].length - 1} checks` : `different after ${(d + 1) * 100} ticks`}`); }
  await b.close();
}
process.exit(bad ? 1 : 0);

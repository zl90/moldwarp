// The map of the world through the years, with a chart of all inhabitants.
import { $, sheet, btn } from './dom.js';
import { ic } from './glyphs.js';
import { WorldMap } from './worldmap.js';
import { PEOPLES } from '../world/peoples.js';
import { T, evs, num } from './talebits.js';

let timer = null, toggle = () => {};
export const stopReplay = () => { clearInterval(timer); timer = null; };
export const playReplay = () => toggle();

export function replay(title, o) {
  stopReplay();
  const w = T.w, last = w.snaps.length - 1;
  let k = last, map = null;
  sheet(title, () => `<p class="dim">Press play to watch the towns grow and fall. Each colour is one kind of animal.</p><canvas id="rmap" class="wmap"></canvas><div class="row" style="margin:8px 0">${btn(ic('play'), 'lplay', { cls: 'pri', aria: 'Play or pause' })}<input id="rs" type="range" class="grow" min="0" max="${last}" value="${k}" aria-label="Year"><b id="ry" class="gold"></b></div><h3>Inhabitants of each kind</h3><canvas id="rch" style="width:100%;height:130px"></canvas><div id="rl" class="legend"></div><h3 id="rt"></h3><div id="re"></div>`, {
    ...o, tall: true,
    after() {
      map = new WorldMap($('#rmap'), w);
      map.layer = 'civ'; map.resize();
      $('#rs').oninput = e => { k = +e.target.value; upd(); };
      upd();
    },
  });
  function upd() {
    const s = w.snaps[k], prev = k ? w.snaps[k - 1].y : -1;
    if (!$('#ry')) { stopReplay(); return; }
    map.snap = s; map.draw();
    $('#ry').textContent = `Year ${s.y}`; $('#rs').value = k;
    $('#rt').textContent = k ? `Years ${prev + 1} to ${s.y}` : 'Year 0';
    $('#re').innerHTML = evs(w.events.filter(e => e.big && e.y > prev && e.y <= s.y).slice(0, 12));
    chart(w, k);
  }
  toggle = () => {
    if (timer) { stopReplay(); return; }
    if (k >= last) k = -1;
    timer = setInterval(() => { k++; upd(); if (k >= last) stopReplay(); }, 420);
  };
}
function chart(w, mark) {
  const c = $('#rch'), r = Math.min(3, window.devicePixelRatio || 1), W = c.width = c.clientWidth * r, H = c.height = c.clientHeight * r, x = c.getContext('2d'), P = Object.keys(PEOPLES);
  const rows = w.snaps.map(s => { const o = {}; for (const [, cv, n] of s.s) o[w.civs[cv].p] = (o[w.civs[cv].p] || 0) + n; return o; });
  const tot = rows.map(o => P.reduce((a, p) => a + (o[p] || 0), 0)), max = Math.max(1, ...tot), X = i => (rows.length > 1 ? i / (rows.length - 1) * W : 0), Y = v => H - v / max * (H - 16 * r);
  const base = rows.map(() => 0);
  for (const p of P) {
    x.fillStyle = PEOPLES[p].c;
    x.beginPath();
    rows.forEach((o, i) => x.lineTo(X(i), Y(base[i] + (o[p] || 0))));
    for (let i = rows.length - 1; i >= 0; i--) x.lineTo(X(i), Y(base[i]));
    x.fill();
    rows.forEach((o, i) => { base[i] += o[p] || 0; });
  }
  x.fillStyle = window.getComputedStyle(c).color; x.fillRect(X(mark) - r / 2, 0, r * 1.5, H);
  x.font = `800 ${13 * r}px "Alegreya Sans", sans-serif`; x.fillText(`${num(tot[mark])} in all`, Math.min(W - 94 * r, X(mark) + 5 * r), 12 * r);
  $('#rl').innerHTML = P.map(p => `<span><i style="background:${PEOPLES[p].c}"></i>${PEOPLES[p].n} ${num(rows[mark][p] || 0)}</span>`).join('');
}

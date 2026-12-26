// What the interface shares: the running game, the view, and hooks that main.js fills in.
import { TPD, DPS, SEASONS } from '../data.js';
export const V = { x: 0, y: 0, z: 23, css: 26, ts: 26, w: 0, h: 0, ascii: false, frac: 0, sel: 0, rect: null, mark: null, zones: false, zone: 0, follow: 0, tool: null, plan: null, team: '', troop: false, autoPause: true, bark: 'birch', peers: [], glow: [] };
export const app = { G: null, V, link: null, paused: true, solo: () => false, goto() {}, zoom() {}, look() {}, save() {}, leaveGame() {}, savePrefs() {}, setTool() {}, inspect() {}, start() {} };
export const fmtDay = t => { const d = Math.floor(t / TPD); return `${d % DPS + 1} ${SEASONS[Math.floor(d / DPS) % 4]}`; };
export function num(n) {
  if (n >= 999500) return `${(n / 1e6).toFixed(1)}m`;
  return n >= 10000 ? `${Math.round(n / 1000)}k` : Math.round(n).toLocaleString('en');
}

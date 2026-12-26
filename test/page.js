// A realm inside the page itself, for the browser checks only. The checks can then change it from within, stop its clock and
// hurry it, while the page believes that it speaks to a server. Players never meet this file, and no server hands it out.
import { Core } from '../src/realm/core.js';
import { makeRealm } from '../src/realm/make.js';
import { playersOf } from '../src/realm/state.js';
import { Link, localWire } from '../src/net/link.js';
import { useWorld } from '../src/world/dims.js';
import { memory, arm } from './realm-kit.js';

export async function realmHere({ seed = 5, name = 'The Testing Fells', rules = {} } = {}) {
  const app = window.moldwarp, { world, R } = makeRealm({ id: 'here', name, seed, rules: { pvp: false, size: 'pocket', years: 100, cap: 100, window: 600, ...rules } }), io = memory();
  useWorld(world);
  const core = window.core = new Core(R, world, io);
  window.pace = v => { core.R.speed = v; };
  window.arm = n => { arm(core, app.link.side, n); app.link.wire.send({ k: 'sync' }); return app.link.side; };
  window.home = () => core.burrow(app.link.side).G;
  window.sync = () => app.link.wire.send({ k: 'sync' });
  setInterval(() => core.step(), 100);
  window.comeIn = () => { const me = playersOf(R)[0], link = new Link(localWire(core, me ? me.id : 0)); app.begin(link); link.wire.open(link); };
  window.comeIn();
}

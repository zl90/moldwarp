// Every change that the player makes goes through here, by name. In a game on this device it happens at once.
// In a shared realm it travels to the core of the realm, and comes back at the tick at which every copy carries it out.
import { carryOut, forHosts } from '../sim/orders.js';
import { app } from './state.js';
import { redraw, toast } from './dom.js';

export const ours = () => !app.link || (!!app.link.room && app.link.room.kind === 'burrow' && app.link.room.side === app.link.side);
// `then` gets what the order returned. Without it, the open page is drawn again.
export function act(name, a = {}, then = redraw) {
  if (!app.G) return;
  if (!app.link) { then(carryOut(app.G, name, a)); return; }
  if (!ours() && !forHosts(name)) { toast('This is not your burrow. You can only look.'); return; }
  if (app.offline()) { toast('There is no connection, so nobody heard that. Wait until you are back.', 1); return; }
  app.link.order(name, a, r => { if (app.G) then(r); });
}

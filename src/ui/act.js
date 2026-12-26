// Every change that the player makes goes through here, by name.
// It travels to the core of the realm, and comes back at the tick at which every copy carries it out.
import { forHosts } from '../sim/orders.js';
import { app } from './state.js';
import { redraw, toast } from './dom.js';

export const ours = () => !!app.link && (!!app.link.room && app.link.room.kind === 'burrow' && app.link.room.side === app.link.side);
// `then` gets what the order returned. Without it, the open page is drawn again.
export function act(name, a = {}, then = redraw) {
  if (!app.G || !app.link) return;
  if (!ours() && !forHosts(name)) { toast('You are a guest here, and can only look.'); return; }
  if (app.offline()) { toast('There is no connection, so nobody heard that. Wait until you are back.', 1); return; }
  app.link.order(name, a, r => { if (app.G) then(r); });
}

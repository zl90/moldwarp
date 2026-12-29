// Every change that the player makes goes through here, by name.
// It travels to the core of the realm, and comes back at the tick at which every copy carries it out.
import { forHosts } from '../sim/orders.js';
import { app } from './state.js';
import { redraw, toast, sheetState } from './dom.js';

export const ours = () => !!app.link && (!!app.link.room && app.link.room.kind === 'burrow' && app.link.room.side === app.link.side);
// `then` gets what the order returned. Without it, the open page is drawn again.
export function act(name, a = {}, then = redraw) {
  if (!app.G || !app.link) return;
  if (!ours() && !forHosts(name)) { toast('This is not your burrow, so you can only look around.'); return; }
  if (app.offline()) { toast('You are offline, so nothing changed. Try again when you are connected.', 1); return; }
  app.link.order(name, a, r => { if (app.G) then(r); });
}
// In the burrow of somebody else every page can be read, but the buttons that change something are switched off.
const CHANGES = new Set(('unmark iforbid idump imelt bcancel bundo block bpull bring bstill bchan bplate bcrank bstop btame bfree bslab bunshow bshow bwant bowner bgive oadd odel oup oedit omode onum omat opause omaster omast '
  + 'zcat zcats zqual zprio zcrop zgod zpen zherd zward zwake zstill zdel zgrow uname unamed ulab uall ubest usquad usq uward uwd ukill upen ucull udrill whold wskip wmend whands worder wname wdrop').split(' '));
sheetState.guard = body => {
  if (!app.G || !app.link || !app.link.room || ours()) return;
  const l = [...body.querySelectorAll('[data-a]')].filter(e => CHANGES.has(e.dataset.a));
  for (const e of l) e.disabled = true;
  if (l.length) body.insertAdjacentHTML('afterbegin', '<p class="dim">This is not your burrow. You can look around, but you cannot change anything.</p>');
};

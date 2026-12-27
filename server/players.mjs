// Who plays on this server. The directory says who somebody is. This file only remembers which burrow is theirs, and gives each
// device a pass, so that a player whose line broke comes back even while the directory is away.
import { createHash, randomBytes } from 'node:crypto';

const DAY = 24 * 3600 * 1000, DEVICES = 10, hashOf = t => createHash('sha256').update(t).digest('hex');
export class Players {
  constructor(folder) { this.folder = folder; this.all = Object.create(null); this.passes = new Map(); }
  async ready() {
    const now = Date.now();
    for (const [id, p] of Object.entries(await this.folder.json('players.json', {}))) {
      p.passes = p.passes.filter(q => q[1] > now);
      if (!p.side && !p.passes.length) continue; // somebody who only looked around
      this.all[id] = p;
      for (const [h] of p.passes) this.passes.set(h, id);
    }
    return this;
  }
  async again() { // the file changed, because the server has a new world. Everybody who is here now stays the same person
    const l = await this.folder.json('players.json', {});
    for (const id in this.all) this.all[id].side = l[id] ? l[id].side : 0;
    for (const id in l) if (!this.all[id]) { this.all[id] = l[id]; for (const [h] of l[id].passes) this.passes.set(h, id); }
  }
  save() { return this.folder.saveJson('players.json', this.all); }
  welcome({ id, name }) { // somebody with a true ticket
    const p = this.all[id] = this.all[id] || { id, side: 0, passes: [] }, pass = randomBytes(32).toString('hex'), h = hashOf(pass);
    p.n = name; p.passes.push([h, Date.now() + DAY]); this.passes.set(h, id);
    while (p.passes.length > DEVICES) this.passes.delete(p.passes.shift()[0]);
    this.save().catch(() => {});
    return { player: p, pass };
  }
  known(pass) {
    const h = typeof pass === 'string' ? hashOf(pass) : '', p = this.all[this.passes.get(h)], q = p && p.passes.find(o => o[0] === h);
    return q && q[1] > Date.now() ? { player: p } : { why: 'Please sign in again.' };
  }
}

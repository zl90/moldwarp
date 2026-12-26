// The accounts of the directory: a name, a password that is kept only as a salted hash, and the burrows of each player by server.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt), hashOf = t => createHash('sha256').update(t).digest('hex'), KEYS = 20; // devices that stay signed in to one account
export class Accounts {
  constructor(folder) { this.folder = folder; this.all = {}; this.tokens = new Map(); }
  async ready() {
    this.all = Object.assign(Object.create(null), await this.folder.json('accounts.json', {}));
    for (const [k, a] of Object.entries(this.all)) for (const t of a.tokens) this.tokens.set(t, k);
    return this;
  }
  save() { return this.folder.saveJson('accounts.json', this.all); }
  async make(name, pass) {
    const n = (typeof name === 'string' ? name : '').trim(), k = n.toLowerCase();
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{1,18}[\p{L}\p{N}]$/u.test(n)) return { why: 'Your name needs 3 to 20 letters or numbers.' };
    if (typeof pass !== 'string' || pass.length < 8 || pass.length > 200) return { why: 'Your password needs at least 8 characters.' };
    if (this.all[k]) return { why: 'That name is taken. Choose another name. If it is yours, tap Sign in.' };
    const salt = randomBytes(16).toString('hex'), hash = (await derive(pass, salt, 32)).toString('hex');
    if (this.all[k]) return { why: 'That name is taken. Choose another name. If it is yours, tap Sign in.' };
    this.all[k] = { id: randomBytes(9).toString('base64url'), n, salt, hash, tokens: [], homes: {}, made: new Date().toISOString().slice(0, 10) };
    return this.token(k);
  }
  async enter(name, pass) {
    const k = (typeof name === 'string' ? name : '').trim().toLowerCase(), a = this.all[k], salt = a ? a.salt : '00', got = await derive((typeof pass === 'string' ? pass : '').slice(0, 200), salt, 32);
    if (!a || !timingSafeEqual(got, Buffer.from(a.hash, 'hex'))) return { why: 'The name or the password is wrong. If you are new here, tap Create account.' };
    return this.token(k);
  }
  async token(k) {
    const t = randomBytes(32).toString('hex'), h = hashOf(t), a = this.all[k];
    a.tokens.push(h); this.tokens.set(h, k);
    while (a.tokens.length > KEYS) this.tokens.delete(a.tokens.shift());
    await this.save(); // an account that was promised must be there after a crash
    return { token: t, account: a };
  }
  known(token) { const k = typeof token === 'string' && this.tokens.get(hashOf(token)); return k ? { account: this.all[k] } : { why: 'Please sign in again.' }; }
  async forget(token) { if (typeof token !== 'string') return; const h = hashOf(token), k = this.tokens.get(h); if (!k) return; this.tokens.delete(h); this.all[k].tokens = this.all[k].tokens.filter(t => t !== h); await this.save(); }
}

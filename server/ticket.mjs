// Tickets. A player signs in at the directory, and the directory writes a ticket for one server. The server knows the public key
// of the directory, so it can tell a true ticket from a false one without asking anybody. No server ever sees a password.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';

export const LIFE = 60000; // how long a ticket is good for
const SLACK = 120000; // the clocks of two machines are never quite the same
const text = b => Buffer.from(b).toString('base64url');
export function newKeys() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { secret: text(privateKey.export({ type: 'pkcs8', format: 'der' })), open: text(publicKey.export({ type: 'spki', format: 'der' })) };
}
export const markOf = open => (open ? createHash('sha256').update(open).digest('hex').slice(0, 12) : ''); // a short name for a key
export function writeTicket(secret, { id, name, server }, now = Date.now()) {
  const body = text(JSON.stringify({ i: id, n: name, s: server, e: now + LIFE, j: randomBytes(12).toString('base64url') }));
  return `${body}.${text(sign(null, Buffer.from(body), createPrivateKey({ key: Buffer.from(secret, 'base64url'), type: 'pkcs8', format: 'der' })))}`;
}
// used: the tickets that were shown before, each with the time at which it can be forgotten
export function readTicket(ticket, open, server, used, now = Date.now()) {
  const no = { why: 'Your pass for this server is not valid. Go back to the list of servers and try again.' };
  if (typeof ticket !== 'string' || ticket.length > 1000 || !open) return no;
  const [body, mark, more] = ticket.split('.');
  let t;
  try {
    if (more !== undefined || !mark || !verify(null, Buffer.from(body), createPublicKey({ key: Buffer.from(open, 'base64url'), type: 'spki', format: 'der' }), Buffer.from(mark, 'base64url'))) return no;
    t = JSON.parse(Buffer.from(body, 'base64url'));
  } catch { return no; }
  if (t.s !== server || typeof t.i !== 'string' || typeof t.n !== 'string' || typeof t.j !== 'string') return no;
  if (!(t.e + SLACK > now) || t.e > now + LIFE + SLACK) return { why: 'Your pass for this server is too old. Choose the server again. If this happens again, the clock of the server is wrong.' };
  for (const [j, e] of used) if (e < now) used.delete(j);
  if (used.has(t.j)) return no;
  used.set(t.j, t.e + SLACK);
  return { id: t.i, name: t.n };
}

// The beacon: how servers and directories on the same network find each other. Each one says every two seconds that it is there.
// It uses the multicast group and also a broadcast, because many home routers pass on only one of the two.
import dgram from 'node:dgram';
import { networkInterfaces } from 'node:os';

const GROUP = '239.255.77.87', PORT = 48787, EVERY = 2000;
const four = a => a.split('.').map(Number);
const broadcastOf = i => { const m = four(i.netmask); return four(i.address).map((n, k) => n | (~m[k] & 255)).join('.'); };
export const faces = () => Object.values(networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal && i.netmask !== '255.255.255.255'); // a tunnel is not a neighborhood
export const lanAddress = () => { const l = faces().map(i => i.address); return l.find(a => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a)) || l[0] || ''; };

// say: what to call out, or null to listen only. hear(message, address): somebody was heard.
export function beacon({ say = null, hear = () => {}, port = PORT, log = () => {} }) {
  const mouths = new Map(), ear = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let shut = false, timer = 0;
  const calm = s => s.on('error', () => {}); // a network can go away at any time, and the next round tries again
  ear.on('error', e => log(`The local network cannot be heard: ${e.message}`));
  ear.on('message', (b, from) => {
    if (b.length > 400) return;
    let m;
    try { m = JSON.parse(b); } catch { return; }
    if (m && m.moldwarp === 1 && typeof m.kind === 'string' && Number.isInteger(m.port) && m.port > 0 && m.port < 65536) hear(m, from.address);
  });
  ear.bind(port, () => { if (!shut) round(); });
  function join(at) { try { ear.addMembership(GROUP, at); } catch { /* it is a member already, or the network is gone */ } }
  function mouth(i) {
    const s = calm(dgram.createSocket('udp4')), o = { s, ready: false, to: i.internal ? null : broadcastOf(i) };
    s.bind(0, i.address, () => { try { s.setBroadcast(true); s.setMulticastInterface(i.address); s.setMulticastTTL(1); o.ready = true; } catch { /* gone again */ } });
    return o;
  }
  function round() {
    const now = [...faces(), { address: '127.0.0.1', internal: true }], known = new Set(now.map(i => i.address));
    for (const [a, o] of mouths) if (!known.has(a)) { o.s.close(); mouths.delete(a); }
    for (const i of now) { join(i.address); if (say && !mouths.has(i.address)) mouths.set(i.address, mouth(i)); }
    const m = say && say();
    if (m) { const b = Buffer.from(JSON.stringify({ moldwarp: 1, ...m })); for (const o of mouths.values()) if (o.ready) for (const to of [GROUP, o.to]) if (to) o.s.send(b, port, to, () => {}); }
    timer = setTimeout(round, say && ![...mouths.values()].some(o => o.ready) ? 200 : EVERY);
  }
  return { close() { shut = true; clearTimeout(timer); for (const o of mouths.values()) o.s.close(); try { ear.close(); } catch { /* it never opened */ } } };
}

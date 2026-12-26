// The whole live service on one machine: the directory, and one process for each world. A process that dies is started again.
//   node server/live.mjs
// PORT is the port of the directory, 8700 when absent. The worlds take the first free ports from FIRST on, 8787 when absent. DATA is the folder for everything.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLDS } from './worlds.mjs';

const here = fileURLToPath(new URL('.', import.meta.url)), data = process.env.DATA || join(here, '..', 'data'), port = Number(process.env.PORT) || 8700, first = Number(process.env.FIRST) || 8787;
const free = p => new Promise(ok => { const s = createServer(); s.once('error', () => ok(false)); s.listen(p, () => s.close(() => ok(true))); });
if (!await free(port)) { console.error(`Port ${port} is in use. If the service runs already, stop it first. Otherwise set PORT to another number.`); process.exit(1); }
const ports = []; // somebody may already run a server of their own on this machine
for (let p = first; ports.length < WORLDS.length; p++) if (p !== port && await free(p)) ports.push(p);
const parts = [
  { name: 'directory', file: 'directory.mjs', env: { PORT: port, DATA: join(data, 'directory'), SERVERS: process.env.SERVERS || ports.map(p => `:${p}`).join(',') } },
  ...WORLDS.map((w, k) => ({ name: w.id, file: 'main.mjs', env: { PORT: ports[k], DATA: join(data, w.id), WORLD: w.id, DIRECTORY: `http://127.0.0.1:${port}` } })),
];
let going = false;
function start(p) {
  const at = Date.now(), c = p.child = spawn(process.execPath, [join(here, p.file)], { env: { ...process.env, ...p.env }, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [c.stdout, c.stderr]) s.on('data', b => { for (const l of String(b).trimEnd().split('\n')) console.log(`${p.name.padEnd(9)} ${l}`); });
  c.on('exit', code => {
    p.child = null;
    if (going) { if (parts.every(q => !q.child)) process.exit(0); return; }
    p.fails = Date.now() - at < 10000 ? (p.fails || 0) + 1 : 0;
    if (p.fails > 5) { console.error(`${p.name} stops again and again (code ${code}). Look at the lines above.`); stop('SIGTERM'); return; }
    console.log(`${p.name.padEnd(9)} stopped with code ${code}, and starts again`);
    setTimeout(() => { if (!going) start(p); }, 1000);
  });
}
function stop(sign) { if (going) return; going = true; if (parts.every(p => !p.child)) process.exit(1); for (const p of parts) if (p.child) p.child.kill(sign); }
for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => stop('SIGTERM'));
for (const p of parts) start(p);

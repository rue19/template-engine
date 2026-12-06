import { quickjs } from './quickjs.mjs';
import { ESCAPES, escapeModule } from './escapes.mjs';
const run = (name, limits) => quickjs.run(escapeModule(ESCAPES[name]), 'trigger', [{}, {}, undefined, 'x', 0], limits);
const mb = Number(process.argv[2] || 32);
let s = Date.now();
try { const o = await run('memory blow-up', { memoryBytes: mb * 1024 * 1024, stackBytes: 256 * 1024, deadlineMs: 5000 }); console.log('oom ->', o.error, Date.now() - s, 'ms'); }
catch (e) { console.log('HOST CRASH:', String(e.message).slice(0, 90)); }
s = Date.now();
try { const o = await run('deep recursion'); console.log('after: deep recursion ->', o.error, Date.now() - s, 'ms'); }
catch (e) { console.log('after: HOST CRASH again:', String(e.message).slice(0, 90)); }

import { ESCAPES, escapeModule } from './escapes.mjs';
const which = process.argv[2];
let sandbox;
if (which === 'quickjs') { sandbox = (await import('./quickjs.mjs')).quickjs; }
else { const m = await import('./ses.mjs'); m.lock(); sandbox = m.ses; }
const skip = which === 'ses' ? ['unbounded loop', 'memory blow-up'] : [];
for (const [name, body] of Object.entries(ESCAPES)) {
    if (skip.includes(name)) { console.log(`${name.padEnd(42)} SKIPPED (would hang the host: no in-realm interrupt)`); continue; }
    const s = Date.now();
    const o = await sandbox.run(escapeModule(body), 'trigger', [{}, {}, undefined, '2026-01-01T00:00:00.000Z', 0]);
    const ms = Date.now() - s;
    const what = o.denials.length ? `DENIED (${o.denials.join(',')})` : o.ok ? `returned ${JSON.stringify(o.value.result.output)}` : `threw ${o.error}`;
    console.log(`${name.padEnd(42)} ${what}${ms > 50 ? ` [${ms} ms]` : ''}`);
}

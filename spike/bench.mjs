import { readFileSync } from 'fs';
import { toScript } from './policy.mjs';
const which = process.argv[2];
const code = readFileSync(new URL('./out/late-now.js', import.meta.url), 'utf-8');
const { data, request } = JSON.parse(readFileSync(new URL('./out/late-inputs.json', import.meta.url), 'utf-8'));
const NOW = '2017-10-07T16:38:01.412Z';
let sandbox;
if (which === 'quickjs') { sandbox = (await import('./quickjs.mjs')).quickjs; }
else if (which === 'ses') { const m = await import('./ses.mjs'); m.lock(); sandbox = m.ses; }
else {
    // host realm, module re-evaluated each step (no sandbox, no module cache)
    sandbox = { async run(c, fn, args) { const L = new Function('__module', toScript(c))(() => ({})); return { ok: true, denials: [], value: JSON.parse(JSON.stringify(await new L()[fn](...JSON.parse(JSON.stringify(args))) ?? null)) }; } };
}
async function once() {
    const init = await sandbox.run(code, 'init', [data, NOW, 0]);
    const t = await sandbox.run(code, 'trigger', [data, request, init.value.state, NOW, 0]);
    if (!t.ok || t.denials.length) throw new Error(JSON.stringify(t));
    return t.value;
}
const v = await once();
for (let i = 0; i < 30; i++) await once();
const times = [];
for (let i = 0; i < 300; i++) { const s = performance.now(); await once(); times.push(performance.now() - s); }
times.sort((a, b) => a - b);
console.log(`${which.padEnd(8)} init+trigger median ${times[150].toFixed(3)} ms  p95 ${times[285].toFixed(3)} ms  penalty=${v.result.penalty} count=${v.state.count} ts=${v.result.$timestamp}`);

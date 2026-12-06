// SES has no in-realm interrupt: an unbounded loop in a compartment blocks its
// thread. The way to get a LIMIT is to run the compartment in a Worker and
// terminate it at the deadline. This measures what that costs.
import { Worker } from 'worker_threads';
const src = `
const { parentPort } = require('worker_threads');
require(${JSON.stringify(new URL('./node_modules/ses/dist/ses.cjs', import.meta.url).pathname)});
lockdown({ overrideTaming: 'severe' });
parentPort.on('message', (code) => {
    try { parentPort.postMessage({ ok: true, value: new Compartment().evaluate(code) }); }
    catch (e) { parentPort.postMessage({ ok: false, error: String(e) }); }
});
parentPort.postMessage('ready');`;
function start() {
    return new Promise((resolve) => {
        const w = new Worker(src, { eval: true });
        w.once('message', () => resolve(w));
    });
}
function call(w, code, deadlineMs) {
    return new Promise((resolve) => {
        const timer = setTimeout(() => { w.terminate(); resolve({ ok: false, error: 'LIMIT (worker terminated)' }); }, deadlineMs);
        w.once('message', (m) => { clearTimeout(timer); resolve(m); });
        w.postMessage(code);
    });
}
const starts = [];
for (let i = 0; i < 10; i++) { const s = performance.now(); const w = await start(); starts.push(performance.now() - s); await w.terminate(); }
starts.sort((a, b) => a - b);
console.log(`worker start + ses + lockdown: median ${starts[5].toFixed(1)} ms`);
let w = await start();
let s = performance.now();
console.log('1 + 1 ->', JSON.stringify(await call(w, '1 + 1', 1000)), `${(performance.now() - s).toFixed(2)} ms round trip`);
s = performance.now();
console.log('for (;;) {} ->', JSON.stringify(await call(w, 'for (;;) {}', 1000)), `after ${(performance.now() - s).toFixed(0)} ms`);

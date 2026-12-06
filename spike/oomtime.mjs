import { quickjs } from './quickjs.mjs';
import { escapeModule } from './escapes.mjs';
const bodies = {
    'push 100k-element arrays': `const a = []; for (;;) { a.push(new Array(1e5).fill(1)); }`,
    'push 1 MB strings': `const a = []; for (let i = 0; ; i++) { a.push(String(i).padEnd(1e6, 'x')); }`,
};
for (const [name, body] of Object.entries(bodies)) for (const mb of [8, 32]) for (const dl of [100, 1000]) {
    const s = performance.now();
    const o = await quickjs.run(escapeModule(body), 'trigger', [{}, {}, undefined, 'x', 0], { memoryBytes: mb << 20, stackBytes: 256 << 10, deadlineMs: dl });
    console.log(`${name.padEnd(26)} limit ${String(mb).padStart(2)} MiB, deadline ${String(dl).padStart(4)} ms: ${o.error} after ${(performance.now() - s).toFixed(0)} ms`);
}

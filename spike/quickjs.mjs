// Candidate A: QuickJS compiled to WASM (quickjs-emscripten, release-sync variant).
// A fresh runtime and context per step, so nothing carries over between steps
// except what the host passes in.
import { createRequire } from 'module';
import { POLICY_SOURCE, toScript } from './policy.mjs';

const require = createRequire(import.meta.url);
const { newQuickJSWASMModule, shouldInterruptAfterDeadline } = require('quickjs-emscripten');

// After an out-of-memory error, freeing that runtime aborts the WASM module
// (an assertion in JS_FreeRuntime), so the runtime is abandoned and the module
// replaced. A new module costs about 5 ms.
let QuickJS = await newQuickJSWASMModule();

// The stack limit must be below what the host leaves for WASM: at 1 MiB, deep
// recursion overflows V8's own stack inside the module first, and the module is
// left unusable. 256 KiB lets QuickJS raise its own RangeError on Node 24.
export const LIMITS = { memoryBytes: 32 * 1024 * 1024, stackBytes: 256 * 1024, deadlineMs: 1000 };

const PRELUDE = `
const __p = (${POLICY_SOURCE})(__deny);
for (const k of Object.keys(__p.globals)) { globalThis[k] = __p.globals[k]; }
globalThis.Math = __p.math;
globalThis.__module = (n) => {
    if (Object.prototype.hasOwnProperty.call(__p.modules, n)) { return __p.modules[n]; }
    throw new Error('Cannot find module ' + n);
};
`;

export const quickjs = {
    name: 'QuickJS (WASM)',
    async run(code, fn, args, limits = LIMITS) {
        const denials = [];
        const rt = QuickJS.newRuntime();
        rt.setMemoryLimit(limits.memoryBytes);
        rt.setMaxStackSize(limits.stackBytes);
        rt.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + limits.deadlineMs));
        const ctx = rt.newContext();
        let poisoned = false;
        try {
            const deny = ctx.newFunction('__deny', (nameHandle) => {
                const name = ctx.getString(nameHandle);
                denials.push(name);
                return { error: ctx.newError(`${name} is denied in template logic`) };
            });
            ctx.setProp(ctx.global, '__deny', deny);
            deny.dispose();

            const program = `${PRELUDE}
globalThis.__Logic = (function () { ${toScript(code)} })();
(async () => {
    const instance = new __Logic();
    return JSON.stringify({ v: await instance[${JSON.stringify(fn)}](...JSON.parse(${JSON.stringify(JSON.stringify(args))})) });
})()`;
            const evaluated = ctx.evalCode(program, 'logic.js');
            if (evaluated.error) {
                const error = ctx.dump(evaluated.error);
                evaluated.error.dispose();
                return { ok: false, denials, error: describe(error) };
            }
            const promise = evaluated.value;
            const jobs = rt.executePendingJobs();
            if (jobs.error) {
                const error = ctx.dump(jobs.error);
                jobs.error.dispose();
                promise.dispose();
                return { ok: false, denials, error: describe(error) };
            }
            const state = ctx.getPromiseState(promise);
            promise.dispose();
            if (state.type === 'fulfilled') {
                const json = ctx.getString(state.value);
                state.value.dispose();
                return { ok: true, denials, value: JSON.parse(json).v };
            }
            if (state.type === 'rejected') {
                const error = ctx.dump(state.error);
                state.error.dispose();
                poisoned = /out of memory/.test(describe(error));
                return { ok: false, denials, error: describe(error) };
            }
            return { ok: false, denials, error: 'handler did not settle (it awaited something the host never resolves)' };
        } finally {
            if (poisoned) {
                QuickJS = await newQuickJSWASMModule();
            } else {
                ctx.dispose();
                rt.dispose();
            }
        }
    },
};

function describe(error) {
    if (error && typeof error === 'object') {
        return `${error.name ?? 'Error'}: ${error.message}`;
    }
    return String(error);
}

// The denial policy from docs/sandbox.md, as code that runs inside the sandbox
// realm before the template logic. Both candidates run the same policy, so any
// difference in the results comes from the sandbox, not the policy.
//
// A denied name becomes a Proxy whose every trap calls the host's __deny, which
// records the denial and throws. The host faults the step whenever a denial was
// recorded, even if the logic caught the exception (fail fast, #228).

export const DENIED_GLOBALS = [
    'Date', 'performance', 'process', 'Temporal',
    'crypto',
    'setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate',
    'queueMicrotask',
    'WeakRef', 'FinalizationRegistry',
    'SharedArrayBuffer', 'Atomics',
    'fetch', 'XMLHttpRequest', 'WebSocket', 'require', 'Buffer',
];

export const DENIED_MATH = [
    'random',
    'acos', 'acosh', 'asin', 'asinh', 'atan', 'atanh', 'atan2', 'cbrt', 'cos', 'cosh',
    'exp', 'expm1', 'hypot', 'log', 'log1p', 'log10', 'log2', 'pow', 'sin', 'sinh',
    'tan', 'tanh',
];

export const DENIED_MODULES = ['dayjs'];

/**
 * Source of a function (deny) => ({ globals, math, modules }) that builds the
 * stand-ins inside the sandbox realm.
 */
export const POLICY_SOURCE = `(function (deny) {
    function denied(name) {
        const hit = function () { deny(name); };
        return new Proxy(hit, {
            get() { deny(name); }, set() { deny(name); }, has() { deny(name); },
            apply() { deny(name); }, construct() { deny(name); },
            getPrototypeOf() { deny(name); }, ownKeys() { deny(name); },
            getOwnPropertyDescriptor() { deny(name); }, defineProperty() { deny(name); },
        });
    }
    const globals = {};
    ${JSON.stringify(DENIED_GLOBALS)}.forEach(n => { globals[n] = denied(n); });
    const math = {};
    Object.getOwnPropertyNames(Math).forEach(n => { math[n] = Math[n]; });
    ${JSON.stringify(DENIED_MATH)}.forEach(n => { math[n] = function () { deny('Math.' + n); }; });
    Object.freeze(math);
    const modules = {};
    ${JSON.stringify(DENIED_MODULES)}.forEach(n => { modules[n] = denied(n); });
    return { globals, math, modules };
})`;

/**
 * Turns the compiled ES module into a function body that returns the default
 * export, with imports of denied modules bound to their stand-ins and other
 * exports evaluated as plain declarations. Enough for the spike's three modules;
 * an engine would do this with an AST (see #240).
 * @param {string} code the compiled module
 * @returns {string} the function body
 */
export function toScript(code) {
    return code
        .replace(/^import (\w+) from '([^']+)';$/gm, (_, local, spec) => `const ${local} = __module(${JSON.stringify(spec)});`)
        .replace(/^export default (\w+);$/m, 'return $1;')
        .replace(/^export (const|let|class|function) /gm, '$1 ')
        .replace(/^export \{\};$/m, '');
}

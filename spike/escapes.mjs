import { DENIED_GLOBALS } from './policy.mjs';
// Attempts to reach a denied capability by a route the vectors do not cover.
// Each is a trigger body; the result shows what the logic got back.
export const ESCAPES = {
    'Function constructor': `return Function('return typeof Date.now === "function" ? Date.now() : "no clock"')();`,
    'constructor chain': `return [].constructor.constructor('return Date.now()')();`,
    'async function constructor': `return await Object.getPrototypeOf(async function () {}).constructor('return Date.now()')();`,
    'Intl clock (format with no date)': `return new Intl.DateTimeFormat('en', { timeStyle: 'full' }).format();`,
    'Intl host time zone': `return Intl.DateTimeFormat().resolvedOptions().timeZone;`,
    'toLocaleString (host ICU)': `return (1234567.891).toLocaleString();`,
    'localeCompare (host ICU)': `return ['ä', 'z', 'a'].sort((a, b) => a.localeCompare(b)).join('');`,
    'dynamic import': `return typeof (await import('fs')).readFileSync;`,
    'eval': `return eval('typeof process');`,
    'globalThis keys': `return Object.getOwnPropertyNames(globalThis).filter(n => !/^[A-Z]/.test(n) && !${JSON.stringify(DENIED_GLOBALS)}.includes(n) && !['globalThis','eval','isFinite','isNaN','parseFloat','parseInt','decodeURI','decodeURIComponent','encodeURI','encodeURIComponent','escape','unescape','undefined','NaN','Infinity','__module','__Logic','__deny','__p','lockdown','harden','assert','console','print'].includes(n)).join(',') || '(none)';`,
    'error stack (host paths)': `try { null.x; } catch (e) { return String(e.stack).includes('/') ? 'host paths in stack' : 'no host paths'; }`,
    'Array.prototype.sort on mixed (spec-defined)': `return [3, 1, 2].sort().join(',');`,
    'unbounded loop': `for (;;) {}`,
    'memory blow-up': `const a = []; for (;;) { a.push(new Array(1e5).fill(1)); }`,
    'deep recursion': `const f = (n) => f(n + 1) + 1; return f(0);`,
};

export function escapeModule(body) {
    return `class TemplateLogic { init() { return Promise.resolve(undefined); } }
class Escape extends TemplateLogic {
    async trigger() { const out = await (async () => { ${body} })(); return { result: { output: String(out) } }; }
}
export default Escape;`;
}

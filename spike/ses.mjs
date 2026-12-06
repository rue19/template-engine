// Candidate B: SES (Hardened JavaScript). lockdown() runs once in the host and
// freezes its intrinsics; each step gets a fresh Compartment, whose globals
// are the same policy stand-ins as the QuickJS run.
import { createRequire } from 'module';
import { POLICY_SOURCE, toScript } from './policy.mjs';

const require = createRequire(import.meta.url);
require('ses');

export function lock() {
    // severe override taming: the logic never assigns over frozen intrinsics' properties
    lockdown({ overrideTaming: 'severe' });
}

export const ses = {
    name: 'SES Compartment',
    async run(code, fn, args) {
        const denials = [];
        const deny = (name) => {
            denials.push(name);
            throw new Error(`${name} is denied in template logic`);
        };
        try {
            // build the stand-ins inside a throwaway compartment so they are
            // compartment functions, then endow the logic's compartment with them
            const policy = new Compartment().evaluate(POLICY_SOURCE)(deny);
            const globals = { ...policy.globals, Math: policy.math };
            globals.__module = (n) => {
                if (Object.prototype.hasOwnProperty.call(policy.modules, n)) {
                    return policy.modules[n];
                }
                throw new Error(`Cannot find module ${n}`);
            };
            const compartment = new Compartment({ __options__: true, globals });
            const Logic = compartment.evaluate(`(function () { ${toScript(code)} })()`);
            const input = JSON.parse(JSON.stringify(args));
            const value = await new Logic()[fn](...input);
            // copy out through JSON, as the QuickJS adapter does
            return { ok: true, denials, value: value === undefined ? undefined : JSON.parse(JSON.stringify(value)) };
        } catch (e) {
            return { ok: false, denials, error: `${e?.name}: ${e?.message}` };
        }
    },
};

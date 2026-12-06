// Runs the determinism vectors (test/determinism/vectors on feat/determinism-vectors)
// against a sandbox adapter, with the same step semantics as vectors.test.ts:
// step 0 loads the module and calls init, later steps call trigger; a step that
// throws, or that records a denial, is a Fault.
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

const ROOT = new URL('../test/determinism', import.meta.url).pathname;
const OUT = new URL('./out/', import.meta.url).pathname;

export const MODULES = {
    f573b7f06b838b7f366097cc92994938bad96a94a3e1c0ad068929774d7e48f6: readFileSync(path.join(OUT, 'probe.js'), 'utf-8'),
    acd2f023063e8827ad9710422a7ee7928b2311ea767a880fab358453ce02feff: readFileSync(path.join(OUT, 'module.js'), 'utf-8'),
};

export function loadVectors() {
    return readdirSync(path.join(ROOT, 'vectors')).filter(f => f.endsWith('.json')).sort()
        .map(f => JSON.parse(readFileSync(path.join(ROOT, 'vectors', f), 'utf-8')));
}

function matches(actual, expected) {
    if (expected === null || typeof expected !== 'object') {
        return actual === expected;
    }
    if (actual === null || typeof actual !== 'object') {
        return false;
    }
    return Object.keys(expected).every(k => matches(actual[k], expected[k]));
}

/**
 * @param {{ run(code: string, fn: 'init'|'trigger', args: any[]): Promise<{ ok: boolean, value?: any, denials: string[], error?: string }> }} sandbox
 * @param {any} vector the vector
 * @returns {Promise<string[]>} the mismatches
 */
export async function runVector(sandbox, vector) {
    const doc = vector.agreement.documents.find(d => d.documentId === vector.agreement.primary);
    const code = MODULES[doc.template.hash];
    const mismatches = [];
    let state;
    for (const [i, step] of vector.steps.entries()) {
        const now = step.inputs.now;
        const outcome = i === 0
            ? await sandbox.run(code, 'init', [doc.data, now, 0])
            : await sandbox.run(code, 'trigger', [doc.data, step.request, state, now, 0]);
        const fault = !outcome.ok || outcome.denials.length > 0;
        const result = fault ? 'Fault' : 'Committed';
        let body;
        if (!fault) {
            if (i === 0) {
                state = outcome.value?.state;
                body = { state };
            } else {
                state = outcome.value?.state ?? state;
                body = { response: outcome.value?.result, state: outcome.value?.state };
            }
        }
        if (result !== step.expect.result) {
            mismatches.push(`step ${i}: expected ${step.expect.result}, got ${result}` + (outcome.error ? ` (${outcome.error})` : ''));
        } else if (step.expect.body !== undefined && !matches(body, step.expect.body)) {
            mismatches.push(`step ${i}: body ${JSON.stringify(body)} does not match ${JSON.stringify(step.expect.body)}`);
        }
    }
    return mismatches;
}

export async function runAll(name, sandbox) {
    const vectors = loadVectors();
    const failed = [];
    for (const v of vectors) {
        const m = await runVector(sandbox, v);
        if (m.length) {
            failed.push(`${v.id}: ${m.join('; ')}`);
        }
    }
    console.log(`${name}: ${vectors.length - failed.length}/${vectors.length} vectors conform`);
    failed.forEach(f => console.log(`  ${f}`));
    return { total: vectors.length, passed: vectors.length - failed.length, failed };
}

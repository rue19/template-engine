import { mkdirSync, writeFileSync } from 'fs';
import { Template } from '@accordproject/cicero-core';
import { TemplateArchiveProcessor } from '../src/TemplateArchiveProcessor';
import { JavaScriptEvaluator } from '../src/JavaScriptEvaluator';
const OUT = 'spike/out';
const ARCH: Record<string, string> = {
    probe: 'test/determinism/archives/f573b7f06b838b7f366097cc92994938bad96a94a3e1c0ad068929774d7e48f6',
    module: 'test/determinism/archives/acd2f023063e8827ad9710422a7ee7928b2311ea767a880fab358453ce02feff',
    late: 'test/archives/latedeliveryandpenalty-typescript',
};
export const LATE_DATA = {
    $class: 'io.clause.latedeliveryandpenalty@0.1.0.TemplateModel', forceMajeure: true,
    penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 2, unit: 'days' },
    penaltyPercentage: 10.5, capPercentage: 55,
    termination: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 15, unit: 'days' },
    fractionalPart: 'days', clauseId: 'c88e5ed7-c3e0-4249-a99c-ce9278684ac8', $identifier: 'c88e5ed7-c3e0-4249-a99c-ce9278684ac8',
};
export const LATE_REQUEST = {
    $class: 'io.clause.latedeliveryandpenalty@0.1.0.LateDeliveryAndPenaltyRequest', forceMajeure: false,
    agreedDelivery: '2017-10-07T16:38:01.412Z', goodsValue: 100, $timestamp: '2017-10-07T16:38:01.412Z',
};
test('dump and baseline', async () => {
    mkdirSync(OUT, { recursive: true });
    const codes: Record<string, string> = {};
    for (const [name, dir] of Object.entries(ARCH)) {
        const p = new TemplateArchiveProcessor(await Template.fromDirectory(dir, { offline: true }));
        const c = await p.compileLogic();
        codes[name] = (c[Object.keys(c).find(k => k.endsWith('logic.ts')) as string] as any).code;
        writeFileSync(`${OUT}/${name}.js`, codes[name]);
    }
    // the sample stamps its response with new Date(), which the spec denies; for the
    // latency runs, take the time from the `now` argument instead
    writeFileSync(`${OUT}/late-now.js`, codes.late
        .replace('async trigger(data, request, state) {', 'async trigger(data, request, state, now) {')
        .replace(/new Date\(\)\.toISOString\(\)/g, 'now'));
    writeFileSync(`${OUT}/late-inputs.json`, JSON.stringify({ data: LATE_DATA, request: LATE_REQUEST }));
    // baseline: today's in-process evaluator on the compiled late-delivery logic
    const ev = new JavaScriptEvaluator();
    const run = async () => {
        const init = await ev.evalDangerously({ templateLogic: true, verbose: false, functionName: 'init', code: codes.late, argumentNames: ['data'], arguments: [LATE_DATA, '2017-10-07T16:38:01.412Z', 0] });
        const state = (await init.result).state;
        const t = await ev.evalDangerously({ templateLogic: true, verbose: false, functionName: 'trigger', code: codes.late, argumentNames: [], arguments: [LATE_DATA, LATE_REQUEST, state, '2017-10-07T16:38:01.412Z', 0] });
        return await t.result;
    };
    const first = await run();
    writeFileSync(`${OUT}/late-expected.json`, JSON.stringify(first));
    for (let i = 0; i < 20; i++) await run();
    const times: number[] = [];
    for (let i = 0; i < 200; i++) { const s = process.hrtime.bigint(); await run(); times.push(Number(process.hrtime.bigint() - s) / 1e6); }
    times.sort((a, b) => a - b);
    writeFileSync(`${OUT}/baseline.json`, JSON.stringify({ median: times[100], p95: times[190] }));
}, 120000);

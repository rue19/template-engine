// Runs the real engine (template-engine lib/, cicero-core, concerto, typescript)
// on the late-delivery archive, optionally after SES lockdown() in the same process.
const path = require('path');
const { createRequire } = require('module');
const TE = path.resolve(__dirname, '..');
const teRequire = createRequire(TE + '/');
if (process.argv[2] === 'lockdown') {
    require('ses');
    lockdown({ errorTaming: 'unsafe', stackFiltering: 'verbose', overrideTaming: process.argv[3] || 'moderate' });
}
const { Template } = teRequire('@accordproject/cicero-core');
const { TemplateArchiveProcessor, TemplateMarkInterpreter } = require(TE + '/lib/index.js');
const { data, request } = require('./out/late-inputs.json');
(async () => {
    const stage = { s: 'load template' };
    try {
        const template = await Template.fromDirectory(path.join(TE, 'test/archives/latedeliveryandpenalty-typescript'), { offline: true });
        stage.s = 'draft';
        const processor = new TemplateArchiveProcessor(template);
        const text = await processor.draft(data, 'markdown', { verbose: false });
        stage.s = 'init';
        const init = await processor.init(data);
        stage.s = 'trigger';
        const t = await processor.trigger(data, request, init.state);
        console.log(`${process.argv[2] || 'no lockdown'}: OK  draft ${text.length} chars, penalty ${t.result.penalty}`);
    } catch (e) {
        console.log(`${process.argv[2] || 'no lockdown'}: FAILED at ${stage.s}: ${String(e && e.message).split('\n')[0].slice(0, 200)}`);
    }
})();

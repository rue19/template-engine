// node run-vectors.mjs quickjs|ses (one process each: SES lockdown() changes the host)
import { runAll } from './vectors.mjs';
if (process.argv[2] === 'quickjs') {
    const { quickjs } = await import('./quickjs.mjs');
    await runAll(quickjs.name, quickjs);
} else {
    const { ses, lock } = await import('./ses.mjs');
    lock();
    await runAll(ses.name, ses);
}

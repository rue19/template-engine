# Sandbox spike (#228): QuickJS (WASM) vs SES compartments

Throwaway code for step 2 of the plan in #228. It is not for merge: the numbers are posted on the issue.

Both candidates run the same denial policy (`policy.mjs`). Each name that `docs/sandbox.md` denies is replaced by a stand-in. Any use of a stand-in records a denial and throws. The step is a Fault whenever a denial was recorded, even if the logic caught the exception. Every step gets a fresh realm.

## Running it

From the repository root, on top of `feat/determinism-vectors` (#237):

```
npm ci && npm run build          # engine-lockdown.cjs loads lib/
cd spike && npm ci
npm run dump                     # compiles the probe archives and the sample into spike/out
npm run vectors                  # the 50 determinism vectors under each candidate
npm run escapes                  # routes to denied capabilities that the vectors do not cover
npm run bench                    # init + trigger latency on latedeliveryandpenalty-typescript
npm run limits                   # out-of-memory timing in QuickJS, LIMIT through a Worker for SES
npm run lockdown                 # the real engine after SES lockdown()
```

Measured on Node 24.18.1, Linux x64, with quickjs-emscripten 0.32.0 (release-sync) and ses 2.3.1.

## Files

| File | What it does |
| --- | --- |
| `policy.mjs` | the denial policy, and the ES-module-to-script rewrite both candidates use |
| `quickjs.mjs`, `ses.mjs` | one adapter per candidate: `run(code, 'init' \| 'trigger', args)` |
| `vectors.mjs`, `run-vectors.mjs` | the vector runner, with the same step semantics as `test/determinism/vectors.test.ts` |
| `escapes.mjs`, `run-escapes.mjs` | escape attempts, unbounded loops, memory and recursion |
| `bench.mjs` | latency; the sample's `new Date()` is replaced with the `now` argument (`dump.test.ts`) |
| `oom.mjs`, `oomtime.mjs` | QuickJS out-of-memory recovery and timing |
| `ses-worker.mjs` | SES in a `worker_threads` Worker, terminated at a deadline |
| `engine-lockdown.cjs` | drafts, inits and triggers the sample with the real engine, after `lockdown()` or without it |

# ProofBench · paired experiments

`npm run bench` repeats the original checkout failure from a verified capsule and applies the fixture repair. `npm run --silent bench:local` prints machine-readable JSON for an independent suite. Each invocation owns a temporary data directory and stops its local servers. No host argument is accepted.

| Fixture | Observable fault | Controls |
| --- | --- | --- |
| Tasks | Browser storage loses a reminder on reload | Repeat, patched persistence, incomplete landing-only flow, missing image label |
| Guide | A mobile link navigates to the wrong title in server-rendered HTML | Repeat, patched destination, incomplete landing-only flow, excessive document width |
| Orbit Store | Order contract mismatch and simulated offline order | Online retry |

A trial matches when terminal status and the set of finding IDs equal the preset oracle. Unexpected and missing IDs are counted separately. A correct omission control passes its own weak flow but must fail verification against the original. Additional controls cover changed metadata, capture evidence and required assertion gates. Reproduction compares the two local fixture repeats. Counts are specific to these synthetic cases. Elapsed times include local browser and harness effects. Node peak RSS excludes browser children. No population accuracy, hardware capacity or causal estimate follows from one run.

To contribute a fixture, add a standalone loopback handler under apps/fixtures, a small program under examples/flows, an explicit fault and a working control. Add the observation and expected IDs to benchmarks/local.ts, including a weaker scenario and a repeated failure. Keep the runner free of fixture names. Confirm the benchmark fails when the test oracle is deliberately contradicted in a temporary checkout. Submit the reviewed JSON summary without live tokens or private images.

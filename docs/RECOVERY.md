# Rehearse a temporary stock outage

Run this command from the repository root with dependencies installed. It selects a fresh **disposable stock fixture**. The dashboard, a connected app, Chromium and internet access are unnecessary.

```sh
node benchmarks/recovery.ts --requests 36 --concurrency 2
```

Use **Ctrl+C** to stop. The command prints a JSON report and exits 0 only when it observes the outage, full recovery and the header repair. Inconclusive evidence or an execution error exits 1. An interrupt handled by the runner exits 130. A stopped run produces no success report. Run the same command again to start from clean state.

## Read the evidence

| Phase | Injected delay | Required observation | Header check |
| --- | ---: | --- | --- |
| Baseline | 12 ms | HTTP 200, JSON stock available | Missing |
| Outage | 48 ms | HTTP 503, JSON unavailable error | Excluded from the repair comparison |
| Recovery | 12 ms | HTTP 200, same JSON as baseline | `nosniff` |

The [runner](../packages/runner/recovery.ts) performs real HTTP GETs against its own ephemeral IPv4 loopback listener. Only the fixed stock path and a fresh per-run marker are accepted. The CLI accepts no URL, port or project. Phase changes happen in memory. No machine network setting or other service changes. The listener, sockets and pending timers close on completion or interruption. No database or capsule is written.

- **Recovery** requires the expected status, JSON media type and exact body for every request in all three phases. `recoveryMs` measures time from restoring the mock to the first complete healthy response. It is withheld if the full sequence fails. The dependency is restored deliberately. This experiment does not establish autonomous healing.
- **Header verification** passively checks `X-Content-Type-Options` on the same healthy responses. The intentional baseline omission has low severity here because the fixture sends fixed synthetic JSON. Serve the correct media type and add [`nosniff`](https://fetch.spec.whatwg.org/#x-content-type-options-header). Verification requires a uniformly missing baseline and the corrected header on every healthy recovery response. Mixed values give `other`. This check covers a single response policy. It establishes neither browser exploitability nor general security.
- **Measurements** include all completed reads, including the intentional outage. `errorRate` is the fraction outside the healthy contract, so 1 is expected during the outage. `httpStatus` is null for mixed statuses. Throughput divides completions by phase wall time. `peakConcurrency` counts overlapping reads. Latencies cover request creation through response body completion using a monotonic clock. `degradationMs` is the change in median latency from baseline to outage.

Each phase has fewer than 100 observations. Nearest-rank p99 is the slowest read. A cold connection, scheduling and other local jobs can change these small samples. The imposed 503s demonstrate the fixture's response to a scripted condition. They provide no estimate of saturation or production capacity.

## Budgets and host effects

- The defaults are 36 total requests and 2 workers. Choose 6–96 requests and 1–4 workers. Integer division assigns one third to each healthy phase and the remainder to the outage.
- Node's available parallelism caps workers. Below 512 MiB available at startup the runner uses one worker. It samples memory at startup and after each read. Below 64 MiB available or above 64 MiB resident growth it stops. These cooperative limits cannot enforce a hard process quota.
- A single read has a 1.5-second deadline. The entire experiment has an 8-second deadline. Transport failures, resource stops and cancellation abort outstanding work. Cleanup may take longer. Only one recovery experiment runs at a time per process.
- Process CPU time, sampled peak resident memory and minimum available memory include other activity in the same process. `maxTimerLagMs` measures the largest excess over the fixture's programmed delay. Large values suggest scheduling interference. Client and fixture share one event loop, so bottleneck attribution remains uncertain. Repeat with fewer workers on an idle host.

Run `node --test tests/recovery.test.ts` for the [controls](../tests/recovery.test.ts). They exercise unexpected outage responses, inconsistent baseline headers, unsuccessful restoration, cancellation and cleanup, constrained memory, overlapping jobs and rejected destinations. See [Orbit Store laboratory](LAB.md) for the separate browser and stock experiments.

## Dashboard

Choose Resilience lab, review the fixture description and set the total request and client limits. Run experiment starts a temporary server. Stop experiment addresses only the current experiment. Closing the view cancels its request. Select a phase or change the latency, error-rate or throughput metric. Export JSON before leaving the page. The result is held in view memory. The app's project URL is never an input to this experiment. See the [browser test](../tests/lab-e2e.test.ts).

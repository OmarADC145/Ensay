# Testing ENSAY

## Connect acceptance

Build the dashboard first. Use a regular account with the installed sandboxed browser. Run these checks from the project root.

```sh
npm run build
node --test --test-concurrency=1 tests/connect.test.ts tests/providers.test.ts tests/direct-fix.test.ts tests/connect-e2e.test.ts
node --test benchmarks/connect-tls.ts
```

The last command is an additional TLS test requiring OpenSSL with req -addext support. It creates a temporary self-signed identity, trusts that certificate only for a loopback fixture in the test process, exercises real Node HTTPS and rejects a different hostname. No machine trust store changes. The standard tests replace DNS and provider transports, run the actual loopback server and use real Chromium to measure the inert fixture. Set ENSAY_CAPTURE to a private empty output directory for desktop and mobile screenshots.

Confirm the synthetic 160 px overflow, missing language, missing image description, 404 and unconfirmed 405. Verify the approved local file separately. The same served page with its language restored must pass html-has-lang on recheck. Removing the image cannot pass image-alt. The test also exercises cancellation, duplicate suppression, metadata disconnect and a subsequent JSON inspection.

[Windows instructions](INSTALL.md) and [provider trials](PROVIDERS.md) cover pending acceptance. Do not run these trials against a production account or share raw credentials.

After the checks below run `npm run bench:local` for [independent fixtures](PROOFBENCH.md). The local dashboard test builds on the production bundle and verifies a round trip through two project revisions, capsule inspection and mobile layout. The [CLI reference](CLI.md) covers local projects. See [measured results](releases/v0.3.0-beta.1/README.md).

Use Node.js 24.15 or newer with npm. Run from the repository root as a regular user. Chromium needs a working sandbox and its [system dependencies](https://playwright.dev/docs/browsers#install-system-dependencies). Never disable the sandbox to make a test pass.

```sh
npm ci
npm run browser
npm run lint
npm run typecheck
npm run build
npm test
npm run bench
```

The first two commands install dependencies. Subsequent checks run against the bundled fixture. Tests need no model, API key or external test target. Run one suite with `node --test tests/proof.test.ts`. Use disposable data directories for manual checks. An existing server can remain running while the suite uses ephemeral loopback ports.

| Check | Coverage |
| --- | --- |
| [Dashboard](../tests/e2e.test.ts) | Project creation, cancellation, evidence downloads, replay, matched comparison, Studio and persistence after page reload |
| [Server](../tests/server.test.ts) | Local origin and request controls, persistence, interruption recovery, SSE, active-job exclusion and cancellation |
| [Runner](../tests/runner.test.ts) | Fixture boundaries, bounded load, real browser journeys, keyboard input, offline faults and cleanup |
| [Proof](../tests/proof.test.ts) | Secret filtering, malformed files, reference and digest consistency, offline CLI, gate, MCP transport and destination limits |
| [Studio](../tests/studio.test.ts) | Declarative imports, ordering, bounds and invalid journeys |
| [Intelligence](../tests/intelligence.test.ts) | Evidence references, comparison limits and local model adapter behavior with a test double |
| [Comparisons](../tests/comparison.test.ts) | Matched evidence, changed conditions and incomplete traces |
| [ProofBench](../benchmarks/proofbench.ts) | End-to-end experiment using the CLI, SQLite, HTTP API, installed Chromium and a real exported capsule |

## The ProofBench oracle

`npm run bench` starts its own server and demo with temporary state, then creates a project through the CLI. The same desktop checkout, seed 42 and browser must produce these observations.

| Trial | Demo revision | Order response | Confirmation | Expected finding | Verdict |
| --- | --- | --- | --- | --- | --- |
| Baseline | Original | 422 | Error | `Integrity / checkout-contract` | Failed |
| Reproduce verified capsule | Original | 422 | Error | Same finding | Failed |
| New run after fix | Corrected | 201 | Success | Absent | Passed |

The benchmark checks the release-gate exit codes, response events, submission and confirmation evidence, distinct run IDs and equivalent configuration. Its JSON report includes false positives and negatives **for this defect only**. The two original runs share a fixture. These observations cannot estimate accuracy across applications. The server process reports CPU time consumed during the experiment and lifetime peak RSS. Child CLI and Chromium resource use are excluded. The temporary database and exported file are removed on exit.

The [fixture](LAB.md) deliberately changes order payload construction between revisions. It also delays stock responses according to a seeded schedule. Sample latencies measure actual local HTTP requests to this stock endpoint. They do not estimate checkout latency or production capacity.

## Reproduce by hand

Start the server in one terminal after building.

```sh
npm start
```

In a second terminal use the following sequence with a fresh workspace. Replace `RUN_ID` with the full UUID printed by the first run. If multiple projects exist, use `npm run cli -- projects` and pass `--project ID` to run, reproduce, fix and revert. The newest project is the default for new runs. Revision changes require an explicit project when several exist.

```sh
npm run cli -- run
npm run cli -- list
npm run cli -- export RUN_ID checkout.proof
npm run cli -- verify checkout.proof
npm run cli -- reproduce checkout.proof
npm run cli -- fix
npm run cli -- run --gate
npm run cli -- replay RUN_ID
```

The last command intentionally uses the saved revision even after applying the fix. It should reproduce the original failure while leaving the project's corrected revision selected. In contrast, `reproduce` needs a matching current demo revision. Use `revert` to restore the original fixture. Exports refuse to overwrite a file.

The CLI uses `http://127.0.0.1:3000` and rejects redirects. Set `ENSAY_PORT` for both the server and CLI to use the same alternate port. Use `npm run cli -- cancel` in another terminal to stop the active run. Interrupting the waiting CLI alone can leave the server job running until its own limit.

## Scenarios and gates

Export a draft from [Scenario Studio](SCENARIOS.md), save it as `cart.json` and run `npm run cli -- run --scenario cart.json`. Scenario JSON is capped at 16 KiB in the CLI. All fields are required. See the [protocol](../packages/protocol/index.ts) for enum choices and limits. The first step must be `visit`. Invalid action sequences are useful negative cases and can fail during execution. Use `--load` to exercise only the local stock endpoint. A load run ignores browser-specific actions and profile settings.

The CLI emits JSON. For clean stdout in scripts, use `node packages/cli/index.ts` directly.

- Exit 0 means the command completed. By default, even an observed checkout failure returns its evidence normally.
- Exit 1 indicates an invalid command, file or service failure.
- Exit 2 indicates an explicit `--gate` rejected the result. The gate requires a passed run, no high-severity findings and no failed samples. `--gate --p95-ms 150` adds a configurable nearest-rank latency ceiling. Missing samples fail that budget.

Gate verdicts cover only the selected scenario and measured samples. No deployment is contacted or modified. Run the intended checkout before interpreting a passing result. Passing automated accessibility checks still requires manual follow-up.

## Manual review

Open the dashboard and create a project. Run checkout, inspect the failing order event and screenshot, and export the evidence. Reload the interface and confirm history persists. Reproduce, change the demo revision, run the same scenario and compare the recorded order responses. Try cancellation while the run is active. Test keyboard navigation, narrow layouts and reduced motion. Report browser version, scenario, revision and observed event index with any issue. Review [privacy considerations](EVIDENCE_FORMAT.md) before attaching files.

## Source release inventory

With npm 11, `npm sbom --sbom-format=cyclonedx --omit=dev --package-lock-only` emits a CycloneDX JSON inventory of production npm components and workspaces. It excludes browser downloads and operating-system libraries. For build dependencies, consult the [full lock inventory](licenses/npm.md). Generate the independent file grammar with `node packages/cli/index.ts schema`. The reader performs additional checks beyond JSON Schema.

## Integrated acceptance

| Workflow | Evidence | What the check exercises |
| --- | --- | --- |
| A | tests/e2e.test.ts | First project, demo, capture, failure, replay and reviewed patch |
| B | tests/local-e2e.test.ts and tests/cli.test.ts | Authorized local app, export, inspect, replay and comparison |
| C | benchmarks/daybook.ts | Configured Returning user, bounded choices, synthetic session, response and screen assertions, action limit |
| D | tests/recovery.test.ts and tests/lab-e2e.test.ts | Interruption, stop acknowledgment, cleanup and repeat |
| E | npm run bench:recovery | Missing nosniff header on known JSON, passive comparison with corrected control |
| F | tests/policy.test.ts and tests/cli.test.ts | Validation, machine-readable decisions, CLI reproduction and offline capsule verification |
| G | tests/lab-e2e.test.ts | Low-resource run, navigation during execution, map, policy download and mobile checks |

Use npm run bench:daybook and npm run bench:recovery after the first two benchmarks. The tests run serially. For local synthetic captures set ENSAY_CAPTURE to a private temporary directory. Keep .proof files out of version control. The reported navigation duration includes test-driver scheduling. It is a single observation.

## Website before publication

Run `npm run check:site` from the source root after installing Chromium. The checker maps the website directory to an offline Pages-style subdirectory in a fresh sandboxed browser. It verifies local destinations and anchors, the seven screenshot tabs, arrow-key wraparound, image decoding and document widths. The landing page and guide are checked at 1440, 390 and 320 CSS pixels with axe. The check does not visit GitHub or validate remote availability. Verify the public main ZIP link after merging and changing visibility. Run the same check in the public Verify workflow before deploying.

Run `npm run bench:security` for the [twelve defensive controls](SECURITY_LAB.md). The dashboard test selects a payment result at two viewport sizes, checks the recorded event and graph, exports a proof and evaluates the paired gate. The self-review suite separately checks constant SQLite statement text and common dashboard rendering sinks.

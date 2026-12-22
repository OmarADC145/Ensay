# ENSAY 0.3.0-beta.1 · private review record

A proposed Linux source prerelease. The [tested code](https://github.com/OmarADC145/Ensay/commit/e082b3d877f72e7bdf9abc486f2027254745ef24) is on [PR 1](https://github.com/OmarADC145/Ensay/pull/1). This directory records local results. No signed artifact, published tag, hosted CI pass or public site is implied.

## What changed

- Test twelve [business logic controls](../../SECURITY_LAB.md) in an isolated synthetic fixture. Reproduce a failed release gate and inspect a corrected comparison. Orbit now enforces server-owned totals and an exact order contract.

- Pick a permission level for an authorized local build. Rehearse a React journal with a volatile session and note service. Only restricted GET traffic reaches the selected port. A successful simulated edit can still fail the browser assertion.
- Follow an assertion through the observed action and response map. Jump to its recorded event, pin required checks and export a policy. Compare the result of the same test against a reviewed change.
- Interrupt a bounded stock fixture, confirm cleanup, rerun and inspect recovery and the corrected response header. The lab has no target field.
- Check the browser from setup. Keep decisions independent of models. The [CPU experiment](../../../packages/model-adapters/expanded.json) failed the unsafe-choice check. Structured output alone gives insufficient confidence to authorize actions.

## Local verification

From a clean source extraction on Linux x64, Node 24.22.3 and npm 11.19.1, run the following commands as a regular user. The extraction omits Git metadata, so raw runtime commit fields can be null. The recorded revision in [verification.json](verification.json) identifies the tested executable source. Documentation and records are updated separately.

```sh
node setup.mjs --no-start
npm run lint
npm run typecheck
npm test
npm run check:site
npm run bench
npm run bench:local
npm run bench:daybook
npm run bench:recovery
npm run bench:security
npm audit --json
npm sbom --sbom-format=cyclonedx --omit=dev --package-lock-only
node packages/cli/index.ts schema
```

The separate clean setup at b9e8d48 used the same lockfile and launcher. Setup installed locked dependencies, built the dashboard and Daybook, and launched offline Chromium 160.0.8195.19 with the sandbox requested. Rolldown reported two lucide-react client directive warnings in this browser-only build. The initial lint found an unused test import. After removal lint and type checking passed. The serial [suite](verification.json) on e082b3d passed all 80 tests with zero skipped, cancelled or pending in 101.18 s. See [integrated workflows A–G](../../TESTING.md) for coverage.

| Record | Observation |
| --- | --- |
| [Security lab](security.json) | 12 healthy observations, 12 deliberate regressions reproduced, 12 corrected. All 12 omission controls rejected. No real checkout or repository was inspected by this benchmark. |
| [Orbit Store](proofbench.json) | 422 twice, then 201. Three expected outcomes in 17.395 s. |
| [Local controls](proofbench-local.json) | 13/13 matched, two reproductions, 26/26 comparison decisions, zero false positives or negatives in this suite. 39.025 s. |
| [Daybook](daybook.json) | Two local.v2.changed failures and the same check passed on the patch. No upstream writes observed. 13.934 s. |
| [Recovery](recovery.json) | Two clients, 36 total requests. Twelve healthy responses, twelve controlled 503s, twelve healthy. First restored response in 16.7 ms from recovery start. Header omission and mitigation verified on this synthetic endpoint. |
| [Separate low-resource capture](low-resource.json) | 41 recorded events. One interaction while running took 261 ms via Playwright. Server RSS sample 165 MB. |
| [Audit](npm-audit.json) and [inventory](sbom.cdx.json) | Zero advisories reported at b9e8d48. No subsequent change to the external dependency graph. CycloneDX for production dependencies, excluding browser, OS and development tools. |
| [Proof schema](capsule.schema.json) | Structural grammar only. Use the CLI verifier for references, hashes and trace consistency. |
| [Website follow-up](site.json) | Offline Pages paths, seven screenshot tabs, arrow navigation, local links and six viewport checks. The site check ran separately at 36bc3ef. |

The host exposed two execution slots on a Xeon Platinum 8573C. Resource samples omit separate browser processes where indicated. The stock service shares a process with the driver. Timings are descriptive. Compare neither these samples to public service capacity nor the fixture counts to general detection accuracy.

## Distribution and limits

In this directory run `sha256sum -c SHA256SUMS` or `shasum -a 256 -c SHA256SUMS` to check the JSON bytes. Hashes do not authenticate a publisher. Benchmark times, IDs and SBOM serial numbers will vary. See [installation](../../INSTALL.md), [authorization](../../LOCAL_APPS.md), [risk review](../../AUDIT.md), [requirements](../../REQUIREMENTS.md) and [owner checklist](../../LAUNCH.md). Native Windows and macOS trials, public CI, Pages, approval and release publication remain outstanding. Back up the private data directory before changing versions.

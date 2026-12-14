# Progress · 2026-12-14

Private branch phase-ii/local-launch, based on 4f038a2. Existing v0.1.0-alpha at 5975a4d remains intact. Code checkpoint 1e14880 is a 0.2.0-alpha.1 review candidate. No public launch approved.

## VERIFIED locally

- Independent clean baseline passed 36 tests and the original benchmark. Added marker authorization, bounded loopback transport, two local fixtures, persisted flows, Scenario Studio, local cancellation, v2 evidence and shared repair gates. Browser tests exercise export, inspection, reconnection, failed task persistence and verification of its repair.
- Linux clean setup, lint, types, build, 55 tests with zero skipped, original benchmark, 13 paired-suite cases and 26 controls. See [records](docs/releases/v0.2.0-alpha.1/README.md) and [audit](docs/AUDIT.md).
- Static landing page and guide rendered locally at 320, 390 and 1440 px. No horizontal document overflow or automated axe violations at those viewports. Real Ghost User and local ONNX measurements have different purposes. Keep deterministic actions.
- Fixed mobile capture timing, overflow measurement and an accessible-name mismatch. Reviewed two secret scanner matches for a single public tokenizer SHA-256. npm audit reported zero advisories. No runtime npm dependency change.

## Open work

- EXPERIMENTAL operator-supplied GET apps, event correlation and model adapters. No arbitrary remote targets. Keep stress, security observations and fault tests in the demo.
- BLOCKED live Ollama evaluation, macOS and Windows verification, hosted public CI, Pages and release approval. No visibility or billing action authorized in this phase.
- PLANNED stronger network isolation, paged history, repeated comparisons and richer conditional flows. See [roadmap](ROADMAP.md).

## Continue

Check git status and the PR head. Work from the reviewed private branch. Follow [the setup guide](docs/INSTALL.md), run npm test after building, then npm run bench and npm run bench:local. Check the negative controls before widening any execution boundary. Complete [the publication checklist](docs/LAUNCH.md) with the owner.

## Phase III · baseline and bounded application support

Rechecked the personal repo, draft PR 1 and private visibility. Detached 0333159 passed clean npm ci, browser, lint, types, production build, 55 tests, Orbit and 13/13 local cases with 26/26 controls. Daybook now exercises a real React production build, SPA route, GET config and an explicit synthetic session. It failed twice at local.v2.changed and passed on the patch. The budget control was inconclusive. No write reached the fixture. See docs/REQUIREMENTS.md. Next verify static inspection, negative authorization and integrate recovery and evidence views.

Static checks passed with app JS disabled. axe depends on JS timers and previously timed out in this context. Inspection now explicitly excludes axe, API assertions and interaction. Use interactive mode for those operations.

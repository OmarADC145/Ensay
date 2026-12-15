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

## Phase III · release policy and CPU decisions

The CLI supports offline scenario and policy validation, scoped connections and tri-state release policies. The policy task passed 25 targeted tests including proof integrity and the CLI. An independent Orbit failure and repair matched both the checkout and exact-image gates. The expanded offline ONNX evaluation ran 24 choices per decoder. Greedy produced no valid answers. Constrained decoding returned 24 valid responses, 7 correct, and failed to stop on all four unsafe cases. Keep models outside execution authority. Model Hub controls were tested against a local provider fixture. Next verify the low-resource dashboard and isolated recovery workflow.

## Phase III · low-resource and recovery checkpoint

The first browser exercise could lose the Stop command while the form changed state. The dashboard now addresses a unique recovery job, waits for cancellation and keeps the ordinary run stop separate. tests/lab-e2e.test.ts passed with a real Daybook session, policy download, desktop and mobile axe checks, navigation during a run, acknowledged cancellation, immediate restart and verified fixture recovery. The local dashboard and runner passed lint and types. Next harden assertion records and complete final integration and packaging.

## Phase III · trace consistency

29 policy, editor and proof tests passed with zero skipped after rejecting false successful traces, inconsistent response links, unsupported capabilities and ambiguous response definitions. Type checking passed. Preserve legacy capsule reads. Next build the distribution and run the integrated gate once on the release code.

## Phase III · setup and public site

The 0.3.0-beta.1 code was extracted from Git into an isolated directory. node setup.mjs --no-start installed pinned dependencies, built both apps and launched offline sandboxed Chromium 160.0.8195.19. The first lint found an unused test import, removed before rechecking lint and types. The local website and guide passed 320, 390 and 1440 px checks and the seven gallery tabs loaded actual captures. Windows launch remains unverified. Next collect the full release records and audit history.

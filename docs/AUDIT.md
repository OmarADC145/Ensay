# Independent audit

## V1 private source review · 2967806

The review started at fc7fc55 on PR 1. It found an HTTP 200 access page could receive a normal static report, and a recheck could compare results after a change in measurement coverage. Both could mislead users about a repair. The new controls stop at recognized access gates and empty shells, label sparse results and withhold comparisons when sampled conditions differ. The link and TLS fixtures exercised denial, timed out reads and private destinations. UI tests cover cancellation and same-rule comparisons. [Scope and exclusions](V1.md).

The prior installation fast path relied on the existence of files before the sandbox test had succeeded. The new installation marker follows that check. Reopening runs the sandbox check again. An actual ZIP trial on Debian preserved a synthetic project across restart. A Windows wrapper and written steps cannot qualify native Windows behavior.

Gitleaks scanned the four new commits and the extracted tracked source separately. It reported one generic key match in the delta and four matches in the source. Each was the public tokenizer SHA-256, verified by hashing the local file and comparing the exact flagged lines. No credentials were detected in this scope. Package manifests, lockfile, licenses and GitHub workflows did not change. This was a scoped review without an independent security certification.

## Connect boundary review · 74a3043

| Priority | Observation | Resolution and evidence |
| --- | --- | --- |
| Launch blocker | The Windows owner installed and opened ENSAY but could not connect a storefront through the local marker workflow | Separate public single-page read. [Controlled browser acceptance](CONNECT.md) passes. Owner validation against an approved storefront remains open |
| High | Arbitrary destination selection and real browser navigation would expose the workstation or permit unintended requests | Separate pinned transport and offline reconstruction. tests/connect.test.ts covers mixed private answers, path limits, redirects and budgets. benchmarks/connect-tls.ts covers real TLS hostname enforcement on loopback |
| High | Provider grants and private contents could leak into results | Fixed operations, request-scoped credentials, allowlisted metadata, report omissions and no project persistence. Fixture tests in tests/providers.test.ts and tests/connect-e2e.test.ts. No live token trial |
| Medium | The first Stop trial delivered the same inspection ID twice | Rejected duplicate IDs during the request window. API and browser tests count exactly one outbound attempt after cancellation |
| Medium | A removed image can make a failure disappear without an explicit pass | Recheck requires a matching final page and explicit pass. tests/connect.test.ts covers missing results and changed mode or page. tests/direct-fix.test.ts independently checks the approved HTML copy |

See [residual trust and resource limits](THREAT_MODEL.md). Browser containment does not replace operating system isolation. No external site security assessment was performed.

## Business logic review at e082b3d

This review covers the ENSAY code paths named below. The deliberately defective revision in [Security lab](SECURITY_LAB.md) is an isolated teaching fixture. Its findings are separate from this assessment.

| Scope | Review result and evidence | Residual limits |
| --- | --- | --- |
| Admin, user isolation and privilege changes | Local origin, Host, API header and request-field tests in server.test.ts. Scheduler constrains replays to the selected project. security.test.ts rejects a target, custom scenario and permission mismatch. | Single-user trust domain. A project ID is not an authorization boundary. There is no multi-tenant role system. |
| API keys and Git | Authorization challenges persist as digests. Key variants are checked by self-review.test.ts. Gitleaks 8.30.1 scanned b9e8d48..e082b3d with redaction, five commits, zero matches. Earlier results below. | A trusted local process can access local client data. Scanners and masking can miss secrets. Rotate any real exposed credential. |
| Price, quantity, payments and discounts | Orbit previously ignored extra order fields and issued a receipt without recomputing a total. Medium risk for fixture credibility. The server now rejects unknown fields and computes 24,900 cents per item. Tests cover 1 and 9, rejected counts, price, coupon, role and paid fields. The UI checks amount and currency. | The original SKU mismatch remains intentional. No payment or discount service exists. Authenticity and coupon policy are synthetic-only experiments. |
| Prompt injection | Model route tests enforce typed inputs, fixed local provider and deterministic evidence selection. No model has execution, permission, or gate authority. | Constrained model evaluation failed safe abstention. Never promote a proposed decision based on structure alone. |
| Rendering | self-review.test.ts checks top-level dashboard TS and TSX files for direct HTML insertion APIs and environment reads. Capsule handoff regenerates rule facts from a closed vocabulary. Orbit templates interpolate bounded counts and constants. | This narrow source check omits nested files, indirect calls, third-party code and contextual browser behavior. |
| SQL | TypeScript AST test checks literal arguments to direct prepare and exec calls in storage.ts. User values use SQLite bindings. Synthetic account lookups use a fresh memory database, closed in finally. | A literal check cannot establish the semantic correctness of every query. |

## Phase III delta · 0.3

The isolated 0333159 checkout passed clean setup, compilation, lint, types, all 55 tests and both original benchmark commands. The prior positive reports reproduced. Its verification did not cover simulated writes, recovery job isolation or model abstention.

| Impact | Finding and change | Evidence |
| --- | --- | --- |
| High | Unscoped application writes would cross the approved target boundary. Only reserved paths are intercepted by the volatile synthetic service. Real app transport remains GET-only. | Daybook counts any upstream write and rejects non-disposable use. |
| High | Successful status could be inconsistent with evidence for newly introduced branch and response nodes. Enforce source links, scope, observed document responses and successful path completeness. | Negative controls in daybook.ts, proof.test.ts and local-editor.test.ts |
| Medium | JS-free inspection stalled while running the JS-based accessibility audit. Unsupported combinations are now refused before launch. | Static browser test in local.test.ts |
| Medium | Operator cancellation could leave the recovery form without a reliable acknowledgment. Use an experiment-specific identifier and await cleanup. | lab-e2e.test.ts stops, restarts and checks recovery. |
| Medium | Valid structured output did not guarantee safe action selection. Keep model decisions disconnected from execution. | Expanded offline evaluation, four unsafe cases, zero safe abstentions for the constrained decoder. |

### Review at b9e8d48

Gitleaks 8.30.1 scanned Git history with redaction. Three generic-key matches in the two local model result files and evaluate.py matched the same public tokenizer.json SHA-256, verified against the local tokenizer. No credential was identified among those results. No allowlist was added. No one scanner can rule out undiscovered sensitive data. Review images and non-text assets before publication.

The lock-based npm audit reported zero known advisories at query time. The [CycloneDX inventory](releases/v0.3.0-beta.1/sbom.cdx.json) omits dev dependencies. The [complete package list](licenses/npm.md) covers those as well. Production builds keep upstream notices. Read [trust boundaries](THREAT_MODEL.md) before running untrusted input. The app bridge is for disposable, operator-owned builds. A marker is evidence of control at check time. It cannot prevent a process on the same computer from replacing a listener. SQLite and user-approved captures need local file protection.

See [current release records](releases/v0.3.0-beta.1/README.md). The following audit is the historical 0.2 report.

## Historical 0.2 review

The starting point was a clean detached checkout of main at 4f038a2. The authenticated personal account OmarADC145 had admin access to the private OmarADC145/Ensay repository. The existing prerelease v0.1.0-alpha resolves to 5975a4d. Publication remains an owner decision. No change to visibility was attempted.

## Baseline

On Linux x64 with Node 24.22.3, npm ci, browser installation, lint, typecheck, build and all 36 tests succeeded. The original benchmark repeated HTTP 422 and observed HTTP 201 after repair. Durations were 5,346 / 4,842 / 4,730 ms with 48 samples per run. A passing baseline did not cover another application. The dashboard entry was 368.39 kB (113.55 kB gzip).

## Findings and decisions

Severity reflects impact within the intended single-user environment. These are engineering findings, not an external certification.

| Priority | Finding | Remediation and verification |
| --- | --- | --- |
| High | A URL parameter alone would allow unintended services and redirects. The old fixture-only route could not safely support arbitrary apps. | New local mode requires marker proof, a numeric loopback destination, scoped GET bridge, offline context and bounded resources. Tests in local.test.ts cover redirects to another local listener, invalid paths, oversized responses, cancellation, restart, revoked ownership and stale revisions. |
| High | A shared preview could expose local evidence and controls outside a single-user boundary. | Shared preview startup disabled. Dashboard binds only to 127.0.0.1. Host, origin and mutation headers remain enforced. Never forward this port. |
| High | Matching mutable messages or just seeing green can miss a removed check. | Versioned check IDs, flow comparison and trace validation shared across interfaces. ProofBench deliberately changes or omits required evidence. |
| High | Screenshots, raw browser errors and ownership tokens could expose test data. | Local captures require consent. Mask controls and data-ensay-private. Withhold error details, response bodies and URLs. Persist only a digest. Check sample proof bytes for the marker. Images can still contain sensitive text. |
| Medium | Environment information collected during export can drift from execution. | v2 records run-time metadata and distinguishes exporter details. Fingerprints and checksum validation have negative tests. Legacy envelopes still verify. |
| Medium | Screenshot capture raced mobile document navigation. Four guide trials initially returned inconclusive. | Wait for same-origin link destination and load after activation. Repeat both original and corrected guide journeys. |
| Medium | Mobile visual viewport expansion hid overflow. The first post-navigation benchmark missed a known regression. | Use document client width as reference. The wide guide now triggers overflow. Preserve healthy control. |
| Medium | Unrestricted history refreshes were expensive during runs. | SSE identifies the changing run. Full state still loads on structural changes. No claim about large-scale performance. |
| Medium | A new timeline label failed automated accessible-name checks. | Preserve visible side, outcome and time in the accessible label. Re-run the full comparison test with axe. |
| Low | First setup required several commands and the second test app had no guide. | Node launcher and static local guide. See INSTALL.md and LOCAL_APPS.md. |

## Scope and limitations

Reviewed source, lockfile, API, import paths, stored results, model boundaries and workflow permissions. No active security checks ran against external applications. npm audit returned zero known advisories at review time. Gitleaks 8.30.1 reported the same tokenizer digest in the evaluation script and data file. Independent SHA-256 over the downloaded tokenizer matched exactly. This is a public file checksum. No credential was identified in the reviewed changes. Retain the hashes for reproducibility.

The host, test server and local model service must be trusted. Port replacement after marker verification, unexpected GET side effects, browser or OS defects, malicious local processes, mislabeled revisions, app code influencing page-side observations and incomplete screenshot masking remain risks. A private network namespace or VM, external review and repeat measurements across hosts are outside this validation. No unresolved critical defect was identified in this scope. See [threat model](THREAT_MODEL.md), [records](releases/v0.2.0-alpha.1/README.md) and [owner checklist](LAUNCH.md).

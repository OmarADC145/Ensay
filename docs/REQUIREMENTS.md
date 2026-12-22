# ENSAY requirements and verification ledger

## V2 Reimagined · public repository, draft review

See [acceptance boundaries](V2.md) and [operator steps](OMAR.md).

| Requirement | Status | Scope |
| --- | --- | --- |
| New run follows the chosen target | VERIFIED | Public and ZIP fixtures in real Linux Chromium. One project’s session reports and explicit remembered domain. |
| Desktop with no dashboard TCP port | VERIFIED | Linux private pipe, nonce, frame checks and transfer. Windows installer acceptance still open. |
| Website visitor team | VERIFIED | Offline mobile, keyboard and large text on the same static response with zero extra traffic. |
| Application team | VERIFIED | Three profiles on a disposable task app, SQLite, independent proofs, combined cancellation and scheduling mismatch. |
| Shopify archives | VERIFIED | Bounded ZIP directory inventory only. No Liquid execution or validation of a live shop. |
| Live storefront / Admin API | BLOCKED | Requires an authorized owner trial. DNS proves control only. |
| Lightweight Intelligence | VERIFIED | [Local + loopback API](records/reimagined-ai.jsonl), 13 fixed guide cases each. No hosted model claim. |
| Windows x64 | IMPLEMENTED | [Signed package](records/reimagined.json), [full transfer](records/reimagined-transfer.json). Native GUI, Credential Manager and update acceptance pending. |
| General release | BLOCKED | [Owner review and release gates](LAUNCH.md). Repository visibility already public. |

## Earlier desktop qualification

| Requirement | Status | Evidence and remaining acceptance |
| --- | --- | --- |
| URL, ZIP and demo entry | VERIFIED | Linux Chromium, controlled HTTPS, file and demo. No live customer destination tested. |
| Explain a finding locally and by API | VERIFIED | [Packaged UI results](records/packaged-ai.jsonl) on Linux. CPU MiniLM and a real loopback llama.cpp endpoint. Curated ranking only. |
| Optional hosted embeddings | BLOCKED | OpenAI flow implemented. Authorized provider acceptance pending. No credentials or spend used. |
| Windows x64 installer and credential vault | IMPLEMENTED | [Package](records/desktop.json) built with embedded runtime. Native Windows launch, storage and warnings untested. |
| Signed updates, cancellation and restart | EXPERIMENTAL | [Linux window](records/update.json), [Windows file transfer](records/desktop-transfer.json). Validate A → B and recovery on Windows. Public channel, key custody and OS signing unresolved. |
| Publication | BLOCKED | Owner review, [acceptance](OMAR.md), [release checklist](LAUNCH.md) and explicit authorization. |

## V1 evaluation

See [acceptance and capability status](V1.md) and [the latest checkpoint](../PROGRESS.md). The earlier Connect and Phase III entries describe verification at their original scopes. The release gates require a clean archive trial, usable restricted-page handling, matching evidence, documented provider limits, a native Windows trial and an approved public test storefront. A private CI skip does not qualify any platform.

## ENSAY Connect · founder acceptance

| ID · priority | Requirement | Status | Evidence | Remaining boundary |
| --- | --- | --- | --- | --- |
| C1 P0 | Open Mission Control → paste public HTTPS URL → select mode → inspect → save | VERIFIED | tests/connect-e2e.test.ts, [real UI captures](CONNECT.md) | Linux Chromium, synthetic site. Static DOM only. No customer or live Shopify acceptance |
| C2 P0 | Scoped GET, sampled HEAD, public JSON, SSRF controls, timeouts and cancellation | VERIFIED | tests/connect.test.ts, tests/connect-e2e.test.ts, benchmarks/connect-tls.ts | Controlled DNS and transport plus real local TLS. IPv4 only. [Residual risks](THREAT_MODEL.md) |
| C3 P0 | Optional exact-host DNS proof | VERIFIED | One-time TXT positive, negative and scope controls in tests/connect.test.ts | Fixture DNS. GoDaddy, Cloudflare and Shopify instructions. No writes or new permissions |
| C4 P0 | Direct Shopify and GitHub reads | EXPERIMENTAL | tests/providers.test.ts and UI disconnect. [Access scope](PROVIDERS.md) | Identity metadata only. Live provider verification BLOCKED pending authorized development accounts |
| C5 P0 | WordPress and custom APIs | IMPLEMENTED | tests/connect.test.ts and UI JSON trial | Public markup and JSON shape, synthetic wp/v2. No WordPress admin or authenticated API |
| C6 P0 | Approved HTML diff, local copy, same source assertion and public recheck | VERIFIED | tests/direct-fix.test.ts, tests/connect-e2e.test.ts, tests/connect.test.ts | Missing language only. Independent optional page recheck. No writes to original, deployment, theme editing or branch creation |
| C7 P0 | Native Windows storefront acceptance | BLOCKED | Owner launched previous build and reported the marker failure. [Windows instructions](INSTALL.md) | Requires Windows and an approved public test storefront. Keep repository private and PR in draft |
| C8 P1 | Managed DNS, repository changes and development theme workflows | PLANNED | [Integration choices](CONNECT.md) | Need separate scoped grants, sandbox accounts and review. No elevated permissions requested |

## Phase III ledger

IDs refer to Phase III section numbers. Each row groups requirements sharing the same implementation and evidence. I and II identify founding and public-launch directive sections with equivalent scope. Priority follows III §39. Status applies only to the scope named. The final column identifies dependencies, missing evidence and exclusions. Verification is local unless explicitly qualified. Paths are repository-relative or filenames under apps/dashboard. Reproduce records using docs/TESTING.md. This ledger and PROGRESS.md are the continuation entry points.

| ID · priority | Requirement and earlier coverage | Status | Implementation | Verification and evidence | Dependency or remaining limit |
| --- | --- | --- | --- | --- | --- |
| 01 P0 | Product, identity and evidence loop · I1–2 II1 | VERIFIED | README.md, apps/dashboard, apps/server | tests/e2e.test.ts, local-e2e.test.ts | Local single-user workflows only |
| 02 P0 | Free offline core, privacy and licensing · I3 II2 | VERIFIED | package-lock.json, THIRD_PARTY.md | Clean install, npm audit, receipts in AUDIT.md | Setup needs npm and Playwright downloads. GitHub for collaboration. No hosted inference, paid services, telemetry or external BYOK implementation |
| 03–05 P0 | Inventory, resource-aware execution, branch and clean baseline · I12–14,17 II3,26 | VERIFIED | AGENTS.md, PROGRESS.md and this ledger | Detached 0333159 checkout, 55 tests, 13 trials and 26 controls | Linux x64. Preserve unsupported items below |
| 06a P0 | Read-only inspection and interactive GET mode, explicit port consent, marker, project metadata, local health and revocation · I11 II4 | VERIFIED | packages/runner/boundary.ts, apps/server/authorization.ts | tests/local.test.ts, local-e2e.test.ts | Single IPv4 origin. Test build must serve marker. No project directory execution |
| 06b P0 | Static, server-rendered, SPA, React, forms, APIs and persistence | VERIFIED | apps/fixtures, examples/flows | npm run bench:local and bench:daybook | Direct relative resources. Vite build, no hot reload, real login or externally hosted service |
| 06c P0 | Disposable session and CRUD | VERIFIED | packages/runner/disposable.ts | Daybook paired revisions, forwardedWrites zero | Per-run memory mock. No backend writes. Resilience and security restricted to built-in disposable fixtures |
| 06d P1 | Vue, Svelte, Angular, arbitrary dev servers and application restart | PLANNED | docs/LOCAL_APPS.md | Need framework-specific production builds and routing suites | Unverified inline scripts, dev sockets and external assets. Process lifecycle stays operator-controlled |
| 07a P1 | Goal, device and input, patience, pace, network, action budget, visible choices and reproducible seed · I5 II5 | IMPLEMENTED | packages/protocol/local.ts, packages/runner/local.ts, Local.tsx | Daybook, local editor and profile tests | Fixed device sizes. Returning preference has no history across runs. Synthetic behavior cannot estimate human satisfaction |
| 07b P1 | Adaptive model navigation, unbounded browsing, user research | BLOCKED | docs/MODELS.md | Measured constrained action accuracy | Untrusted pages and weak decisions preclude model authority. Human validation requires real participants |
| 08 P1 | Provider selection, limits and CPU model evaluation · I8 II5 | EXPERIMENTAL | ModelHub.tsx, packages/model-adapters | docs/MODELS.md, model-expanded.test.ts | No live Ollama or alternate family benchmark. No weights shipped |
| 08b P1 | Reject unsafe action suggestions in the research adapter | FAILED | packages/model-adapters/expanded.json | 0 of 4 constrained unsafe cases rejected | Keep model output isolated from browser decisions |
| 09 P1 | Grounded assistant, deterministic fallback and action boundaries · II5 | VERIFIED | packages/model-adapters/index.ts, Inspect.tsx | tests/models-real.test.ts | Bounded intents and references. No general conversational inference |
| 10 P1 | Failure DNA, same-step event graph, confidence and hypotheses · I6 II6 | EXPERIMENTAL | Inspect.tsx | Inspect from a failed event | No instrumented span IDs or proof of causal direction |
| 11 P0 | Versioned proof, runtime context, hashes, bounded untrusted imports and safe inspection · I6 II7 | VERIFIED | packages/evidence, Capsule.tsx | tests/proof.test.ts, CLI verify and local-e2e | No signatures or universal canonicalization. Masking cannot remove all sensitive pixels |
| 11b P0 | Document and response provenance, branch and action budgets | VERIFIED | packages/evidence/index.ts and packages/protocol/compare.ts | 29 targeted proof, policy and editor tests | First matching response only. No authenticated signer |
| 12 P1 | Discrete playback, speed, keyboard, filtering and assertion links · II11 | IMPLEMENTED | Inspect.tsx, Compare.tsx | Browser replay test and screenshots | No continuous video, synchronized multi-player replay or automatic minimal extraction without revalidation |
| 13 P0 | Matched comparisons, execution completeness, environment and identity checks · II8 | VERIFIED | packages/protocol/compare.ts | benchmarks/local.ts, daybook.ts, tests/comparison.test.ts | No statistical claims, revision labels declared by operator. No automatic comparison of physical host state |
| 14 P1 | Node editing, order, connections, branching, repetition, validation, undo/redo, import, export and CLI · II9 | VERIFIED | Local.tsx, local-edit.ts, Studio.tsx | tests/local-editor.test.ts, studio.test.ts and browser runs | Short graph with forward skip edges only. General loops, variables, composition and recording need new validation and redaction contracts |
| 15 P1 | Navigation, controls, synthetic forms, visibility, API status and JSON fields, empty and error states, persistence, JS errors · I5 II4 | VERIFIED | packages/runner, examples/flows | Orbit, Tasks, Guide, Daybook | Custom checks declarative. Loading and validation require app-specific test IDs. No general schema or database verification |
| 16–18 P1 | Capped load, network faults, restoration and passive policy experiments · I5 II10 | VERIFIED | packages/runner/probes.ts, recovery.ts | tests/recovery.test.ts and bench:recovery | Disposable only. Same-process conditions cannot identify machine vs service saturation. No distributed traffic |
| 17b P1 | Dependency, SBOM, secrets and config review · I11 II21 | VERIFIED | THIRD_PARTY.md, docs/AUDIT.md | npm audit, CycloneDX and Gitleaks for ENSAY | No generic project directory scanner, credential handling, active security tests or vulnerability guarantee. OSV, Trivy and ZAP alternatives in RESEARCH.md |
| 17c P0 | Twelve business logic controls, manual review, paired policy, CLI and proof replay | VERIFIED | [Security lab](SECURITY_LAB.md), packages/runner/security.ts | tests/security.test.ts, security-e2e.test.ts, benchmark security.json | Disposable fixtures only. No Git access, real accounts, payment processing or connected app scanning |
| 17d P0 | ENSAY source and regression review | VERIFIED | apps/demo, apps/server/storage.ts | tests/self-review.test.ts, runner.test.ts, [audit](AUDIT.md) | Single-user trust assumptions, partial static checks, no broad security guarantee |
| 19 P1 | axe, keyboard, contrast, semantic labels and structure, responsive overflow, slider, pixel difference · I5 II10 | VERIFIED | packages/runner, Compare.tsx | local benchmark controls and browser tests | Chromium only. Manual focus and motion review required. Overlap, shift tracking, configurable sensitivity and other browsers need baselines |
| 20 P2 | Observed request and action relationships, filtering and zoom | VERIFIED | EvidenceMap.tsx | tests/lab-e2e.test.ts, docs/screenshots/observed.png | Links are step-local or explicit response references. No service topology inference or distributed tracing |
| 21 P1 | Supervised correction, agent handoff and independent retest · I6 II12 | VERIFIED | packages/evidence, packages/cli, Compare.tsx | Proof MCP tests, local CLI replay and compare | Operator applies changes. No automated edits, deployments or external editor tests |
| 22 P3 | Repeated healthy and broken fixtures, negative controls, metrics · I6 II17 | VERIFIED | benchmarks | docs/PROOFBENCH.md | Oracle precision only on supplied cases. Model measurements independent |
| 23 P2 | Dark, light, OLED, density, motion, palette, preferences, collapsible navigation, mobile and errors · I7 II13 | IMPLEMENTED | main.tsx, style.css | tests/e2e.test.ts, docs/screenshots | No exhaustive assistive technology testing. System font fallback and host affect layout |
| 24–25 P2 | Live SSE, resource counters, history, charts, evidence selection and time inspection · II14 | IMPLEMENTED | Charts.tsx, apps/server | Dashboard E2E and manual rendering | Not all charts support pan, overlays or synchronized cursors. No invented readiness score |
| 26 P2 | Guided first run, help and onboarding · I7 II15 | VERIFIED | main.tsx, docs/INSTALL.md | Orbit E2E and owner quick start | Local account must support Chromium sandbox |
| 27 P2 | Streaming, retention, budgets, reduced footprint, abort and cleanup · I9 II16 | IMPLEMENTED | apps/server, packages/runner | tests/server.test.ts and benchmark RSS | No hard OS quotas, paged history or full list virtualization. No physical i5 validation |
| 28 P0 | Cross-platform source launcher, reinstall, backup and upgrade · II15 | VERIFIED | setup.mjs, docs/INSTALL.md | Linux clean archive test | Windows and macOS BLOCKED on native runner evidence. No signed binary or desktop wrapper |
| 28b P2 | Offline Chromium doctor and Windows command wrapper | IMPLEMENTED | setup.mjs, Start-Ensay.cmd | Linux doctor and setup passed | Windows wrapper awaits native qualification |
| 29 P3 | Public site and guide · II20 | IMPLEMENTED | website, .github/workflows/pages.yml | npm run check:site, offline Chromium | Hosting BLOCKED pending publication. No custom domain |
| 30 P3 | CLI, read-only MCP and extensibility · I10,16 II19 | IMPLEMENTED | packages/cli, docs/EXTENSIONS.md | CLI and proof tests | Community templates through Git. Dynamic third-party code excluded until sandboxed |
| 31 P1 | Release policies and machine-readable gates · I6 II19 | VERIFIED | packages/protocol/policy.ts | CLI examples and policy tests | Explicit invocation only. Never blocks a deployment by default |
| 32–33 P0 | Privacy, trust, redaction, path, origin, process, CI and history review · I11 II21 | VERIFIED | docs/THREAT_MODEL.md, docs/AUDIT.md | tests/proof.test.ts, local.test.ts, server.test.ts | Trusted OS account, unencrypted SQLite, potential sensitive scenario content and port replacement |
| 34 P4 | Research, alternatives and differentiation · I4 II18 | EXPERIMENTAL | docs/INNOVATION.md, docs/RESEARCH.md | Compare with negative controls | No claim of market novelty. Arbitrary scenario generation and minimal reproduction remain research |
| 35 P0 | Integrated acceptance A–G · I13 II24 | VERIFIED | docs/TESTING.md | E2E, CLI, policy, recovery and Daybook runs | Linux test cases only, [records](releases/v0.3.0-beta.1/README.md) |
| 36–37 P3 | English docs, maintainers, contribution guidance, program research and adoption · I14,16 II22 | IMPLEMENTED | docs/OSS.md, docs/LAUNCH.md, CONTRIBUTING.md | Link review, official OpenAI material | No verified third-party adoption, application or public announcements |
| 38–42 P3 | Public release, visibility and distribution · I15,18 II23–27 | BLOCKED | docs/LAUNCH.md and PR 1 | Owner steps and private CI state | Owner approval required. Previously rejected uploads remain unavailable. Public CI and Pages await visibility change |

## Release gates for the private candidate

| Gate | Evidence and limits | Status |
| --- | --- | --- |
| Functional | Linux workflows A–G in [testing](TESTING.md). Single user, Chromium and supported builds only. | VERIFIED |
| Intelligence | Evidence references and deterministic fallback exercised. Live Ollama blocked. Autonomous selection failed safe-choice evaluation and remains disconnected. | EXPERIMENTAL |
| Quality | [80 tests](releases/v0.3.0-beta.1/verification.json), both builds, lint, types and five benchmark commands. | VERIFIED |
| Security | [Scoped local review](AUDIT.md), consent, import, transport, lock inventory and history checks. No certification of arbitrary apps or operating systems. | VERIFIED |
| Experience | Browser exercises for the first project, local sessions, cancellation, mobile views and website. Manual assistive technology and cross-platform trials pending. | IMPLEMENTED |
| Distribution | Private source, setup, site and checksum records prepared. Hosted jobs skipped while private. Owner approval, OS results, public release and live site pending. | BLOCKED |
| Financial | No paid service, billing, hosted inference or additional expenditure in these checks. | VERIFIED |

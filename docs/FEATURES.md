# Feature status

See [V2 Reimagined](V2.md) for the current scope and [the verification ledger](REQUIREMENTS.md).

## Historical baseline · 0.3.0-beta.1

**VERIFIED** has an observed result or executable check at the stated scope. **IMPLEMENTED** has working code with incomplete validation. **EXPERIMENTAL** identifies an intentionally narrow contract or limited evidence. **PLANNED** has no shipped implementation. **BLOCKED** identifies a concrete dependency. **FAILED** records an unmet experimental criterion. [Progress](../PROGRESS.md) records publication and test status.

| Area | Status | Scope and boundary |
| --- | --- | --- |
| [ENSAY Connect](CONNECT.md) | VERIFIED | Browser and controlled transport tests cover URL-first review, overflow, ten axe rules, HEAD sample, JSON shape, TXT flow, export, cancellation and matched recheck |
| [Provider metadata](PROVIDERS.md) | EXPERIMENTAL | One-time GitHub and Shopify reads using substituted provider responses. Live integration pending |
| [Approved HTML copy](DIRECT_FIX.md) | VERIFIED | Local missing-language diff, approval, exact source recheck and download. No edit to the original site |
| Foundation and projects | VERIFIED | npm workspaces, strict TypeScript, project creation and removal, local API, SQLite recovery, retention, settings and single-writer locking |
| Mission Control | VERIFIED | Actual backend data, live SSE invalidations, history, finding counts, latest-run probe chart, event navigation and cancellation |
| Dashboard preferences | IMPLEMENTED | Light, dark, OLED, density, reduced motion, command palette and collapsible sidebar. No full platform or assistive technology matrix. |
| Local app connection | VERIFIED | GET-only IPv4 loopback, marker verification, Tasks and Guide, screenshots off by default. No authenticated remote or production targets. |
| Repair evidence | VERIFIED | Recorded versioned checks and matched trace prefixes. A passing but weakened flow cannot verify an earlier failure. |
| Local app compatibility | EXPERIMENTAL | Effects of CSP, synthetic origin and network restrictions vary by build. |
| Static website | VERIFIED | Locally rendered landing page and guide. Hosting is BLOCKED pending publication. |
| Sandbox Factory | VERIFIED | Orbit Store, a fresh in-memory session in disposable mode and an isolated recovery mock. Fresh Chromium process and context per journey. Fixed API contract and switchable payload. No VM isolation. |
| Ghost Users | VERIFIED | Seeded desktop clicks, mobile taps and keyboard navigation. Bounded flows, named presets, explicit visible choices and time budgets. No consumer opinions or model agents. |
| Integrity and API contract | VERIFIED | Cart state after reload, order response, receipt, empty cart, runtime error events and negative tests. No generic OpenAPI or CRUD suite. |
| Scenario Studio | VERIFIED | Orbit editor and local v2 conditional flows with bounded repetition, reorder, undo, custom scenarios, validated JSON exchange, CLI execution and maximum 16 steps |
| Time Machine | VERIFIED | Discrete screenshot and event replay, filtering, seeking, playback and technical data. No runtime rewind or video recording. |
| Evidence map | VERIFIED | Zoom, filter, response links, step reach counts, recorded control centers and distinct outcome sequences. No inference of internal services. |
| Resilience lab | VERIFIED | Bounded scripted outage, recovery, passive header retest and JSON export. No traffic to the project. |
| Scoped local mode | VERIFIED | Static JS-off inspection, interactive browser GET, disposable synthetic session and scoped in-memory CRUD. |
| Failure DNA | EXPERIMENTAL | Interactive sequence of up to seven same-step observations in the preceding five seconds. No general root cause inference. |
| Proof Capsule and privacy | VERIFIED | v1 reader and v2 JSON, bounded masked PNGs, redaction, SHA-256, offline verification, export, explicit reproduction and deletion. No signature or encryption. |
| Parallel Universe | VERIFIED | Matched checkout and local scenario comparison, test completeness guard, finding changes, screenshot pairing, slider, side by side and RGBA diff |
| Supervised repair | VERIFIED | Review the built-in payload change and run again. A separate comparison checks the matched evidence. No external source edits. |
| Stress and metrics | VERIFIED | 1–4 adaptive local workers, up to 24 requests each, timings, errors and throughput. Journey probes are separate. No capacity claims. |
| Network Lab and chaos | VERIFIED | Added browser delay and simulated offline order submission in a controlled fixture. No dependency infrastructure faults. |
| [Security lab](SECURITY_LAB.md) | VERIFIED | Twelve fixed controls, simulated payments, credential markers, SQLite, defensive guidance and recorded repair verification. No connected targets. |
| Security observations | VERIFIED | Passive fixture header and cookie policy checks, local boundaries and dependency audit during development. No general vulnerability scanner. |
| Accessibility and layout | VERIFIED | Final-screen axe check, keyboard journey and horizontal overflow observation in Chromium. No conformance certification. |
| Intelligence | VERIFIED | Deterministic questions with event references, CLI and browser, no model needed |
| Optional Ollama | EXPERIMENTAL | Local-only model discovery and intent routing. Mock transport tested. No real-model accuracy claims. |
| Real-model benchmark | VERIFIED | Separate CPU ONNX experiment. Navigation accuracy was insufficient for autonomous action. See [results](MODELS.md). |
| CLI, release gates and ProofBench | VERIFIED | Orbit plus three independent apps and negative controls. Explicit exit-code gates and optional p95 budget. |
| MCP | EXPERIMENTAL | Bounded read-only resource over stdio. Protocol tests with a child process. No external agent integration test. |
| Community | IMPLEMENTED | Public-format scenarios, CLI, issue and PR templates, internal engine interface and contribution instructions |
| Additional features | PLANNED | Instrumented service topology, distributed traces, aggregate heatmaps, independent learned agents, complex graphs, unrestricted app protocols, cross-browser matrix, dependency database, in-app SBOM export, signed proofs, extension runtime, hardware quotas and desktop packaging |

## Interpreting data

Mission Control's total and finding counts include all retained runs. A repeat finding counts again. Pass rate divides passed runs by the sum of passed and failed runs, across all scenarios and engines. Aggregate p95 pools retained terminal samples. The chart uses only the displayed run. The load engine exercises the same stock handler across demo revisions.

The scheduler reports passed, failed, cancelled or inconclusive. A disabled accessibility check emits a skipped event. Missing steps are untested. There is no universal per-assertion status matrix. A passed run covers only what it actually executed.

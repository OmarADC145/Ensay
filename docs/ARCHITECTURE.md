# Architecture

## Local application path · 0.2

[Local flows](LOCAL_APPS.md) are separate from the Orbit v1 recipe below. The server issues a random marker, verifies a fixed GET on the selected port and stores a digest in SQLite schema 2. Each local run rechecks the marker. Local execution takes the validated flow as authoritative. A v1 scenario summary preserves project history and chart compatibility. The local runner launches fresh sandboxed Chromium offline, mediates resources at a synthetic origin and never schedules stock probes. The target process belongs to the operator.

Live SSE invalidations identify the active run for interim reads. Structural changes refresh the retained state. Time Machine and comparison read recorded checks. Repair decisions are shared by UI and CLI in packages/protocol/compare.ts. The editor, inspector and Model Hub load on demand. See [trust boundaries](THREAT_MODEL.md).

## Orbit path and shared modules

ENSAY is a modular, single-user application. One Node process owns two listeners and a SQLite database. Sandboxed Chromium runs in separate child processes. There is no hosted control plane.

| Boundary | Implementation | Responsibility |
| --- | --- | --- |
| Client | [apps/dashboard](../apps/dashboard) | React renders server state. Studio and Compare are lazy-loaded. The production build includes local fonts and third-party notices. |
| Server | [apps/server](../apps/server) | Loopback HTTP, SSE invalidation, request validation, static assets, one scheduler, migrations and evidence retention. |
| Fixture | [apps/demo](../apps/demo) | Ephemeral registered origin, static storefront, cart persistence, order validation and stock delay. |
| Shared protocol | [packages/protocol](../packages/protocol) | TypeScript domain types, v1 scenarios and runs, Zod parsers, allowed steps, presets and engine callbacks. |
| Execution | [packages/runner](../packages/runner) | Browser profiles, assertions, accessibility audit, controlled browser failures and bounded HTTP probes. |
| Evidence | [packages/evidence](../packages/evidence) | Redaction, strict completion schema, portable proofs and offline validation. |
| Integrations | [packages/cli](../packages/cli) | REST client, gates, file size checks and a separate read-only MCP process. |
| Intelligence | [packages/model-adapters](../packages/model-adapters) | Deterministic interpretation and evidence references. Optional local model routing in CLI only. |

## A run from start to finish

1. The server opens the store and starts a lab on a loopback port. The browser app fetches `GET /api/state` and subscribes to `GET /api/events`. Each SSE message invalidates the snapshot. PNGs are fetched separately. The UI has no seeded results.
2. `POST /api/runs` accepts a project, scenario, engine and optional replay ID. The scheduler captures the demo revision. For replay it restores the original engine, input and revision inside that project. A competing request receives 409.
3. The runner checks lab ownership and input validity. Journey mode runs a fresh browser session in parallel with a single probe worker. Load mode starts only the bounded stock workers. Browser faults apply to the browser path.
4. The scheduler timestamps events using a monotonic elapsed clock. Findings use zero-based event indices. A screenshot is stored by SHA-256 before its check event is emitted. Samples, events and findings are checkpointed on a 200 ms dirty interval. The UI can inspect an unfinished run.
5. The runner closes its browser and awaits probe cleanup. The scheduler saves a terminal verdict and notifies subscribers. Cancellation and timeout have separate outcomes. An interrupted database session is recovered as inconclusive on the next startup.
6. A terminal run can be exported. The [proof reader](EVIDENCE_FORMAT.md) checks structure, references and digest integrity before explicit reproduction. The [comparison rule](SCENARIOS.md) additionally verifies matched conditions and complete evidence.

## API conventions

All state and mutation requests require `X-Ensay: 1`. Mutations with bodies require uncompressed JSON. Use the matching Origin when sending it. EventSource, screenshot and proof downloads are same-site GET exceptions. See [http.ts](../apps/server/http.ts) for exact rules. Error bodies use an `error` field.

| Operation | Route |
| --- | --- |
| Read state or one run | `GET /api/state`, `GET /api/runs/:id` |
| Manage projects | `POST /api/projects`, `PATCH /api/projects/:id`, `DELETE /api/projects/:id` |
| Start, cancel, remove | `POST /api/runs`, `POST /api/cancel` with `{}`, `DELETE /api/runs/:id` |
| Change retention | `PATCH /api/settings` with a retention count |
| Watch or retrieve evidence | `GET /api/events`, `GET /api/shots/:sha256`, `GET /api/runs/:id/proof` |

## Storage and configuration

The database uses a schema version in SQLite's user_version, strict tables, foreign keys, exclusive locking, secure deletion and transactions for pruning and reference collection. Newer unsupported schemas fail closed. A cold start loads retained run metadata into memory. Large histories increase snapshot cost. The alpha does not implement paging.

| Setting | Default | Effect |
| --- | --- | --- |
| `ENSAY_PORT` | 3000 | Numeric dashboard port. The server and clients also recognize PORT as a fallback. |
| `ENSAY_DATA` | .ensay | Private local directory. Do not share across simultaneous servers. |
| `ENSAY_COMMIT` | unset | Optional lowercase 40-digit hex revision for the proof exporter. It is supplied metadata. |
| Project retention | 30 | Runs retained per project, configurable from 5 to 100. |
| Theme, density and motion | Dark, comfortable, full | Browser-local preferences. System reduced motion also applies. |

Keep the default listener. Read the [threat model](THREAT_MODEL.md) before changing any network setting. API routes remain alpha and may change. Only the documented scenario and proof formats are intended as external file contracts.

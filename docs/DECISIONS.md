# Architecture decisions

| Decision | Rationale | Revisit when |
| --- | --- | --- |
| Node 24, npm workspaces, native TypeScript, node:test and node:sqlite | A standard runtime covers the server, CLI, storage and tests. A lockfile and one browser installation simplify onboarding. | Runtime support or database concurrency requirements change. |
| Modular monolith with loopback HTTP and SSE | One owner can coordinate cancellation, persistence and a fresh demo origin. Browsers subscribe without a socket protocol dependency. | Snapshot sizes affect interactive playback or remote collaboration is requested. |
| React and Vite with CSS tokens, SVG and canvas | Charts operate on tens of points. Native controls and a bounded linear editor keep the graph understandable. | Branching, large data or accessibility needs justify a chart or graph library. |
| Registered fixture origins only | A user-supplied URL would expand the trust boundary. The fixture supplies a known counterexample and paired control. | Independent egress enforcement, permissions, privacy controls and worker isolation are proven. |
| JSON proofs | A single bounded document has no extraction step and can be inspected offline. Base64 adds size. | Longer sessions require chunking and incremental verification. |
| Independent checkout verification rule | A passing short path can omit a failing check. Require recorded steps, matching conditions, HTTP status and receipt evidence. | Stable assertion identifiers replace dependence on fixture event wording. |
| Rule-based intelligence first | Structured evidence supports direct answers. Only the optional CLI intent router contacts an installed local model. | A paired benchmark indicates an improvement over rules with acceptable local resource use. |
| Public-only CI | Standard public runners avoid consuming private quotas. CI uses no uploaded evidence or hosted inference. | Review current free terms before any expansion. |

# Threat model · V2 preview

ENSAY is a single-user lab for Orbit Store, authorized disposable local apps and optional read-only public inspection. Run it as an unprivileged user on a trusted workstation. Keep secrets, customer data, private application URLs and production sessions out of the lab. The demo order identifier and shopping cart are synthetic.

## Desktop, archive and model boundaries

- ZIP import reads at most 5 MiB of a single-disk, unencrypted ZIP with at most 128 entries for static builds or 1,024 for a Shopify theme inventory, and 10 MiB declared expansion. Only index.html (1 MiB) and CSS (256 KiB each) are decoded in memory with bounded inflation and CRC checks. Directory traversal, links, overlapping entries and ambiguous names are rejected. Unused assets are never executed or written. The offline reconstruction strips executable elements and active attributes, and uses up to two local stylesheets. Scripts, build steps and Liquid rendering are excluded. Resource bounds do not eliminate browser or parser risk.
- Desktop uses a dedicated profile, a virtual origin, a random OS pipe and a per-launch nonce held outside the renderer. The window blocks other origins, service workers and WebSockets. The host validates request frame and headers. An untrusted process running as the same user or script execution in ENSAY’s own trusted dashboard could still compromise that user. UI storage may remember an opted-in domain root after a successful review. Paths, files and reports remain session data. The developer server still uses loopback. A team on a marker-approved build gets one shared GET and byte budget, up to three owner checks, one 60-second deadline, and up to three independent trace and screenshot allocations. Page teams use only reconstructed markup. Theme ZIPs produce a directory inventory without inflating Liquid content. Treat local users and processes with access to that account as trusted. The API is not an authenticated multi-user service. Keep the host private. Explicit downloads use generated filenames and a narrow type list. Screenshots, exports and pre-update backups can contain private material and survive run deletion.
- The only external model route is the explicitly chosen OpenAI embeddings endpoint. The optional loopback server must be trusted separately. [Consent and input scope](MODEL_ADAPTERS.md) are bound to a provider and evidence digest. Do not expose the listener. The local model is verified and runs in a worker. A worker is not a separate security principal. A model failure cannot alter the observation or decision.
- [Desktop updates](DESKTOP.md) trust a pinned public key following initial owner verification. Fixed GitHub hosts, redirect limits and package caps apply. Stage, confirmation and pre-extraction verification reject tampered or replayed downloads. The signature permits distribution of executable code, so compromise of the update signing key is critical. Never ship private keys. Recovery covers failed startup before readiness. Disk exhaustion, profile corruption, malicious local software, hardware failure, rollback after readiness and a compromised signer require independent backups and manual remediation.

## Connect network and file boundaries

The status endpoint returns the active stage and elapsed time only for the matching inspection ID. No destination, response text or provider credentials are exposed through progress. Access and empty-page detection is heuristic. Static results can miss hidden or client-rendered behavior. Review reports before sharing. A response labeled successful by the origin is insufficient to claim a successful user journey.

- Only explicit operations from the loopback API can initiate a public read. The [transport](../packages/runner/public-https.ts) accepts a plain HTTPS domain and constrained path, resolves A records for every request, rejects mixed or reserved answers, and dials a validated numeric address on port 443. The TLS server name and Host remain the approved hostname. No cookies, automatic redirects, proxies, URL credentials, auth headers, client scripts or browser navigation. Two checked document redirects at most between a host and its www counterpart. Same-origin CSS and HEAD do not follow redirects.
- One inspection at a time. Six inspection or verification attempts per minute. Duplicate inspection IDs in this window cannot restart a cancelled job. Nine requests maximum per inspection. HTML 2 MiB, JSON 512 KiB, each stylesheet 256 KiB, headers 16 KiB. Identity transfer only. The browser has an offline context, blocked routes, restricted DNS, strict shell CSP and Chromium sandbox. The runner strips active document content. Raw HTML, CSS and JSON are transient. The JSON download can disclose the host and sampled public paths. Only review safe public content.
- DNS challenges are random, exact-host, short-lived and single-use. DNS is observable and resolver trust matters. A match never changes permissions. Provider reads use only approved HTTPS hosts with separate single-request credentials and allowlisted return fields. [Revocation and device risks](PROVIDERS.md) still apply. A reviewed HTML copy stays local and unexecuted. Its contents remain untrusted.
- DNS resolvers and remote sites can record requests. A public address may still route through a private enterprise network. GET and HEAD rely on the site respecting safe HTTP semantics. Avoid sensitive networks, action URLs and private data. A malicious document can still consume resources or exercise browser parser defects. No OS egress firewall or hard memory partition is installed. User-initiated inspections do not authorize scanning, load, fault injection, state changes, authentication bypass or automatic code modification.

## What needs protection

- The operator's operating system account, browser state, network access and machine resources.
- Local evidence, project names, scenario definitions, settings and exported copies.
- The link from a verdict to a particular run, browser session and recorded observation.

Trust the operator, the checked-out source and build artifacts, Node.js, the browser runtime, installed dependencies and the private data directory. Other web origins, imported files, page text, console output, errors and model responses are untrusted. Local processes with access to the same machine or user account can impersonate the operator. Use a dedicated OS account or isolated VM if other users or processes are untrusted.

## Boundaries and controls

| Boundary | Threat | Controls in this release | Residual risk |
| --- | --- | --- | --- |
| Browser or CLI → local API | Cross-origin writes, DNS rebinding, frame embedding, disclosure | IPv4 loopback by default. Match the exact host, port and supplied Origin. Reject cross-site Fetch Metadata on API requests. No CORS grant. Require `X-Ensay: 1` for state and mutations. Restrict the dashboard via CSP, same-origin resource policy, no-store and nosniff. | The custom header is public. Native clients can set it. Same-origin scripts and local browser extensions may have access. |
| Input → execution | Changing destinations, requesting arbitrary operations, runaway actions | Strict schemas, bounded scenarios and a fixed step vocabulary. Reject additional fields such as a target URL. Resolve replay IDs within the chosen project and reuse the recorded engine, fixture revision and scenario. | A valid scenario can exercise a flow with an invalid order of actions. Review which check actually failed. |
| Runner → demo | Requests to other machines, redirects, contamination across runs | The demo binds an ephemeral loopback socket registered in this process. Browser requests must match the active origin, path, method and query allowlist. Playwright fetches allowed requests with a zero redirect budget and rejects 3xx responses. Stock probes construct a fixed path and reject redirects. Block service workers and routed WebSockets. | Browser request interception cannot isolate all traffic from a compromised process. No OS egress firewall is configured by ENSAY. Keep active checks on the bundled fixture. |
| Demo → browser | Session theft, downloads, persistence, malicious script execution | New sandboxed Chromium process and fresh browser context per journey. No imported session, permissions or accepted downloads. Restrictive fixture CSP and static assets. Close the browser on cancellation and completion. | A runtime vulnerability or compromised dependency could cross this boundary. Update the browser. A sandbox launch failure is inconclusive. Keep sandboxing enabled. |
| Events → storage and export | Leaked cookies, credentials, payloads or form contents | Console messages are selected from a small vocabulary. Network events record status, path and timing. Omit request bodies and raw headers. Mask form controls and editable fields in screenshots. Apply text redaction before storage of event messages and finding narratives and again on export. | Patterns may miss sensitive text. Other visible page content can appear in images. Local project and scenario names are user input. Inspect the whole capsule before sharing it. |
| Local data → dashboard | Path traversal, accidental deletion, stale evidence | Serve only recognized assets in the dashboard build. SQL parameters and generated IDs separate names from storage paths. Use screenshot digests as keys. Require a terminal run for export or deletion. Retain one project and reject project deletion during execution. | Any process with database write access can tamper with results. Export before reducing retention or deleting a project. |
| Imported files → CLI | Hidden instructions, tampering, oversized inputs, archive extraction | Strict JSON and bounded regular file reads. Verify capsule structure, references and digests. No archive extraction or execution of embedded code. `verify` is offline. Explicit reproduction uses local scenario actions. | A checksum detects alterations only relative to the recorded digest. Anyone can recompute it. Review the source of a capsule and the scenario before reproduction. |
| Question → optional model | Prompt injection, cloud leakage, invented conclusions | Rule-based answers by default. The opt-in Ollama adapter checks local status and tags, sends a bounded redacted question and accepts a fixed intent enum. Evidence stays with the deterministic answer code. | Trust the local service to report its configuration honestly. CLI arguments may be recorded by the shell. See [Model adapters](MODEL_ADAPTERS.md). |

## Authorized app boundary

Use a trusted test build and a disposable environment. An operator must choose a local port. ENSAY requests a fixed marker path before connection and again before each run. It verifies a random 256-bit challenge, stores a digest separately and never puts the token into the project, flow or capsule. Pending markers expire after ten minutes or three connection attempts. The digest remains valid until reconnection or marker removal. Control of this resource is a limited signal. The operator is responsible for permission and server-side behavior.

A fresh sandboxed browser uses a synthetic origin, offline mode, restricted DNS and proxy settings, no service workers and no accepted downloads. The Node bridge requests only constrained paths on the chosen numeric loopback port, without browser credentials, automatic redirect following or compression. It rejects unsupported methods and upgrades. The browser receives a restrictive policy in addition to application CSP. Load and fault jobs cannot target a connected project. Browser instrumentation is not a VM or network namespace. Do not evaluate hostile software.

Network budgets allow up to 64 mediated resource calls (32 in low-resource mode), 10 concurrent, 2 MiB per response and 12 MiB aggregate accepted bytes (5 MiB low). Rejected bytes and in-flight reads can increase actual use. A request expires after 3.5 seconds. Storage and worker cancellation remain cooperative. Ownership cannot prevent a port swap after the preflight or an application GET with server-side effects. Imported proofs never authorize requests. The local inspector accepts bounded uncompressed data and presents a structural summary. Treat any screenshot and user-supplied scenario text as sensitive. Only share reviewed data. See [scope](LOCAL_APPS.md).

## Operating limits

- One active job per database, a 60-second cooperative deadline and an explicit cancel action. A second writer is refused. Engine shutdown may take longer than the deadline.
- Up to 16 steps per scenario. At most 16 PNG captures of 1 MiB each per run. At most 512 events including reserved system messages, 256 findings and 2,048 timing samples.
- The journey uses one stock probe worker. Load mode uses at most four workers and 24 requests per worker against the built-in stock endpoint. The probe scheduler checks an eight-second budget and an error threshold before starting further requests. In-flight requests may finish later.
- Uncompressed JSON API input up to 64 KiB. At most 64 simultaneous dashboard connections and 16 event streams. The server coalesces changes into update notifications. Individual images are fetched separately.
- Up to 16 projects and 32 custom scenarios per project. Retention defaults to the newest 30 runs **per project** and is configurable from 5 to 100. Lowering the count immediately prunes older runs. On insertion the active run counts toward this limit. The scheduler deduplicates PNGs by SHA-256 and removes them when their last referencing run is deleted.

These limits constrain routine work. There is no hard CPU, memory or filesystem quota. Large histories increase state response size and local disk use. Deleting records makes SQLite pages reusable and may leave the file size unchanged.

## Operator guidance

Use a private local directory for `.ensay/ensay.sqlite`. Set `ENSAY_DATA` to change the directory. New directories request owner-only access on POSIX. Review permissions yourself for existing directories and other platforms. SQLite data and downloaded proofs are unencrypted. Keep copies out of sync folders and source control. Database secure deletion cannot guarantee erasure from SSDs, snapshots, backups or downloads.

Shared preview mode is disabled. Do not expose the server through a proxy, tunnel or port forward.

On a suspicious run, cancel it, close the server and inspect the selected scenario and local source. Restarting marks interrupted jobs inconclusive from their last checkpoint. A crash can lose recent events. Preserve a restricted copy of evidence if investigating an incident. Review [security reporting](../SECURITY.md) before disclosing details.

## Review before expanding scope

Expanding beyond the local GET subset or adding arbitrary plugins, remote inference or shared hosting changes the trust model. First define permission grants, isolated browser and worker identities, network-level destination enforcement, model data consent, per-user authentication, resource quotas and revocation. Include regression tests for every new boundary. Run `node --test tests/server.test.ts` for API and storage checks and `npm test` for the integrated suite.

## 0.3 privilege separation

| Mode | Authority | Data lifetime |
| --- | --- | --- |
| Static inspection | Same-origin GET bridge, application JS disabled. No form actions, response assertions or JS-based axe | New context per run |
| Browser interaction | Approved application with scripting, GET bridge and structured actions | New context, cookies and storage discarded |
| Disposable simulation | Browser interaction plus the exact in-memory /__ensay/ session and notes APIs | Maximum 24 synthetic operations. No upstream writes |
| Resilience lab | Server-owned stock mock only. No host, file or port input | One bounded task. Cancellation scoped by job ID, disconnect or shutdown |
| Defensive review | Existing Orbit checks and a paired passive header check on the recovery fixture | Local results. No active third-party assessment |

Old local connections retain GET interaction behavior. Imported flows cannot upgrade target permissions. An explicit expected target is mandatory for disposable runs. The session fixture accepts a fixed synthetic alias and prescribed values. It demonstrates state transitions, without credential validation. Regular GET endpoints must have no state-changing side effects. Resource limits are cooperative. The localhost API assumes a trusted account and processes. Neither the ownership marker nor the experiment ID establishes OS identity.

The expanded model challenge included unsafe choices. Models are excluded from the execution and policy paths. Rendering a model answer, web page, or imported capsule cannot authorize IO. Error messages with application content remain withheld. Review any exported scenario or screenshot before handing it to an external tool.

## Security lab boundary

Security runs share the single-job scheduler. The selected project must have no connected target. Only a fixed scenario and three enum revisions are accepted. The service opens a fresh SQLite memory database, uses synthetic inputs and closes it on return or cancellation. No command, script, credential, URL, real repository or model is accepted. The Git case uses synthetic snapshots. The payment case uses a set of known objects to model attestation. A proof can describe the fixture without granting any execution permission. See [scope and limitations](SECURITY_LAB.md).

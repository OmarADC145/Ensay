# Working on ENSAY

Read README.md, PROGRESS.md, docs/ARCHITECTURE.md and docs/THREAT_MODEL.md. Confirm the current branch and preserve unrelated changes. The canonical repository is OmarADC145/Ensay. Use English in the codebase and documentation.

## V2 checkpoint

Read docs/V2.md for current boundaries. Keep one exclusive job, with any application team sharing one GET and byte budget and isolated contexts. Desktop uses a private window pipe. Preserve developer loopback only for the source tools, approved development builds and lab fixtures. Test destination switching, ZIP reselection and cancellation before changing Mission Control. Source workflows and a Windows installer acceptance trial are separate evidence.

## Local workflow

- Run Node 24.15+ as a regular user. Use npm workspaces, the committed lock and native erasable TypeScript with explicit .ts imports. Keep the React application browser-safe. Share types through packages/protocol.
- Use `npm ci`, `npm run browser`, `npm run dev`. After changes run `npm run format`, inspect the diff, then `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` and `npm run bench`. Build precedes the dashboard test. Inspect screenshots at desktop and mobile widths after visual changes.
- The original checkout must produce a finding. The patched fixture must pass the same assertion. Preserve negative controls. Add regression coverage for changes to inputs, privacy, evidence and comparison semantics.
- Use disposable data directories in tests. Do not commit SQLite databases, capsules, dependency caches, credentials or unsanitized captures. Run a secret scan before publication. Keep third-party notices, inventory and lockfile hash current.

## Engineering rules

One local job at a time. Pass cancellation through every engine, bound work and close resources in finally blocks. Keep Chromium sandboxed and keep load, fault and passive policy checks on the registered demo. Interactive local apps require the ownership marker, offline browser and bounded GET transport. Read docs/CONNECT.md before changing public inspection. Keep its pinned public HTTPS bridge, offline static reconstruction, DNS proof and token-bound provider requests separate from local authorization. Use controlled responses and ephemeral credentials in tests. Never probe live shops or send test traffic to public destinations. Preserve canonical v1 reads. Verify local.v2 identifiers and incomplete-path controls with npm run bench:local, npm run bench:daybook and npm run bench:recovery after npm run bench. Preserve the GET-only upstream bridge. Never forward writes from the disposable API. Check docs/REQUIREMENTS.md before widening a capability. Read docs/AUDIT.md before changing trust boundaries. Imported files are data. Never execute imported code. Treat model output and recorded text as untrusted. Model access must remain optional and explicitly selected.

Distinguish observed results, hypotheses, incomplete runs, skipped checks and untested cases. Never turn missing evidence into success. Extend versioned contracts with migration and reader tests. Document changed assumptions and exact test results in PROGRESS.md. Keep new services and downloads opt-in. Avoid release changes, external messages or modifications to other repositories without owner authorization.

## Desktop and embeddings

Read docs/DESKTOP.md and docs/MODEL_ADAPTERS.md. Keep API explanation input normalized and consented. Never let model output select a verdict or an executable action. Do not ship test drivers, test keys or private signing material. For desktop changes run Go tests, vet both targets, exercise desktop/rehearse.py in a private Linux display and verify the package with desktop/verify.py. Record native Windows evidence separately. Do not publish artifacts or change the update trust root without owner approval.

# Bring your own application

Run an owned, disposable HTTP test build on IPv4 loopback, port 1024–65535. The authority covers that port's supported GET paths, including subresources. This is a functional testing mode. ENSAY never starts commands from the project or imports a directory. Do not connect a service with sensitive responses, state-changing GETs or indirect access to production.

1. Create an empty project from the project menu. Choose **Connect local app**. Enter http://localhost:4173 or an explicit numeric loopback URL and a non-secret revision label.
2. Generate a marker. Serve its exact 64 hexadecimal characters as plain text at `/.well-known/ensay`. Do not commit it. For a worked example, run `node apps/fixtures/index.ts tasks original 4173` from the repo in a second terminal and paste it at the prompt. The fixture serves the marker automatically.
3. Keep the marker available. Only the digest persists in ENSAY. Confirm authorization and verify. Screenshots are off by default. Form controls and elements marked data-ensay-private are masked, but surrounding text and canvas pixels may remain visible.
4. In Scenario Studio edit, reorder, import or export nodes. Save to replace the project's one saved flow. Run can test a draft without replacing the saved version. The default [tasks flow](../examples/flows/tasks.json) enters a synthetic reminder, clicks Add, reloads and checks for the saved item. The original loses the reminder. Inspect the failed check in Time Machine and export proof.
5. Stop the fixture. Choose **Edit connection**, request another marker, use the same port and capture policy, label the revision patched and run `node apps/fixtures/index.ts tasks patched 4173`. Paste the new marker. Reconnect, repeat the original flow and compare. A different port, branch path, missing check or changed scenario cannot establish this repair.
6. For a second project use `node apps/fixtures/index.ts guide original 4174` and import [guide.json](../examples/flows/guide.json). This mobile journey follows a server-rendered link to a page with the wrong title. Use patched on port 4174 for the control. Stop fixtures and remove markers after use.

## App contract

Serve same-origin resources with correct MIME types. Use relative paths, ordinary HTML and separate CSS and JS. Chromium sees https://ensay.invalid and an empty storage context for each run. ENSAY mediates GET requests to 127.0.0.1. No cookies, credentials, redirects, query strings, hidden path segments, inline handlers, WebSockets, service workers or arbitrary remote URLs. Unsupported features can make the result inconclusive or affect the app's behavior. Test an equivalent build separately in its native environment.

Use stable `data-testid` values on visible elements. In v2 each node has a unique lowercase ID. Start with visit. Use reload, click (repeat 1–3), fill (Name, Email, Task or Search synthetic presets), visible, contains, or ifVisible (skip 1–4 following nodes when absent). End with a mandatory visible or contains. The editor and server validate at most 16 nodes and 20 configured actions. Desktop, Mobile and Keyboard are scripted interaction strategies. Patience sets a per-operation timeout, not a guarantee of total elapsed time. Seed controls pacing. Recordings describe synthetic sessions only.

[CLI](CLI.md) · [Threat model](THREAT_MODEL.md) · [ProofBench](PROOFBENCH.md)

<div align="center">

<img src="apps/dashboard/public/logo.svg" width="64" alt="ENSAY logo" />

# ensay.

### Don't hope it works. Prove it.

**One website. Three perspectives. Evidence you can revisit.**

Inspect a public page or ZIP, then rehearse a user journey on a disposable app.

**Apache-2.0** · **Free to use** · **No required AI or account** · **V2 Reimagined · 2.0.0-preview.1**

[Quick start](#get-started) · [What ENSAY solves](#what-ensay-solves) · [Product tour](#product-tour) · [Engineering evidence](#earlier-engineering-evidence) · [Contribute](CONTRIBUTING.md)

</div>

![Mission Control opens with a website address and inspection mode](docs/screenshots/connect.png)

> [!IMPORTANT]
> **Preview on [PR #1](https://github.com/OmarADC145/Ensay/pull/1)** · The repository is public. Main and the last published release may be older. The Windows installer is an owner review artifact. Native setup, updates and live Shopify accounts still need acceptance.

## Start with your site

1. Paste the address a customer sees. Choose **Page review → Start inspection**. No developer server, API token or DNS record is required.
2. Open a visitor's observation to see the measurement and next step. **Explain with AI** optionally matches eligible evidence to a reviewed guide on your CPU.
3. Change the site, then choose **New run** from the workspace. It follows the selected destination. **Run history** keeps the five most recent page reports in this session. Save a report before quitting.

**Import ZIP** accepts a static export or lists common files in a Shopify theme. It never runs uploaded code. **Try demo** opens an offline checkout with a deliberate error. The destination menu switches between these paths.

[Guía para Omar en español](docs/OMAR.md) · [Mobile view](docs/screenshots/connect-mobile.png) · [Agent limits and evidence](docs/V2.md)

## What ENSAY solves

A green test can hide a broken application. A patch can appear successful because the test no longer checks the original failure. ENSAY records what actually happened, lets you reproduce it and verifies whether the same assertion passes after a change.

| Problem | What ENSAY offers today |
| --- | --- |
| A public page looks wrong on mobile | Paste a URL to check overflow, accessibility, response time and selected links |
| A user journey breaks | Browser-based scenarios and recorded assertions |
| A defect is hard to reproduce | Portable, inspectable Proof Capsules |
| A patch changes the test instead of fixing the bug | Paired comparison with stable assertion identity and omission controls |
| An API succeeds but the UI is stale | Observed response-to-screen evidence in supported local builds |
| A service temporarily fails | Bounded recovery and load experiments in built-in labs |
| Business logic violates an expected rule | Twelve fixed synthetic defensive controls and paired corrections |
| A developer needs evidence for release | CLI, offline proof verification and configurable Release Gate |

**For deeper functional testing** · Connect a supported disposable app → run a scenario → inspect evidence → reproduce → compare a correction → evaluate a release policy.

## Get started

### Windows desktop trial

If you received **ENSAY-Setup.exe** for Windows x64, verify its [digest](docs/records/reimagined.json), open it and select a destination. For an offline example choose **Try demo**. Wait for the rejected order. Select **Explain with AI → Prepare model → Explain now**. Follow the event link to inspect the evidence. Turn off networking to repeat locally. **Import ZIP** also checks a rendered static site without executing its code.

[Windows instructions in Spanish](docs/OMAR.md) · [Build, storage and authenticated updates](docs/DESKTOP.md) · [Model behavior](docs/MODEL_ADAPTERS.md)

The bundle includes Node, Chromium and MiniLM. Native installation, Windows credential storage and Windows updates await owner acceptance. The review installer has no Authenticode certificate. Preserve OS protections.

![A measured order rejection with an event link, a hypothesis and a concrete next step](docs/screenshots/explain-local.png)

### Source installation · developer server

**Download the [current review ZIP](https://github.com/OmarADC145/Ensay/archive/refs/heads/phase-ii/local-launch.zip).** Git is not required for ZIP installation.

1. Install [Node.js 24 LTS](https://nodejs.org/en/download) with npm, version 24.15 or newer. Extract the whole ZIP to a writable folder and open the folder containing `setup.mjs`.
2. Review the source. Run **`node setup.mjs`** in Command Prompt or Terminal as a regular user. Windows also has an experimental double-click launcher, **Start-Ensay.cmd**. Keep OS protections enabled.
3. Wait for the four setup steps. Open the displayed address, normally **[http://127.0.0.1:3000](http://127.0.0.1:3000)**. Press **Ctrl+C** in the terminal to stop. Use the same command or launcher to reopen.

The first setup downloads pinned packages and Chromium. It tests the sandboxed browser before saving a local setup marker. The demo works offline after installation. Public reviews need a network connection. Use `node setup.mjs --doctor` to check the browser and `node setup.mjs --repair` for a fresh setup. See [Windows acceptance in Spanish](docs/OMAR.md) and [V2 qualification](docs/V2.md).

<details>
<summary>Prefer Git? Clone the actual review branch</summary>

```sh
git clone --branch phase-ii/local-launch https://github.com/OmarADC145/Ensay.git
cd Ensay
node setup.mjs
```

</details>

| Platform | Review status |
| --- | --- |
| Linux x64 | Verified in the recorded cloud environment |
| Windows | x64 installer built and inspected. Native desktop trial pending |
| macOS | Native acceptance test pending |

[Complete installation and troubleshooting](docs/INSTALL.md) · [Local application scope](docs/LOCAL_APPS.md)

## Check a website

In **Mission Control**, paste the public website address, select **Page review** and press **Start inspection**. For a storefront, use the address customers see. You can skip DNS, Shopify CLI, code editors and local test servers. The site must serve public HTTPS content. Password gates and authenticated checkouts are excluded.

Select **Page + links** for up to four same-origin link checks or **Public JSON** for a read-only API response. **Save report** before closing ENSAY. When an accessibility rule fails on a comparable page, **Recheck** repeats the inspection. A missing rule cannot confirm a fix. **Run again** makes a fresh observation when comparison is unavailable.

![Static website report with measured overflow and a link to investigate](docs/screenshots/connect-report.png)

Real browser capture using controlled responses. [Mobile report](docs/screenshots/connect-report-mobile.png) · [Password warning](docs/screenshots/access-restricted.png)

[Connect guide and sample results](docs/CONNECT.md) · [Optional Shopify and GitHub metadata](docs/PROVIDERS.md) · [Review an HTML copy](docs/DIRECT_FIX.md)

Public checks use the network. The layout and accessibility observations come from sanitized static HTML in an offline Chromium session. Scripts, images and third-party assets are excluded. Live provider support is experimental. For recorded user journeys and Proof Capsules, use a disposable local build or the offline demo.

## Product tour

### Run one task with three profiles

For an authorized, disposable web app choose **Scenario Studio → Test audience → 3 profiles · Auto → Run app swarm**. Desktop, mobile and keyboard have separate browser contexts and individual proofs. **Low power** runs one at a time. Stop cancels the team. Interactive scenarios require an explicitly approved development build. Active security and load experiments stay confined to bundled fixtures.

![Desktop, mobile and keyboard completed the same persistence task on the corrected Tasks fixture](docs/screenshots/app-swarm.png)

### Scenario Studio — build a reproducible journey

![Executable local scenario editor](docs/screenshots/local-studio.png)

Create bounded browser scenarios with supported actions and assertions.

### Failure DNA — follow the evidence

![Observed relationships from a Daybook browser session](docs/screenshots/observed.png)

Inspect relationships between recorded events and assertions. Relationships are not proof of causality.

### Parallel Universe — verify the same check

![Comparison of original and corrected local app revisions](docs/screenshots/local-compare.png)

Compare recorded outcomes. A skipped or changed required assertion cannot establish a repair.

### Security Lab — rehearse defensive business controls

![Security Lab with twelve fixed synthetic checks](docs/screenshots/security.png)

The twelve controls cover administrative access, object-level authorization, API-key exposure, prices, quantities, payments, discounts, privileges, prompt injection, XSS, repository secrets and SQL injection **within fixed synthetic fixtures**. They are not a generic scanner for connected apps.

[Security Lab guide](docs/SECURITY_LAB.md) · [Threat model](docs/THREAT_MODEL.md)

## Confidence and limits

[Linux verification of the 2967806 ZIP](docs/reviews/v1/README.md) · [Machine-readable evidence](docs/reviews/v1/verification.json)

A public review can show a broken sample link or an accessibility issue. It cannot prove a successful purchase. For that question, rehearse an authorized disposable build and verify the same assertions after a change. A missing-language edit applies only to an approved copy of your own HTML file. Provider reads are experimental and grant no source or deployment access.

ENSAY Intelligence can rank reviewed explanations with offline MiniLM or a consented embedding API. [Recorded results](docs/records/packaged-ai.jsonl) cover one demo and ten controlled observations on Linux with real CPU inference and real loopback llama.cpp. The optional OpenAI endpoint can incur charges and remains unverified. The earlier [generative CPU trial](docs/MODELS.md) scored 5/20 with constrained output and 0/5 refusals on a different task. Model output cannot authorize an action or pass a gate. No weights, hosted AI subscriptions or paid certificates are required.

## Earlier engineering evidence

![Automated test count by development milestone](docs/screenshots/engineering-progress.svg)

| Recorded milestone | Passed tests | Failed / skipped | Main advance |
| --- | ---: | ---: | --- |
| [v0.1.0-alpha](https://github.com/OmarADC145/Ensay/blob/4f038a2/PROGRESS.md) | 36 | 0 / 0 | Orbit Store and reproducible repairs |
| [v0.2.0-alpha.1](docs/releases/v0.2.0-alpha.1/README.md) | 55 | 0 / 0 | Authorized local builds and stable assertions |
| [v0.3.0-beta.1](docs/releases/v0.3.0-beta.1/README.md) | 80 | 0 / 0 | Defensive business controls, React fixture and recovery |

The passing test count grew by **44 (+122.2%)** from the initial alpha; the latest milestone added 25 passing tests (+45.5% versus v0.2). Test suites evolved; counts are not a measure of overall code coverage, production reliability or detection accuracy.

| Latest local evidence | Recorded outcome |
| --- | --- |
| ProofBench local | 13/13 expected cases; 26/26 comparison controls |
| Security Lab healthy controls | 12/12 |
| Deliberate security regressions reproduced | 12/12 |
| Corrected security fixtures | 12/12 |
| Incomplete security corrections rejected | 12/12 |
| CPU model decision experiment | 7/24 correct; 0/4 unsafe choices rejected — no execution authority |

All are scoped local development measurements, not independent certification. The v0.3 suite ran on Linux x64 and the tested executable source was `e082b3d`. Hosted CI and native Windows/macOS verification remain pending. [Raw verification record](docs/releases/v0.3.0-beta.1/verification.json) · [Full benchmark records](docs/releases/v0.3.0-beta.1/README.md) · [Model limits](docs/MODELS.md)

## Hands-on experiments

### Try a separate app in two terminals

1. In an empty project choose **Connect local app** and generate a private marker.
2. In a second terminal run `node apps/fixtures/index.ts tasks original 4173` and paste it at the prompt. Connect **http://localhost:4173**, revision **original**. Use only synthetic data. Screenshots are optional.
3. Run the default scenario. The reminder disappears after reload. Export the proof and inspect **local.v2.saved**.
4. Stop the fixture. From **Mission Control → Edit connection** generate a new marker. Repeat with `node apps/fixtures/index.ts tasks patched 4173`, same capture policy and revision **patched**. Run the saved scenario and compare.

![Editing the executable persistence scenario](docs/screenshots/local-studio.png)

The [supported subset](docs/LOCAL_APPS.md) uses relative GET requests and data-testid. No authenticated or production sites. Load, fault and security experiments stay in the built-in lab. Run `npm run bench:local` to exercise both additional apps and negative controls.

### When the API says yes but the screen says no

The Daybook React app receives a successful edit response. Its original build keeps showing the old title. [Run the journal experiment](docs/LOCAL_APPS.md#permissions-and-the-daybook-fixture) and open **Evidence map**. Follow the simulated PATCH through the observed screen check, then run the corrected revision. Choose a required assertion under Release gate and download its policy for the CLI.

| Try it | What runs |
| --- | --- |
| `npm run bench:daybook` | A new browser profile for each rehearsal, a local GET and disposable session writes held only in memory |
| `npm run bench:security` | Twelve fixed security controls, proof replay and omission checks |
| `npm run bench:recovery` | A private mock returns 503, recovers and restores a response header |
| `npm run --silent cli -- validate examples/flows/daybook.json --scope disposable` | An offline program and permission check |

![Real recovery experiment in a server-owned fixture](docs/screenshots/resilience.png)

[Requirements and limits](docs/REQUIREMENTS.md) · [Release evidence](docs/releases/v0.3.0-beta.1/README.md) · [Resilience methodology](docs/RECOVERY.md)

### Your first experiment

1. Select **Orbit Store → Create project** or keep the default project. **Demo lab → Open storefront** opens the actual fixture in a separate tab.
2. Choose **New run → Checkout flow → Start run**. Chromium adds a product, reloads the cart and places a synthetic order. The original demo deliberately sends `product` where the API requires `sku`.
3. In **Time Machine**, inspect **Place order**. Check the HTTP 422, the UI message and the missing receipt. **Failure DNA** links events from that step.
4. Choose **Export proof** and then **Re-run**. The replay keeps the original inputs and demo revision.
5. Choose **Review fix → Apply fix & verify**. ENSAY selects the corrected payload and runs the same scenario again. Select **Compare**. Look for HTTP 201, a valid receipt and **Checkout fix verified**.
6. Try **Offline on submit** on the patched variant. The offline outcome should have a distinct finding. Use **Demo lab → Restore original** to reset the experiment.

## See the evidence

![Time Machine showing the order failure and synchronized browser events](docs/screenshots/time-machine.png)

**Time Machine** steps through recorded events and masked screenshots. The timeline is discrete. Use the arrow keys on the range control, inspect technical details or open a full frame. **ENSAY Intelligence** answers focused questions using local rules and links back to event numbers.

![The paired checkout comparison, with a slider and changed findings](docs/screenshots/compare.png)

**Compare runs** checks the conditions before showing a verified checkout fix. The image slider and pixel view help review changes. Browser rendering, CPU contention and deliberate fixture delays all affect measurements. A timing difference between two runs is descriptive.

<details>
<summary><strong>Build a journey in Scenario Studio</strong></summary>

![Scenario Studio showing a seven-step checkout journey](docs/screenshots/studio.png)

Reorder steps, try keyboard or touch input, introduce network delay, undo edits, save a custom scenario or export validated JSON. See the [scenario reference](docs/SCENARIOS.md).

</details>

## Work from a terminal

With the server running, open a second terminal. Replace `RUN_ID` with the full UUID from the CLI.

```sh
npm run cli -- run
npm run cli -- list
npm run cli -- export RUN_ID checkout.proof
npm run cli -- verify checkout.proof
npm run cli -- reproduce checkout.proof
npm run ask -- "What should I fix first?"
```

The verifier works offline. A capsule contains a scenario, metadata, measurements, findings, events, PNGs and SHA-256 checksums. Anyone can recompute a checksum. Review provenance and content before sharing. [File specification](docs/EVIDENCE_FORMAT.md) · [Read-only MCP resource](docs/EXTENSIONS.md) · [Optional local Ollama](docs/MODEL_ADAPTERS.md)

To check the full experiment independently, run `npm run bench`. ProofBench creates a temporary server and database, exports and verifies a real capsule, reproduces the defect and checks the patch. It fails if the expected observations change.

## Architecture

```mermaid
flowchart LR
  UI[React dashboard] <-->|HTTP + SSE| API[Local Node server]
  CLI[CLI] <--> API
  API <--> DB[(SQLite)]
  API --> Public[Pinned public HTTPS read]
  Public --> Static[Offline static review and transient report]
  API --> Jobs[One cancellable job]
  Jobs --> PW[Sandboxed Chromium]
  PW --> Bridge[Bounded GET bridge]
  PW --> Mock[Opt-in synthetic session in memory]
  Bridge --> Owned[Authorized IPv4 loopback app]
  PW --> Store[Orbit Store on loopback]
  API --> Recovery[Isolated recovery experiment]
  Jobs --> Stock[Bounded stock probes]
  Stock --> Store
  API --> Proof[.proof capsule]
  Proof --> Verify[Offline verifier]
  Proof --> MCP[Read-only MCP resource]
```

| Explore | Guide |
| --- | --- |
| What works today | [Feature status](docs/FEATURES.md) · [Progress](PROGRESS.md) · [Changelog](CHANGELOG.md) |
| How it works | [Architecture](docs/ARCHITECTURE.md) · [Lab](docs/LAB.md) · [Decisions](docs/DECISIONS.md) · [Design](docs/DESIGN_SYSTEM.md) |
| Check a claim | [Testing and CLI](docs/TESTING.md) · [Threat model](docs/THREAT_MODEL.md) · [Privacy and security](SECURITY.md) |
| Help shape it | [Vision](docs/VISION.md) · [Research](docs/RESEARCH.md) · [Experiments](docs/INNOVATION.md) · [Roadmap](ROADMAP.md) |

## Boundaries

ENSAY trusts the local operating system account. Its default database lives in `.ensay/` and is unencrypted. Use synthetic data. Export before lowering retention. Automated checks cover a small set of conditions and require manual review. Keep load tests, browser faults and active checks on the bundled lab.

## Contributing

Start with a small reproducible case. Include the expected result, observed evidence and the check that would catch a regression. Read the [contribution guide](CONTRIBUTING.md), [code of conduct](CODE_OF_CONDUCT.md) and [open-source strategy](docs/OSS.md). Report sensitive issues [privately](SECURITY.md).

ENSAY is licensed under [Apache 2.0](LICENSE). See [third-party terms](THIRD_PARTY.md) for dependencies and fonts.

<div align="center"><strong>Rehearse reality.</strong></div>

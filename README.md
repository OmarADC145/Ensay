<div align="center">

<img src="apps/dashboard/public/logo.svg" width="52" alt="" />

# ensay.

**Don’t hope it works. Prove it.**

The open-source pre-production intelligence platform

[Get started](#get-started) · [See the evidence](#see-the-evidence) · [Architecture](docs/ARCHITECTURE.md) · [Contribute](CONTRIBUTING.md)

</div>

![Evidence map linking a Daybook browser session to requests and assertions](docs/screenshots/observed.png)

A checkout request returns **422**. Your patch turns the test green. Did the new test still place an order?

ENSAY pairs the failed and repaired journeys. It checks whether the same browser, steps, inputs and assertions reached the order endpoint. Then it checks the response, receipt and cart state. You can inspect the exact step where the outcome changed and give another developer the evidence to repeat it.

**v0.3.0-beta.1** · Bring a local app. Give ENSAY a small, disposable build and a sequence of checks. A failed run keeps its evidence. After a change, ENSAY checks that the same assertion was reached and passed. No account, API key, telemetry or model required.

![A local task that disappears after reload is preserved in the second revision](docs/screenshots/local-compare.png)

[Connect an app](docs/LOCAL_APPS.md) · [Install from ZIP](docs/INSTALL.md) · [CLI and gates](docs/CLI.md) · [Audit](docs/AUDIT.md) · [Launch checklist](docs/LAUNCH.md)

## Can a fix drop the check that failed?

In [Security lab](docs/SECURITY_LAB.md), run the healthy, defective and corrected fixtures. Follow a simulated settlement from the recorded claim to its verdict. Try the same policy with an omitted assertion. ENSAY refuses to verify the incomplete repair. All twelve cases run locally on synthetic data, without a model, payment service or external target.

![Twelve defensive checks and the recorded settlement decision](docs/screenshots/security.png)

## Get started

Use Node.js **24.15 or newer** with npm and a regular user account. While [PR 1](https://github.com/OmarADC145/Ensay/pull/1) is unmerged, use its [review ZIP](https://github.com/OmarADC145/Ensay/archive/refs/heads/phase-ii/local-launch.zip). After merge, use the [main ZIP](https://github.com/OmarADC145/Ensay/archive/refs/heads/main.zip) or the clone option below. Extract the ZIP and run `node setup.mjs` inside the extracted folder. The clone option below requires Git. The initial install needs an internet connection for packages and the Playwright browser. Linux requires the [Chromium system libraries](https://playwright.dev/docs/browsers#install-system-dependencies) and an operational browser sandbox.

```sh
git clone https://github.com/OmarADC145/Ensay.git
cd Ensay
node setup.mjs
```

Open **[127.0.0.1:3000](http://127.0.0.1:3000)**. The command builds the dashboard and starts the API and the demo together. Use `npm start` to reuse the build. Press Ctrl+C to stop. The core loop works offline after installation.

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

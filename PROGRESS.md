# Progress · 2026-12-14

## Current state

v0.1.0-alpha source candidate. The complete Orbit Store counterexample and supervised fix loop run locally. See [feature status](docs/FEATURES.md) and [decisions](docs/DECISIONS.md). No user-supplied application is supported. The interface and runner do not require a model.

## Verification record

Linux x64, Node 24.22.3, npm 11.19.1 and Chromium 160.0.8195.19. The following results were observed locally against the code at `9569a7f`.

| Check | Result |
| --- | --- |
| Clean npm install and browser setup | `npm ci` and `npm run browser` succeeded using the lock and Playwright Headless Shell |
| Static checks | ESLint, strict TypeScript and Vite production build passed. Vite reported Lucide client-directive warnings in the browser bundle. |
| Automated tests | 36 passed, 0 failed, 0 skipped. Includes project creation, cancel, three exported proofs, reproduction, fix, pixel comparison, history, retention, negative cases, local model fixture and MCP transport. |
| ProofBench | Seed 42. Baseline HTTP 422 in 5,143 ms, verified capsule reproduction HTTP 422 in 4,725 ms and patched HTTP 201 with receipt in 4,765 ms. Each run measured 48 stock requests. Five distinct frames in the baseline capsule. Total benchmark time 16,830 ms. |
| UI inspection | Eight populated views checked in Chromium with axe-core. No reported violations for those states. No document overflow at 320, 390, 850 and 1024 CSS pixels. Desktop captures at 1440×1024. No WCAG certification. |
| Dependencies | npm audit reported zero known vulnerabilities. Reviewed 150 locked third-party distributions including optional platforms. [Inventory](THIRD_PARTY.md) |
| Secrets | Gitleaks 8.30.1 reviewed tracked history and staged content. The local database, temporary runs and browser binaries are excluded. |

The three ProofBench outcomes are one synthetic fault and its paired control. They do not estimate accuracy beyond this case. No real model, external agent, Windows or physical mobile device was tested.

## Problems and corrections

- Timeline controls were displaced by long event lists. Constrained the log and anchored selection within it.
- A hidden table header widened narrow pages. Fixed its position and added mobile width coverage.
- An obsolete numeric-spinner locator failed when Studio switched to strict text input. Updated the accessible locator and added an invalid seed case.
- Adjusted accessible names, status contrast and heading levels after the dashboard audit. Added an automated check to the browser flow.

## Delivery

The repository is [OmarADC145/Ensay](https://github.com/OmarADC145/Ensay). Development preserves the original main commit. The Verify workflow only schedules a standard hosted job on a public repository. Consult the [workflow history](https://github.com/OmarADC145/Ensay/actions/workflows/verify.yml) for remote results.

## Next session

1. Start with `npm ci && npm run browser && npm run build && npm test && npm run bench`. Check current release and hosted CI status before tagging.
2. Introduce versioned assertion IDs alongside v1 labels. Extend the negative comparison cases and retain v1 proof verification.
3. Add original and patched offline-submit controls to ProofBench. Separate injected network failures from order contract failures.
4. Measure snapshot size at maximum retention before increasing run limits. Review the [threat model](docs/THREAT_MODEL.md) before supporting additional targets.

### GitHub handoff at packaging time

The personal repository accepted the main branch and the workflow. Visibility remained private. GitHub returned HTTP 403, “Resource not accessible by integration”, for the repository administration operation. The [Verify job on 9c5c50c](https://github.com/OmarADC145/Ensay/actions/runs/49265131784) was skipped by its public repository guard. No hosted pass is claimed. No pull request was required for main.

The owner can open **Settings → General → Danger Zone → Change repository visibility → Change to public** in the dedicated repository and complete GitHub's confirmation. Then use **Actions → Verify → Run workflow → main** and inspect the lab job. Recheck the [prerelease](https://github.com/OmarADC145/Ensay/releases/tag/v0.1.0-alpha) and clone access while signed out. Keep the public-only guard and standard runner. Do not add a payment method.

### Tagged delivery

The [v0.1.0-alpha prerelease](https://github.com/OmarADC145/Ensay/releases/tag/v0.1.0-alpha) was published inside the private repository at `5975a4d`. A fresh GitHub clone passed clean installation, browser setup, build, lint, strict TypeScript and all 36 tests. An additional pair of exported proof files from this clone passed offline validation and matched the checkout verification rule. Only documentation changed after the tested application revision.

The integration could create a release but GitHub's separate upload service rejected asset authentication. The prerelease uses GitHub's generated source archives and [versioned release records](docs/releases/v0.1.0-alpha) on main. The [workflow for the tagged commit](https://github.com/OmarADC145/Ensay/actions/runs/49265358650) was skipped as designed while private. Verify public access and run hosted CI after the owner changes visibility.

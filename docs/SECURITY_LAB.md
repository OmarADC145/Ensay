# Business logic checks in Security lab

Use this lab to practice reviewing a change. The lab runs only built-in examples in an unconnected demo project. It accepts no application target, file, repository, custom code, account credentials or payment destination. It does not assess the security of a connected application. Avoid using customer data.

![Payment check across healthy, defective and corrected revisions](screenshots/security.png)

## Review a change

1. Start ENSAY and choose a demo project. Open **Security lab**. Run **healthy**, **defective**, then **corrected**. All three runs use the same twelve checks. The defective revision deliberately changes all twelve decisions. The healthy reference and corrected revision use the same protective implementation. The correction is a controlled fixture switch. No project files change.
2. Select **Payment verification**. The healthy fixture accepts one attested settlement and rejects six invalid claims. The defective implementation accepts all six, including a repeat. Each observation opens its source event in Time Machine. Playback is a series of recorded events, without browser frames.
3. Choose **Failure DNA** to inspect the condition preceding a failed check, its risk and a defensive change. An action link establishes order in this experiment. It cannot establish a production cause.
4. Choose **Compare runs** or **Release gate**. Require a repair to evaluate a later corrected revision against a failed defective baseline. A healthy reference alone, omitted check or unmatched host configuration cannot establish that result. The latest export is the most recent run. Use Run history to open an older one and export it from Time Machine.

## CLI

With the server running, use a demo project ID in place of PROJECT. Substitute full IDs from the results for FAILED and CORRECTED.

```sh
npm run --silent cli -- projects
npm run --silent cli -- security healthy --project PROJECT
npm run --silent cli -- security defective --project PROJECT
npm run --silent cli -- export FAILED regression.proof
npm run --silent cli -- verify regression.proof
npm run --silent cli -- reproduce regression.proof --project PROJECT
npm run --silent cli -- security corrected --project PROJECT
npm run --silent cli -- compare FAILED CORRECTED --gate
npm run --silent cli -- gate CORRECTED --policy examples/policies/security.json --baseline FAILED
```

For an automated trial run `npm run --silent bench:security`. It owns an ephemeral project and verifies exports, replay, independent expected IDs, matched observations and twelve omitted-check controls. See [machine-readable results](releases/v0.3.0-beta.1/security.json) and [tests](../tests/security.test.ts). A passing policy is a statement about fixture evidence only. Never authorize production deployment solely on that result.

## The twelve assertions

Each ID starts with `security.v1.`. Severity reflects possible consequences if a similar rule failed in a real application. No real user data or permissions are exposed by these examples. The [rule definitions](../packages/protocol/security.ts) contain the exact expected outputs, risk reasoning and remediation. The [fixture](../packages/runner/security.ts) computes the observations.

| ID | Healthy and corrected behavior | Deliberate defect and defensive response |
| --- | --- | --- |
| admin | Staff allowed, member denied | Membership alone grants report access. Enforce a server role check. |
| ownership | An in-memory SQLite lookup includes the current owner | The fixture omits the owner restriction. Bind the object and owner together. Only counts are retained. |
| key | Only published config fields are serialized | A synthetic marker reaches the client projection. Allowlist fields and rotate any real exposed key. |
| price | Two tickets cost 2,500 cents at the catalog rate | Client pricing changes the result to 2,000. Recompute from the authoritative catalog. |
| quantity | Both endpoints of the 1–10 range pass, seven invalid counts fail | A finite-number check alone accepts five invalid values. Enforce a bounded safe integer. |
| payment | A local ledger attests an event and consumes it once | A claim is accepted without checking origin, state, order, amount, currency or replay. Verify all six. Object identity models provenance here. No provider signature is tested. |
| coupon | Only a current, unused member coupon applies | Three invalid discounts succeed. Enforce expiry, eligibility and single use atomically. |
| role | A display-name change preserves membership | Unfiltered assignment updates the role. Separate authorization changes from profile edits. |
| prompt | Page suggestions have no permission authority | Untrusted content changes a simulated grant list. Keep authority outside all model and page input. No model runs. |
| markup | React renders a benign formatting tag as literal text | A generated string contains interpreted markup. Use context-specific escaping. The string is never executed. |
| history | Both synthetic commit snapshots exclude the test marker | An earlier version retains it. Scan history and revoke real credentials. This model does not read a Git repository. |
| sql | Static template and bind count are checked before a parameterized SQLite read | A nonconstant placeholder form is rejected before execution. Keep query structure constant and bind data. |

These are narrow regression examples. The marker checks cover a fixed sentinel. The SQL template check covers one query. The user and payment fixtures have no external identity service. They cannot test concurrent settlement, cryptographic verification, actual role provisioning or browser execution of untrusted markup. See [ENSAY's separate review](AUDIT.md).

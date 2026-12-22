# Command line

Run from the repository root with Node 24.15 or newer. Use `node packages/cli/index.ts help` for arguments. Both `node packages/cli/index.ts` and `npm run --silent cli --` write JSON to stdout for data commands. Replace uppercase placeholders with full IDs. Use a disposable local project and synthetic data.

See [Security lab commands](SECURITY_LAB.md#cli) for the three synthetic control revisions and paired policy.

## Validate offline

```sh
npm run --silent cli -- validate examples/flows/tasks.json --scope interact
npm run --silent cli -- validate examples/flows/daybook.json --scope disposable
npm run --silent cli -- validate-policy examples/policies/tasks.json
```

The CLI accepts regular UTF-8 JSON files up to 16 KiB for scenarios and policies. `validate` checks an [Orbit v1 scenario](SCENARIOS.md) or [local v2 flow](LOCAL_APPS.md) against the same schema as execution. For a local flow the result lists `compatibleScopes`. Supply `--scope` to require a specific one. A valid result confirms the format. It says nothing about the target or whether the checks pass. Validation, `verify`, `schema` and `handoff` need no server and execute no scenario.

## Run a local application

Start ENSAY with `npm start` after building. The CLI uses 127.0.0.1 on port 3000. Set `ENSAY_PORT` for both processes to change the port. Keep the ownership marker private and out of logs.

```sh
npm run --silent cli -- create "Field notes"
npm run --silent cli -- challenge PROJECT
# Start the fixture in a separate terminal and paste the marker there.
node apps/fixtures/index.ts tasks original 4173
# Continue in the first terminal.
npm run --silent cli -- connect PROJECT --port 4173 --revision original --scope interact
npm run --silent cli -- health PROJECT
npm run --silent cli -- save PROJECT examples/flows/tasks.json
npm run --silent cli -- run --project PROJECT
npm run --silent cli -- inspect RUN
npm run --silent cli -- export RUN original.proof
npm run --silent cli -- verify original.proof
npm run --silent cli -- handoff original.proof
npm run --silent cli -- replay RUN
npm run --silent cli -- reproduce original.proof --project PROJECT
```

`connect` defaults to `interact`, which permits browser actions and bounded same-port GET requests. Choose `inspect` for static content without application JavaScript, interactive controls, API assertions or axe. Choose `disposable` to opt into intercepted synthetic writes held in memory. ENSAY never forwards those writes to the application. `--screenshots` opts into local image capture independently of scope.

Reproduction is explicit. Review and save the matching flow first. Local port, revision, scope and screenshot consent must match the recorded target. Verify the application revision yourself. Use the [local repair procedure](LOCAL_APPS.md) to reconnect the patched fixture on the same port with the same permissions and run again.

```sh
npm run --silent cli -- gate PATCH_RUN --require local.v2.saved
npm run --silent cli -- compare RUN PATCH_RUN --gate
npm run --silent cli -- gate PATCH_RUN --policy examples/policies/tasks.json --baseline RUN
```

The CLI never edits an application. Review the structured `handoff` summary before sharing it. The [read-only MCP process](EXTENSIONS.md) exposes a single pinned capsule through `ensay://proof/summary`. It cannot apply a repair.

## Evaluate a release policy

The policy command reads a retained candidate and, for repair verification, a retained original. It does not launch jobs, change revisions or contact a deployment. For example, exercise the built-in Orbit demo in a fresh project.

```sh
npm run --silent cli -- create "Checkout review"
npm run --silent cli -- run --project PROJECT
# Record the failed run's id as ORIGINAL.
npm run --silent cli -- fix --project PROJECT
npm run --silent cli -- run --project PROJECT
# Use the second run's id as PATCH_RUN.
npm run --silent cli -- gate PATCH_RUN --policy examples/policies/checkout.json --baseline ORIGINAL
```

The `fix` command selects the bundled demo patch. For the separate stock probe gate use `run --load --project PROJECT`, then `gate RUN --policy examples/policies/stock.json`. All example budgets are illustrative. Calibrate them on your own hardware.

A small policy for checking a saved task without requiring a repair pair is shown below.

```json
{
  "version": 1,
  "engine": "local",
  "assertions": ["local.v2.saved"],
  "requireAccessibility": true,
  "maxP95Ms": 250,
  "minSamples": 2,
  "blockAt": "medium"
}
```

The [policy schema](../packages/protocol/policy.ts) requires version 1 and an engine of `journey`, `local` or `load`. Unknown fields are invalid. A policy always requires a passed run, runtime metadata, a complete passing trace, at least one sample, no failed samples or checks and no high-severity findings. A threshold cannot override the runner's failed verdict. Legacy capsules remain readable. A run missing structured evidence cannot satisfy the policy.

| Optional field | Meaning |
| --- | --- |
| `scenario` | Pin the full v1 scenario for `journey` or v2 flow for `local`. Every parsed field must match. Omit to accept any complete scenario on that engine. |
| `assertions` | Require 1–32 distinct IDs. Every selected check must appear and every occurrence must be `ok`. Informational branch decisions and skipped steps cannot satisfy a requirement. |
| `requireAccessibility` | Require a successful final-screen axe check and no Accessibility findings. Manual review and incomplete axe rules remain outside this verdict. |
| `requireSecurity` | Require Orbit's passive response policy check and no Security findings. Only supported on `journey`. |
| `visual` | Pin 1–16 distinct checks with objects containing `assertion` and `sha256`. Copy the 64 lowercase hex characters from a reviewed check's `shot` in `inspect`. The CLI verifies the retained capsule and compares exact PNG hashes. Missing or repeated captures for that ID are inconclusive. Rendering and encoding differences can change the digest. |
| `requireRepair` | Supply `--baseline ORIGINAL`. The [shared verifier](../packages/protocol/compare.ts) must confirm the same failure was exercised and cleared under matched conditions. |
| `blockAt` | Block findings at or above `high` (default), `medium` or `low`. |
| `minSamples` | Minimum evidence count from 1 to 2,048. A shortfall is inconclusive. |
| `maxP95Ms` | Positive inclusive nearest-rank p95 ceiling. Samples cover mediated local requests or demo stock probes. They do not measure checkout latency. |
| `maxDurationMs` | Positive inclusive ceiling for full run duration in milliseconds. |

Load policies accept only the finding threshold and measurement rules. Gate multiple scenarios by evaluating each required run separately. The [checkout](../examples/policies/checkout.json) and [task](../examples/policies/tasks.json) examples pin the complete executable program.

## Output and CI

`gate RUN --policy FILE` returns `version`, `runId`, optional `baselineId`, `decision` and `conditions`. Each condition names a `rule`, its `decision`, `expected` and `observed` values and, when applicable, zero-based `events` indexes for `inspect RUN`. A wrong engine or scenario and a cancelled or inconclusive candidate stop evaluation as inconclusive. Otherwise a blocked rule takes precedence over inconclusive rules. All checks must allow the candidate for an allowed decision.

| Exit | Interpretation |
| --- | --- |
| 0 | Completed command, including an allowed policy. An ungated run can report a failed experiment and exit 0. |
| 1 | Invalid input, unreadable evidence, active or unknown run, or API error. Read the JSON `error` on stderr. |
| 2 | Blocked policy or rejected basic gate. Examples include a failed check, an exceeded budget or a comparable pair that fails repair verification. |
| 3 | Inconclusive policy. Examples include missing checks, insufficient samples, an omitted required baseline or mismatched conditions. |

Basic `gate RUN`, `run --gate`, `replay --gate` and `reproduce --gate` retain their binary verdict. Add repeated `--require ID` or `--p95-ms NUMBER` for these basic gates. Use policy fields instead when passing `--policy`. `compare A B --gate` requires a verified repair.

Opt into CI by running the policy command explicitly after collecting the runs in the same disposable ENSAY server. For example, use this step in an owner-configured GitHub Actions job with the IDs in environment variables.

```yaml
- name: Check the recorded checkout repair
  run: node packages/cli/index.ts gate "$PATCH_RUN" --policy examples/policies/checkout.json --baseline "$ORIGINAL"
```

A nonzero exit fails that step. ENSAY configures no deployment checks. For independent evidence and negative controls, run `npm run bench`, then `npm run bench:local`. See [testing](TESTING.md).

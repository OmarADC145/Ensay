# Contributing

### First contribution

Read [Local apps](docs/LOCAL_APPS.md). Copy a flow under examples/flows, give each node a stable ID, and demonstrate one deliberate failure and a healthy control. Include a case where omitting the check must prevent verification. Run both benchmarks. Submit the smallest reviewed scenario and expected outcome. Keep markers, capsule files and private screenshots local.

Good first issues include adding a keyboard-only tasks example, translating the first experiment guide and testing the setup script in a fresh Windows account. See [release checks](docs/LAUNCH.md).

A good contribution makes one verification claim easier to challenge. Start with the [lab experiment](docs/LAB.md). For a defect, describe the smallest scenario that exposes it and include a redacted event excerpt. Keep private reports out of public issues.

## Development

Fork the repository and create a branch. Install Node 24.15+, then run the following in the project root.

```sh
npm ci
npm run browser
npm run dev
```

Use a separate terminal for checks. The suites create temporary test servers on loopback.

```sh
npm run format
npm run lint
npm run typecheck
npm run build
npm test
npm run bench
npm audit
```

Keep the patch focused. Explain expected and actual observations, privacy impact, test coverage and remaining gaps. Include screenshots for visible changes, using the synthetic store only. Review dependency licenses before introducing a package. Update [the inventory](docs/licenses/npm.md) and [notices](THIRD_PARTY.md) with any dependency change.

## Good first contributions

- Add a CLI scenario example for keyboard checkout and verify its JSON against the schema.
- Add a negative test for two repeated actions with different screenshot indices.
- Document focus and zoom behavior in a tested browser and provide reproducible steps.

Discuss changes to scope, execution privileges, capsule formats or hosted services before implementation. Follow the [code of conduct](CODE_OF_CONDUCT.md). By contributing, you agree to license your original contributions under Apache-2.0 and confirm you can grant those rights.

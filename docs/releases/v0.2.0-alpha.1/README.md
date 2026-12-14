# ENSAY 0.2.0-alpha.1 · owner review

The first alpha rehearsed one store. This source candidate adds authorized local app sessions, stable assertion checks, proof inspection, two independent fixture apps and an expanded benchmark. The support boundary is deliberately narrow. See [install](../../INSTALL.md), [first experiment](../../LOCAL_APPS.md), [limitations](../../AUDIT.md) and [launch steps](../../LAUNCH.md).

## Recorded checks

The code under review is at 1e14880. Linux x64, Node 24.22.3, npm 11.19.1, Chromium 160.0.8195.19. Local lint, TypeScript, production build and 55 tests passed with no skips. The build emits third-party module directive warnings. Vite reported 385.09 kB for the main JS asset (118.81 kB gzip). This excludes split chunks, CSS, fonts and the separately installed browser.

- [Orbit Store](proofbench.json) · baseline and reproduction failed the expected checkout check, then the repaired case passed. Total 17,072 ms.
- [ProofBench local](proofbench-local.json) · 13/13 matched expected status and finding IDs, 2/2 reproductions, 26/26 controls and no unexpected or missing IDs. Total 37,937 ms. Peak Node RSS 222,480 KiB excluding browser children. These are measurements of the included cases only.
- [Evaluation](../../../packages/model-adapters/evaluation.json) · real CPU inference, separate from Ollama. Insufficient action accuracy.
- [CycloneDX](sbom.cdx.json) · lockfile production inventory. [JSON Schema](capsule.schema.json) · structural validation. Use the reference reader for semantic checks. [Checksums](SHA256SUMS) cover the four JSON records in this directory.

No signed binary, supported external model, public website deployment or hosted CI result is claimed. Source-only prerelease for review. Keep existing data private and back it up before migration.

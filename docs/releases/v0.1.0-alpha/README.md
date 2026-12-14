# v0.1.0-alpha release records

[GitHub prerelease](https://github.com/OmarADC145/Ensay/releases/tag/v0.1.0-alpha) · [Source revision](https://github.com/OmarADC145/Ensay/commit/5975a4d19831c751de0d6d5516c599ff0de6ad35)

A clean clone of the tagged revision passed the build, lint, strict TypeScript and all 36 tests locally on Linux x64. A further run against that checkout captured the original 422 and the corrected 201 with receipt. Both exported capsules passed offline validation. The release contains source only. The following records are maintained on main so they can reference the immutable tag.

| File | Meaning | Regenerate from the tag |
| --- | --- | --- |
| [proofbench.json](proofbench.json) | One Linux run of the checkout oracle on the same application code at 9569a7f. Subsequent changes up to the tag were documentation only. Timings are machine specific. | `node benchmarks/proofbench.ts` |
| [proof-v1.schema.json](proof-v1.schema.json) | Structural JSON Schema. Use the verifier for checksums, image bounds and cross-references. | `node packages/cli/index.ts schema` |
| [ensay.cdx.json](ensay.cdx.json) | CycloneDX 1.5 production npm inventory, excluding OS and downloaded browser components. Timestamps and serials will vary. | `npm sbom --sbom-format=cyclonedx --omit=dev --package-lock-only` |

[SHA-256 digests](SHA256SUMS) refer to the exact bytes of these three records. Run `sha256sum -c SHA256SUMS` here on Linux. Independent regeneration may produce different bytes.

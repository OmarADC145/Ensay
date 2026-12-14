# Proof Capsule v1

A `.proof` file is one uncompressed UTF-8 JSON document. It contains a terminal run, the observed events and findings, bounded latency samples, and each referenced screenshot once. A reader needs no ENSAY database, account or signing service.

## Inspect before reproducing

```sh
node packages/cli/index.ts schema > proof-v1.schema.json
node packages/cli/index.ts verify checkout.proof
```

Both operations work offline without a running server. The first prints a draft 2020-12 JSON Schema generated from the [reader](../packages/evidence/index.ts). The second checks schema, encoding, checksums, sizes and references. It prints a summary without decoding pixels or starting a browser.

**Integrity has a limited meaning.** A successful check establishes consistency with the enclosed hashes. Anyone can create a capsule, invent a result or recompute a digest. Confirm provenance separately before trusting evidence from someone else. Treat every string, label and image as untrusted, including after verification.

## Wire format

Object fields follow the order emitted in the schema's `properties`. Omit absent optional fields. Use compact ECMAScript `JSON.stringify` serialization, UTF-8 without BOM, no trailing newline, no alternate escapes or duplicate keys. The v1 reader requires a byte-for-byte round trip. Other implementations should preserve the declared field order, including inside array entries.

| Field | Meaning |
| --- | --- |
| `manifest.format`, `manifest.version` | Literal `ensay.proof` and integer `1` |
| `manifest.exporter` | Exporting Node version, platform, CPU architecture and optional revision |
| `manifest.run` | A v1 run matching the [shared protocol](../packages/protocol/index.ts) |
| `manifest.images[]` | Each entry contains `sha256` and `png` in that order |
| `sha256` | Lowercase hex SHA-256 of the UTF-8 bytes of the compact `manifest` object, excluding the outer envelope |

The optional exporter revision comes from a 40-character lowercase hex `ENSAY_COMMIT` set at server startup. Missing or malformed values become JSON `null`. This operator-supplied label describes the exporter. A historical run may predate that build.

- Run and project IDs are UUIDv4. `started` is Unix time in milliseconds. Event and sample `ms` values are offsets from the run start. Durations and latency are also milliseconds.
- The ordered `events` array records individual observations. A finding's `event` is its zero-based index in this array. An event's optional `shot` is the SHA-256 digest of the raw PNG bytes.
- The exporter includes distinct images in first-reference order with standard, padded Base64. Every referenced digest must have exactly one image entry and every image must be referenced. Consumers should also check the decoded bytes against each digest.
- The run records its own browser string, demo revision (`fixed`), engine and [scenario](TESTING.md). Only `passed`, `failed`, `cancelled` and `inconclusive` are exportable. An interrupted run may include partial evidence.

## Reader limits

Apply limits before using data. Reject unsupported versions and unknown fields. The generated JSON Schema describes shape. Additional checks include the initial `visit` action, canonical bytes, cross-references, bounded input and hashes.

| Resource | Maximum |
| --- | ---: |
| File | 24 MiB |
| JSON nesting, separators outside strings | 12 levels, 48,000 commas and colons combined |
| Steps, events, findings, latency samples | 16, 512, 256, 2,048 |
| Images | 16 distinct |
| Each PNG | 1 MiB, 4,096 × 4,096 pixels by header |

The reader checks the PNG signature and IHDR prefix and dimensions. It never inflates or renders imported images. Corrupt pixel data could still have a consistent header and digest. There are no archive members, executable steps, URLs to fetch or filesystem paths to resolve in the format. Do not extract arbitrary input into your workspace.

## Privacy and portability

The runner visits only the packaged fixture, masks form controls and restricts captured console text. The exporter filters common cookie, authentication, token and query-string patterns again. **Manual review remains important.** A scenario name, custom fixture, image or unusual credential pattern can still reveal information. Avoid personal data. Local deletion does not remove exported copies.

Run `npm run cli -- reproduce checkout.proof` explicitly against a matching local demo revision. The CLI validates the capsule and sends only the chosen local project ID, built-in engine choice and bounded declarative scenario to the server. The new run gets fresh observations and a fresh ID. Imported screenshots, event text and historical findings are never interpreted as actions. Reproduction can differ with machine load, browser or fixture revisions. Review the observed request status, assertion and evidence before drawing conclusions.

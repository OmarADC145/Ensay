# Security and privacy

The current alpha is intended for an isolated, single-user workstation with Orbit Store or an authorized disposable local test build. See [scope and residual risks](docs/THREAT_MODEL.md) and the [audit](docs/AUDIT.md). Only the current main branch receives fixes during the alpha. No security or compliance certification is implied.

## Reporting

Use [GitHub private vulnerability reporting](https://github.com/OmarADC145/Ensay/security/advisories/new) if enabled. If unavailable, open a public issue **only to request a private contact channel**. Withhold technical details and attachments until the maintainer has arranged that channel. Never post credentials, raw capsules, exploit details or personal information publicly.

Privately include the revision, OS and browser, affected boundary, expected behavior and minimal synthetic reproduction. Coordinate disclosure with the maintainer. No response time or bounty is guaranteed.

## Safe use

[Public inspection](docs/CONNECT.md) contacts the selected website and DNS resolver. Use only public, side-effect-free pages. Keep signed links, accounts and production credentials out of reports. Follow [provider revocation guidance](docs/PROVIDERS.md) for optional metadata reads.

Use the default loopback listener and an unprivileged account. Keep Chromium sandboxing enabled. Local programs can use the API. The database, screenshots, proofs, shell history and backups may contain readable data. Use synthetic labels and inputs. Text redaction, form masking and checksums have limits. Review the complete file before sharing. Delete runs in Time Machine, manage retention in Settings and remove any exported copies separately.

The MCP adapter takes one file at process startup. Only use a trusted client and review its data handling. External agents may forward results or incur costs under their own terms. No hosted inference is required. See [the threat model](docs/THREAT_MODEL.md), [model policy](docs/MODEL_ADAPTERS.md) and [license inventory](THIRD_PARTY.md).

Review the [desktop trust boundary](docs/THREAT_MODEL.md) and [model transmission policy](docs/MODEL_ADAPTERS.md). Compare private installer hashes independently. Keep OS protections enabled. The internal update signature does not certify a publisher to Windows. Preserve the update key offline, revoke provider grants separately and remove private exports and backups when appropriate.

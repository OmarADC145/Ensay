# Private source review · 2967806

[Exact source](https://github.com/OmarADC145/Ensay/tree/2967806cff97d2aaae978355d88b1d6745a02b37) · [Verification receipt](verification.json) · [Windows trial in Spanish](../../OMAR.md)

The candidate is a source snapshot, not a signed installer. Its package version remains 0.3.0-beta.1. Use a trusted checkout and this command to recreate the review artifact with the same Git implementation.

```sh
git archive --format=zip --prefix=Ensay/ 2967806cff97d2aaae978355d88b1d6745a02b37 > ENSAY-review.zip
```

The receipt hash applies to this Git archive. GitHub generates its own folder prefix and compression. A matching digest shows byte equivalence, without establishing who built it.

## Reproduction

1. Extract into a new writable folder. The test started with no node_modules, dist or .ensay directory and set PLAYWRIGHT_BROWSERS_PATH to a new browser directory. The host npm cache was available. Leave that variable unset for a normal install.
2. Under Node 24.22.3 run `node setup.mjs --check`, `node setup.mjs --no-start` and `node setup.mjs --doctor`. Observe Chromium and FFmpeg downloads, production builds and the offline browser check.
3. Run `node setup.mjs`, create a disposable project and stop with Ctrl+C. Reopen with `node setup.mjs --start` from the same folder and verify the project identity. The recorded trial used loopback ports assigned by the operating system, a local HTTP client and npm offline mode. Separate browser tests cover the actual dashboard.
4. For benchmark revision metadata set ENSAY_COMMIT to the full source revision above. Run the commands in verification.json in order. The additional TLS test requires OpenSSL. It substitutes the resolver, socket destination and trust anchor for a temporary certificate. It exercises native TLS, redirects, CSS, links, server delay, password forms and offline Chromium. No real provider accounts or live websites were tested.
5. Treat measurement durations as host-specific. [Model evidence](../../../packages/model-adapters/evidence.json) comes from a separate CPU experiment. The Node suite validates the scoring record without downloading or running a model.

## Remaining acceptance

Use the [v1 gates](../../V1.md) before any approval. Native Windows, macOS and an approved public storefront are unverified. The optional GitHub and Shopify connectors only have fixture evidence. Local passing results do not establish hosted CI or security certification.

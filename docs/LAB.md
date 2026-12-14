# Orbit Store laboratory

Orbit Store is an in-process storefront fixture. Each server starts its own HTTP listener on an ephemeral IPv4 loopback port. All assets, including the font and headphone artwork, are local. No account, card, personal information or real order is involved.

## A controlled experiment

1. Start with the original build and run **Checkout flow**. Record the event and screenshot for **Place order**. The browser sends `product` where the order API requires `sku`. The API responds with HTTP 422 and the interface displays an error. The subsequent receipt check also fails. Both observations belong to one finding, `checkout-contract`.
2. Reproduce that run. Compare event types, HTTP status and finding ID. Timings and image hashes can vary between machines.
3. Apply the demo fix to the project and run the same scenario **as a new run**. The application now sends `sku`. The same endpoint validates the quantity and SKU, returns HTTP 201 and issues a synthetic receipt. ENSAY verifies the receipt and the empty cart.
4. Keep the corrected build and inject **Offline on submit**. The browser blocks the order request. This should produce a different finding, `network-offline`. Switch back to **Online** to check recovery in a fresh session.

The switch selects a real conditional in [the storefront](../apps/demo/store.js). Review it alongside the [API contract](../apps/demo/index.ts). The runner checks observations independently of the selected variant. The replay path intentionally preserves the original build even if the project's default has changed.

## What ENSAY observes

- Each browser run opens a fresh sandboxed Chromium process and isolated context. The agent follows [the scenario](SCENARIOS.md), maintains an expected cart count and verifies it across reloads. The seed influences pacing. The Keyboard profile searches for a target by pressing Tab up to eight times, then presses Enter. Mobile uses a touch viewport in Chromium.
- Each completed step produces one viewport PNG. Form fields and editable regions are masked. Screenshots are limited to this synthetic fixture. Raw exception messages, arbitrary console text, payloads and header values are excluded. Review evidence before sharing.
- The browser records document and order response statuses, checks the storefront's content security policy, MIME sniffing protection and absence of cookies, and measures horizontal overflow after each step. An enabled axe-core scan reports violations and counts incomplete rules on the final screen. This limited coverage cannot establish security or accessibility compliance.
- A failed action stops the path except for a requested receipt check immediately following a failed submission. Later unexecuted steps have no result. A browser or probe failure that prevents evaluation yields an inconclusive run. Cancellation preserves the accumulated evidence. A passing run applies only to the particular checks performed.

## How latency is measured

The latency series comes from local HTTP probes of `GET /api/stock`. The fixture deliberately delays responses with a small seeded variation and several slow bursts. Node measures elapsed time from immediately before each fetch through reading the response body, rounding to 0.1 ms. An OK sample requires HTTP 200 and the expected stock response. Failed attempts are recorded with their elapsed time. Samples are in completion order.

| Mode | Clients | Workload |
| --- | --- | --- |
| Journey | One synthetic browser user plus one independent HTTP client | 48 sequential stock requests, with a 62 ms pause between requests. Browser timing and fault settings do not affect this client's configuration. |
| Load | One to four independent HTTP clients | 24 sequential stock requests per client with no pacing. Only the seed affects the fixture. No checkout actions or browser checks take place. |

Load concurrency is capped by Node's available parallelism and reduced to one when the process reports less than 512 MiB available. Each request has a 1.5 s timeout. Workers stop scheduling requests after four observed failures or eight elapsed seconds. Requests already in progress can finish. A network event records the count of successful responses, errors and completed attempts per second, including pacing. The server separately caps the entire run at 60 seconds and accepts one active run.

These samples describe this simulated stock endpoint under local conditions. They cannot predict checkout latency, real user behavior or production capacity. The fixture, runner and browser share machine resources. Browser response event durations measure the HTTP fetch itself. In **Slow** mode the additional 250 ms per routed request is visible in the full action duration. Seeded delays help align comparisons, but CPU scheduling, browser startup, font rasterization and other activity can still change observations.

## Boundaries

Only an origin registered by a live lab in this process is accepted. The browser route checks a closed list of methods, paths and query shapes, disables redirect following, rejects redirect responses, blocks service workers and closes WebSockets. Stock fetches reject redirects. Scenario files cannot supply executable scripts or destinations. The storefront persists only the cart count and screen in session storage, and new browser contexts start clean. The application does not provide OS-level network containment for arbitrary third-party code. Do not replace the fixture with untrusted applications.

Run `node --test tests/runner.test.ts` after installing Chromium with `npm run browser`. Use a non-root account and a host with Chromium sandbox support. See [Playwright's system requirements](https://playwright.dev/docs/intro#system-requirements) and [browser installation guidance](https://playwright.dev/docs/browsers).

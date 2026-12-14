# Scenario Studio

Use [the v2 guide](LOCAL_APPS.md) for local app nodes, imports and bounded conditions. The following section documents the Orbit v1 editor.

## Orbit Store

A scenario is a short, deterministic recipe for the local Orbit Store demo. It contains no selectors, code, secrets, external hosts or URLs. Only the built-in runner defines where to navigate and which actions to perform.

## Try a controlled failure

1. Choose **Checkout flow** in Studio. Select a step to read the check that will run.
2. Choose **Offline on submit** and **Save as**. Give the experiment a unique name.
3. Select **Run scenario**. Look for the blocked order request and the receipt check in the event stream.
4. Choose the same saved scenario, switch to **Online**, then run again. On the original variant, the API can now respond with HTTP 422. On the patched variant, expect HTTP 201 and a receipt. Change only one condition at a time.

**Run scenario** uses the current draft. Use **Save as** to create a local project copy or **Save** to update a saved scenario before navigating away. The catalog is read-only. Each project can hold 32 custom scenarios.

Drag a step to its intended position, or select a step and use the up, down and delete buttons. The initial visit is fixed. Use **Insert after** or **Add step** to extend the journey. Undo and redo apply to step edits. The editor flags common ordering problems but allows negative tests. Only a run can establish the outcome.

## Exchange format

**Export** downloads the current draft as UTF-8 JSON. **Import** reads a file up to 16 KiB, validates it against the [shared strict schema](../packages/protocol/index.ts), and loads a draft. Importing never starts a run. The recipe can be shared without its execution evidence. Avoid sensitive names.

```json
{
  "version": 1,
  "name": "Mobile cart",
  "steps": ["visit", "add", "reload", "cart"],
  "profile": "Mobile",
  "network": "Online",
  "seed": 42,
  "accessibility": true
}
```

With the local server running, save the example as `mobile-cart.ensay.json` and execute it from the repository root.

```sh
npm run cli -- run --scenario mobile-cart.ensay.json
```

| Field | Contract |
| --- | --- |
| version | Integer 1 |
| name | 1–48 characters after trimming |
| steps | 1–16 actions starting with `visit`. A step can occur more than once. |
| profile | `Desktop` uses clicks at 1160×760, `Mobile` uses touch at 390×844, and `Keyboard` uses Tab and Enter. |
| network | `Online`, `Slow` with an added 250 ms per routed request, or `Offline on submit` blocking the order request. This affects the browser, separate from the local stock probes. |
| seed | Integer from 0 through 99999. Controls pacing and simulated stock delays. Actual timings vary. |
| accessibility | Boolean. Enables an axe-core scan of the final view. Human review remains necessary. |

## Step vocabulary

| Step | Expected behavior |
| --- | --- |
| `visit` | Open the product page and retain the session cart count. |
| `add` | Add one item on the product page. The demo cart holds nine items. |
| `cart` | View the cart and check the count. |
| `reload` | Reload and compare screen and count with their prior values. |
| `checkout` | Advance from a nonempty cart to checkout. |
| `submit` | Place a synthetic order and check for HTTP 201. |
| `confirm` | Check the demo receipt identifier and an empty cart. |

Version 1 is linear. Branches, arbitrary loops, external targets and executable extensions are outside this format. For version comparisons, keep all fields and the browser version aligned. Use a proof capsule to retain the observed event sequence and evidence.

## Compare two runs

In **Compare runs**, set A to the earlier baseline and B to the later candidate. The default baseline favors an earlier matching journey on the opposite demo revision. The comparison checks project, engine, schema, scenario name, ordered steps, profile, network, seed, accessibility settings and browser version. A warning identifies mismatched conditions. Host load, hardware and other unrecorded conditions can still differ. Treat the two timings as observations.

**Checkout fix verified** is specific to the demo. It requires a failed original and a later passing patch with matching conditions, a complete sequence of actions and screenshot-backed checks, matching assertion keys, and no candidate findings. Both journeys must end with one order submission followed by its receipt check. The original must show the checkout-contract finding linked to HTTP 422 and a missing receipt. The candidate must record HTTP 201 and a passing receipt check. Shorter runs, different journeys and offline faults cannot satisfy that comparison. The rule reads recorded events and assumes the local runner and database are trusted.

The capture picker pairs steps by action and occurrence number. Inspect a caption to open its source event. **Slider** reveals the baseline over the candidate. **Side by side** supports different viewport sizes. **Pixels** compares the decoded images at full resolution when dimensions match. Pink marks any RGBA difference. Font rendering, browser changes and expected content changes can all produce differences. These pixels never decide the checkout verdict.

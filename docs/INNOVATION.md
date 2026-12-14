# Experiments worth running

**Proposal register** · See [features](FEATURES.md) for shipped behavior and [research](RESEARCH.md) for prior art. These are design hypotheses, with no measured adoption or benchmark claims.

The useful unit of work is a **counterexample**. A shopper places an order, expects confirmation, and can show exactly what happened. A maintainer changes one thing, runs the same scenario again and checks whether the original assertion was reached and passed. Someone reviewing the fix should be able to challenge that conclusion offline.

## Priorities

These are ordinal engineering judgments. In the first four columns, H is desirable. In the next three, H means more effort, overhead or risk. Every candidate has a planned incremental service cost of $0, with local compute and storage costs borne by the operator. Feasibility assumes the built-in laboratory on a consumer CPU.

| Experiment | Impact | Differentiation | Feasibility | OSS adoption | Complexity | Resources | Risk | User experience |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Require the same assertion after a fix | H | M | H | H | L | L | L | Explain when a green run skipped the original failure |
| Paired negative controls | H | H | H | H | M | M | L | Show which change actually altered the outcome |
| Minimize a failing scenario | H | H | M | H | M | H | M | Offer a shorter reproduction with a rerun budget |
| Portable evidence with optional disclosure | H | H | M | H | M | L | M | Preview exactly what leaves the machine |
| Cross-profile invariants | H | M | H | H | M | M | L | Explain which tasks break for keyboard or mobile users |
| Evidence-linked local summaries | M | L | M | M | M | M | H | Optional translation of technical events into next steps |
| Production-synchronized digital twin | M | M | L | L | H | H | H | Requires instrumentation and an explicit fidelity model |

## First experiments

### 1. Detect a misleading pass

Store a stable assertion identifier, its version and its event alongside the original failure. A verification result requires the same expected behavior, compatible conditions, an observed assertion event and a pass. Show changes to the app, browser, fixtures, profile, network policy and scenario separately. A single passing rerun supports one observation under those conditions.

**Acceptance test** — Replace checkout with a shorter cart-only scenario, remove the final check, cancel the run or change its expected value. None can close a checkout finding. Restore the same check and fix only the fixture. The UI can now link the failed and passed events.

### 2. Distinguish two plausible explanations

Run a small controlled comparison using the same action sequence, seed, profile and browser. Vary only the fixture revision and whether the submit request can reach the fixture. Inspect the first divergence and the final assertion.

| Planned case | Submit connection | Question |
| --- | --- | --- |
| Original | Online | Can we reproduce the reported symptom? |
| Corrected | Online | Does the same assertion now pass? |
| Original | Interrupted | Is a network failure distinguishable from the application defect? |
| Corrected | Interrupted | Is the network failure still visible after the fix? |

This is a proposed design, with no outcomes filled in. Reset each session, bound total work, alternate order across repetitions and record incomplete attempts. If both failures look identical, improve the instrumentation before changing confidence. A browser observation cannot by itself identify the responsible internal service.

### 3. Find a smaller witness

Adapt [delta debugging](https://www.st.cs.uni-saarland.de/papers/tse2002/) to structured scenarios. Begin with a reproduced failure. Remove candidate groups of optional actions while retaining the visit, prerequisites and original assertion. Rerun each candidate in a fresh fixture. Accept only candidates that reach the same failing check with the same failure signature. A selector timeout, malformed scenario or unrelated exception disqualifies that candidate.

Offer a small explicit rerun budget, show progress, allow cancellation, and keep the original evidence. Report the shortest witness **observed** and the number of attempts. Test the minimizer against redundant reloads, mandatory cart steps and intermittent faults. Track steps removed, time consumed and wrong-failure substitutions.

### 4. Give the recipient less data

Offer an export preview grouped into assertion results, actions, timings and images. Generate a new manifest for the disclosed subset. Record exclusions and their impact on replay. Screenshots can contain text absent from logs, so let users omit them independently. A checksum detects accidental change under a trusted digest. Anyone able to replace both data and digest can forge a consistent file.

Test with synthetic private strings in URLs, logs, form controls and images. Inspect the serialized file and rendered preview, then verify that an offline reader can distinguish omitted evidence from empty evidence. Never load executable content, remote assets or embedded navigation targets while inspecting a capsule.

## Later decisions

- **Cross-profile invariants.** Adapt [metamorphic testing](https://arxiv.org/abs/2002.12543). With the same cart and price, the total and persisted quantity should agree across desktop, mobile and keyboard interactions. Compare semantic values while allowing layout and action counts to vary. Count disagreements and human-reviewed false alarms.
- **Local summaries.** Evaluate model output against held-out examples with similar symptoms but different observations. Measure unsupported claims, citation accuracy, abstention, peak memory and latency against a rules-only baseline. Reject references to missing events. No model may change the gate.
- **Digital twins.** Defer until the project can declare a source of truth, synchronization frequency, consent, scope, known blind spots and a measurable fidelity target. An observed HTTP edge only establishes communication. A guessed dependency belongs in a separate hypothesis layer.

## Implemented experiment · preservation of a failing path

A passing candidate can hide a defect by removing the step that fails. Treat the old failure as a specific obligation. Compare the normalized program, browser, execution environment and capture conditions. Require the observed path through the failed assertion and a complete successful candidate. Test the decision rule with a weaker scenario that passes, a missing event and a new regression. ProofBench includes these counterexamples. This is direct behavioral evidence within a narrow scope. A revision label cannot identify code changes or rule out a different underlying cause.

Next, collect repeated pairs in alternating order. Publish denominators, variation and divergence points. Defer statistical performance decisions until sample size and environmental controls justify them.

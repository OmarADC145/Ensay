# Roadmap

This list describes intended work without dates or release promises.

## Next verification cycle

1. Replace the fixture-specific message keys with explicit versioned assertion IDs. Preserve the v1 reader and require the original assertion to run before reporting a verified repair.
2. Expand ProofBench with a matched four-case network experiment and a distinct persistence defect. Record false positives and negatives per fixture and profile.
3. Add Windows and Linux distribution checks on standard public CI runners. Keep sandbox failures visible.
4. Profile large retained histories. Introduce paged summaries and per-run streaming before increasing resource limits.

## Before supporting user applications

Specify a permission manifest, review origin and redirect enforcement, restrict egress outside the browser process, isolate browser workers, set hard resource quotas and provide a privacy preview for each artifact. Start with disposable, owned local fixtures. Keep all load and fault injection inside a dedicated lab.

## Further exploration

Stable trace IDs, observed architecture graphs, richer user models, budgeted branches, local dependency advisories and measured community extensions depend on stronger contracts and independent benchmarks. See the [experiment register](docs/INNOVATION.md) for prioritization.

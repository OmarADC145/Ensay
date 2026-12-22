# Roadmap

## V2 preview follow-up

1. Exercise the signed desktop package on a clean Windows x64 system, including renewal from the previous review build.
2. Confirm real storefront restrictions and optional account access in owner-approved sandboxes.
3. Measure Chromium memory and task reliability on lower-spec consumer hardware. Keep the deterministic low-power path available.

## Before binary distribution

1. Review [launch gates](docs/LAUNCH.md) and reproduce both local applications on the owner's workstation.
2. Verify native behavior, including sandbox and cancellation on Windows, macOS and other Linux hosts. Record unresolved issues before announcing support.
3. Review privacy and stored artifacts. Improve pagination for retained histories. Keep model permissions separate from execution.
4. Add a four-condition dependency loss and recovery experiment with repeated measurements.

## Before widening the local app contract

Specify a permission manifest, review origin and redirect enforcement, restrict egress outside the browser process, isolate browser workers, set hard resource quotas and provide a privacy preview for each artifact. Start with disposable, owned local fixtures. Keep all load and fault injection inside a dedicated lab.

## Further exploration

Stable trace IDs, observed architecture graphs, richer user models, budgeted branches, local dependency advisories and measured community extensions depend on stronger contracts and independent benchmarks. See the [experiment register](docs/INNOVATION.md) for prioritization.

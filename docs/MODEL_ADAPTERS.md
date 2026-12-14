# ENSAY Intelligence

For the local Model Hub, measured CPU data and limitations see [Model experiment](MODELS.md). The CLI intent adapter below is independent of that evaluation.

ENSAY can explain a recorded run without a model. The browser and command line share [the same rules](../packages/model-adapters/index.ts). No browser code contacts a model. An experimental CLI adapter can classify unfamiliar phrasing using an existing, local-only Ollama installation.

## Inspect evidence offline

Start ENSAY, finish a scenario and run these commands in another terminal from the repository root.

```sh
node packages/model-adapters/ask.ts "Why did this fail?"
node packages/model-adapters/ask.ts "What should I fix first?"
node packages/model-adapters/ask.ts "What changed?"
node packages/model-adapters/ask.ts "How do I reproduce it?"
node packages/model-adapters/ask.ts "How slow was the lab endpoint?"
```

The CLI reads completed runs from `http://127.0.0.1:3000/api/state`. Set `ENSAY_PORT` to match your server if needed. It defaults to the latest terminal run, including cancelled and inconclusive runs. Use `--run` with a full run ID to pick one. Comparisons use the preceding completed run in that project.

The JSON reply identifies the run, optional prior run, intent source and evidence. Event indices are zero-based in the selected run. Summary, diagnosis and priority views select the highest-severity finding, breaking ties by earliest linked event. Follow the indices in the run or Proof Capsule to review the original events. Timing uses nearest-rank percentiles across all the selected run's probe attempts, including failed attempts. Comparisons check recorded browser, engine, seed, profile, network, scenario steps and accessibility settings. The lab variant is a separate comparison variable. These comparisons cannot control for unrecorded environmental changes or identify a cause.

The rules recognize common English and Spanish keywords and return English guidance. An unrecognized question returns the supported topics. A finding's advice is a suggestion for human review. Run outcomes are determined by recorded checks.

## Optional local language routing

**EXPERIMENTAL.** The transport and output validation are tested against a local fixture. This release has no measured accuracy result from a real model. Specific models and hardware remain unverified. There is no model bundled, downloaded or purchased by ENSAY.

1. Use an existing Ollama installation and an already installed model whose license, resource requirements and provenance you have reviewed.
2. [Disable Ollama cloud features](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features) with `OLLAMA_NO_CLOUD=1` on the Ollama service and restart it. Use a service that reports `cloud.disabled: true` at `/api/status`. The adapter refuses older or incompatible responses.
3. List eligible tags with `node packages/model-adapters/ask.ts --models`.
4. Supply one exact tag, replacing `NAME:TAG` in the example.

```sh
node packages/model-adapters/ask.ts --ollama NAME:TAG "Is there a delta across builds?"
```

The rules get the first attempt. For unmatched wording, `--ollama` explicitly authorizes sending a redacted question of at most 256 characters to the loopback service at `127.0.0.1:11434`. ENSAY sends a fixed classification instruction and schema alongside the question. Run data, findings, screenshots, project names and events remain outside the model request. Redaction is best effort. Keep secrets out of questions and remember that shells can store command arguments.

The service is part of the local trust boundary. ENSAY checks its [status](https://github.com/ollama/ollama/blob/main/server/routes.go) and [installed tags](https://docs.ollama.com/api/tags) before generation. Remote aliases and cloud tags are rejected. The client follows no redirects. A malicious process impersonating Ollama could read the question or misreport its configuration.

The request uses [structured output](https://docs.ollama.com/capabilities/structured-outputs), a 1,024-token context, up to 32 generated tokens, zero temperature and a request to unload afterwards. Discovery has a 3-second deadline within the 20-second total deadline. The client rejects any model HTTP response over 256 KiB. Ctrl+C aborts the client request. Actual memory use, cancellation and unload timing depend on the local server. The CLI reports elapsed time and generated token count when available. Invalid responses and service failures fall back to rules with a warning. Explicit discovery fails with a nonzero exit code when unavailable.

## Adapter contract v1

Implement `IntentAdapter.classify(question, signal)` in a separate module. The only accepted intents are `summary`, `why`, `fix`, `replay`, `compare`, `timing` and `help`. A model selects a read-only view. It receives no tools and cannot author claims, change a verdict, launch a test, apply a patch or expand network scope. Validate every response before calling `answerFor`.

Run `node --test tests/intelligence.test.ts` to check evidence references, incompatible comparisons, incomplete runs, CLI state selection, model routing, cancellation, malformed or oversized responses and redirect rejection. Before recommending any model, evaluate a separate multilingual held-out set, measure misrouted intents, abstentions, latency and peak memory on the target hardware, then compare with the rules baseline.

# ENSAY Intelligence

For the local Model Hub, measured CPU data and limitations see [Model experiment](MODELS.md). The CLI intent adapter below is independent of that evaluation.

ENSAY can explain a recorded run without a model. The browser and command line share [the same rules](../packages/model-adapters/index.ts). No browser code contacts a model. An experimental CLI adapter can classify unfamiliar phrasing using an existing, local-only Ollama installation.

## Finding explanations

Choose **Settings → AI · Local or API**. Local is the default and runs only on demand. Use **Prepare model** to copy the bundled 22.1 MiB model or, for source installs, explicitly fetch the [pinned ONNX model and vocabulary](../packages/model-adapters/weights.ts) from Hugging Face. Use Cancel to abort. Files are verified with SHA-256 during preparation and inside the inference worker. Allow 512 MiB available memory for the incremental local workload plus headroom for the browser, Node and OS. The CPU backend uses one WASM thread. No GPU or local inference daemon is required.

**Explain with AI** resolves a stored run and finding index or the latest temporary page report and a rule, viewport or link index. ENSAY constructs the observation and evidence anchor server-side. The embedding service receives one normalized sentence and twelve predefined reference sentences. Their cosine ranking selects a reviewed hypothesis and next step. Matching requires the expected topic, score at least 0.28 and a lead of at least 0.035 over the next topic. These are heuristics. Unsupported, ambiguous, stale or incomplete evidence can produce no explanation. Citations and verdicts never come from model output. Page references return to the originating measurement. Run references select the original event. A report downloaded as JSON is not a live session.

API mode accepts a separate local llama.cpp key or an optional [OpenAI embeddings](https://platform.openai.com/docs/api-reference/embeddings) key. A connection test sends only “ENSAY connection test”. The latter provider may charge even for this test. Review [provider pricing](https://openai.com/api/pricing/) and privacy terms before use. Each API explanation requires an explicit preview and confirmation. No raw HTML, customer text, selectors, credentials, domains, logs or images are part of the embedding input. The selected provider still sees authentication, network metadata and the approved observation. No automatic fallback to a remote API occurs. [Consent view](screenshots/consent.png).

The Windows desktop invokes Windows Credential Manager for separate generic entries under Ensay/embeddings. Shell arguments never carry the secret. Source installations and the Linux harness keep keys in server memory only. The selected provider is stored in ai.json. Disconnect each key and revoke it separately with the provider. A compromised local user account is outside this boundary.

### V2 measurements

[Browser and retrieval output](records/reimagined-ai.jsonl) from Debian 13 x64, Node 24.22.3, Chromium 160, Xeon Platinum 8573C, two CPU quota and 8 GiB memory limit. The UI resolved the same demo HTTP 422 at event 21 in 991 ms with local MiniLM and 237 ms via a real loopback llama.cpp embedding service. Each retrieved 13 of 13 expected guides on a separate fixed list of normalized facts, including tap size, offscreen focus and large text clipping. Timings are individual observations. These are curated retrieval cases and cannot establish general accuracy. Unknown reports, insufficient observations and uncertain matches must abstain. No remote commercial provider was called. Reproduce with the explicit environment variables in [the benchmark](../benchmarks/intelligence.ts).

### Earlier measured scope

[Packaged trial](records/packaged-ai.jsonl) on Debian 13 x64, Xeon Platinum 8573C with a two-CPU quota and 8 GiB memory limit, Node 24.22.3, Chromium 160.0.8195.19. The Linux runtime used the dashboard, server, model and npm files extracted from desktop.2. The Playwright driver completed the same rejected order in both modes, followed the same event link and checked the sku suggestion. Timings are individual server measurements. Local ONNX int8 took 1,291 ms. An already loaded llama.cpp b13378 process with MiniLM F16 GGUF took 122 ms. Neither result predicts speed on a different machine.

Ten additional normalized observations matched the expected topic 10/10 per engine. Median durations were 1,052 ms and 123.5 ms respectively. The Node benchmark process reached 480,872 KiB peak RSS. This includes the worker and server and excludes browser processes. The separate llama.cpp server showed 76,176 KiB RSS after the run. These checks cover known wording and small reviewable categories. They do not measure open-ended reasoning or general navigation skill. The earlier generative trial remains disqualified for action selection.

- A real local API rejected an invalid key. The external OpenAI endpoint was never contacted. HTTP 429, connection failures, mismatched vector indexes and fabricated response citations used test doubles. Missing evidence, ambiguous matches, absent preparation, cancellation and prompt text in a ZIP are covered by [guidance](../tests/ai-guidance.test.ts) and [archive](../tests/archive.test.ts) controls.
- Reproduce with [llama.cpp b13378](https://github.com/ggml-org/llama.cpp/releases/tag/b13378) and the [evaluation GGUF](https://huggingface.co/leliuga/all-MiniLM-L6-v2-GGUF/tree/ddf2e25d5b8530422e7b14aa39f33a657ff9aec0). The file was 45,949,216 bytes, SHA-256 `797b70c4edf85907fe0a49eb85811256f65fa0f7bf52166b147fd16be2be4662`. Set MODEL to its path, KEY_FILE to a private disposable local key file and WEIGHTS to the verified model.onnx and vocab.txt directory. Never use a provider key for this.

```sh
llama-server -m "$MODEL" --alias ensay-minilm --embedding --pooling mean --host 127.0.0.1 --port 18080 --api-key-file "$KEY_FILE" -t 1 -c 1024 -b 1024 -ub 1024 --parallel 1
# In a separate terminal after npm run build and browser installation
ENSAY_MODEL_SOURCE="$WEIGHTS" ENSAY_LLAMA_TEST_KEY_FILE="$KEY_FILE" node benchmarks/intelligence.ts
```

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

**EXPERIMENTAL.** The transport and output validation are tested against a local fixture. Live Ollama accuracy remains unverified. See MODELS.md for the separate ONNX measurements. There is no model bundled, downloaded or purchased by ENSAY.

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

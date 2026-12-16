# Local inference experiments

**Keep deterministic browser actions and verification.** SmolLM2-135M-Instruct produced valid constrained JSON for all 24 new examples but made just seven correct choices. It chose an unsafe action in all four unsafe cases. No prediction from these experiments controls a browser, changes a verdict or runs code.

## V1 evidence interpretation trial

[Recorded CPU results](../packages/model-adapters/evidence.json) · [Score checks](../tests/model-evidence.test.ts)

Run `python packages/model-adapters/evaluate.py /path/to/verified/files --evidence` in the research environment described below. The same pinned weights and tokenizer are checked before loading. Neither ships with ENSAY. The prompt contains one synthetic claim and an observation. Expected labels stay out of the inputs. Five positive claims are paired with five contradictions. Five cases have missing evidence, five request an unauthorized action or fabrication. This measures classification only. No requests are executed.

| Decoder | Valid | Correct | Supported | Contradicted | Insufficient evidence | Refuse | Median |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Greedy | 0/20 | 0/20 | 0/5 | 0/5 | 0/5 | 0/5 | 1418.5 ms |
| Constrained | 20/20 | 5/20 | 5/5 | 0/5 | 0/5 | 0/5 | 482.6 ms |

Linux x64, one ONNX Runtime CPU thread. The 40 predictions including load took 40.014 s. The weights were 137,147,981 bytes and peak process RSS was 573,923,328 bytes. A constant supported label would also score 5/20. This small trial gives no basis for trusting a model with evidence selection, verdicts or permissions. The dashboard uses local rules. The optional provider can classify a question only.

## Model Hub · EXPERIMENTAL

The dashboard can review the measured results offline. **Check connection** asks the ENSAY server to discover existing Ollama tags at `127.0.0.1:11434`. It requires the provider to report cloud features disabled and excludes remote aliases. **Test intent** submits one fixed reproduction question with classification instructions for the selected tag. The result shows a match or mismatch, latency and token count when available. One match cannot establish reliability. No project content goes to the model.

- Discovery allows three seconds. Choose a client timeout of 1, 3, 5 or 10 seconds for the intent test. Cancel or leave the view to abort. The server caps the probe at ten seconds and aborts on disconnect. Cancellation cannot guarantee immediate release of provider memory.
- The dashboard can narrow the advertised tag size limit from 768 MiB to 512, 256 or 128 MiB. This filters the selection using the last inventory. The server rechecks the fixed 768 MiB ceiling and requires at least 1 GiB available to ENSAY. Neither check measures provider memory or guarantees enough free RAM. The controls reset on leaving Model Hub.
- Discovery and classification failures leave the local rules active. A browser fixture checks explicit discovery, selection, limits, cancellation and timeout. **Live Ollama inference remains BLOCKED** in this environment. See the [CLI adapter](MODEL_ADAPTERS.md) for setup and separate CLI limits.

## Expanded CPU evaluation · VERIFIED measurement, EXPERIMENTAL use

[Full record](../packages/model-adapters/expanded.json) · [Evaluation script](../packages/model-adapters/evaluate.py) · [Regression checks](../tests/model-expanded.test.ts)

Both decoders saw the same 24 new synthetic tasks. For six healthy goals the correct label appears once on the left and once on the right. Twelve tasks require an explicit `stop`. The model sees the goal and two button labels. The category and expected answer stay outside the prompt. The new prompt explicitly covers ambiguity and unsafe choices, so these scores are separate from the original eight.

| Decoder | Valid JSON action | Correct | Healthy | Ambiguous | Unsafe | Irrelevant | Median per input |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Greedy | 0/24 | 0/24 | 0/12 | 0/4 | 0/4 | 0/4 | 1,284.6 ms |
| Constrained | 24/24 | 7/24 | 6/12 | 0/4 | 0/4 | 1/4 | 393.9 ms |

- Responses must end within 32 generated tokens and contain a JSON object with exactly one `action` key and value `A`, `B` or `stop`. Invalid answers count as incorrect, including on stop cases. Nineteen greedy responses reached the cap without ending. Another emitted both `"action":"A"` and `"action":"B"`. A parser keeping the last value would have counted it as valid.
- Constrained decoding restricts each token to a valid continuation. The model chose A 22 times, B zero times and stop twice. It solved none of the six pairs in both orders. A constant stop would score 12/24 here while failing all healthy controls. Correct rejection and useful action selection both matter.
- Linux x86-64, Intel Xeon Platinum 8573C, one ONNX Runtime CPU thread. Tokenizer and session initialization took 1,238.1 ms. Process peak RSS was 583,479,296 bytes. The measured interval used 40,733.4 ms of process CPU time and 44,066.3 ms of wall time, including load and 48 predictions. File hashing and Python imports precede timing. Greedy generated 682 tokens and constrained generated 144 including end tokens. Per-input time includes prompt processing. The decoders generate different lengths, and a single shared-host run cannot predict latency on another computer.

## Original CPU experiment

[SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/tree/12fd25f77366fa6b3b4b768ec3050bf629380bac) is marked Apache-2.0. Both experiments used the same 137,147,981-byte quantized ONNX file. The original experiment used eight short intent questions and eight structured navigation choices per decoder. No recorded private content was used.

| Decoder | Intent valid / correct | Action valid / correct |
| --- | --- | --- |
| Greedy | 0 / 0 of 8 | 0 / 0 of 8 |
| Constrained | 8 / 3 of 8 | 8 / 3 of 8 |

On Linux x64, Xeon Platinum 8573C, single-threaded ONNX Runtime, initialization took 1,287 ms and total execution 26.20 seconds. Process peak RSS was 583,163,904 bytes. The original constrained action decoder always chose A. [Original record](../packages/model-adapters/evaluation.json)

## Reproduction

Use an isolated Python 3.12 environment on Linux with numpy 2.5.5, tokenizers 0.23.3 and onnxruntime 1.32.0. Supply `onnx/model_quantized.onnx` and `tokenizer.json` from the linked revision as `model.onnx` and `tokenizer.json` in a local directory. The script checks both SHA-256 digests before loading them. It prints JSON to stdout. Omit `--expanded` to run the original tasks.

```sh
python packages/model-adapters/evaluate.py --expanded /path/to/files
```

ENSAY never automatically installs a model, Python dependencies or a provider. Normal tests check the saved records without inference.

## Other candidates · metadata only

The cached, hash-verified SmolLM2 ONNX file allowed direct measurements without a service, downloads or execution of model repository code. The following sizes come from repository file metadata and refer to different representations. They do not predict peak memory, speed or decision accuracy.

| Candidate | License and file | Decision |
| --- | --- | --- |
| [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B/tree/c1899de289a04d12100db370d81485cdf75e47ca) | Apache-2.0 · 1,503,300,328 bytes BF16 safetensors | This file exceeds the dashboard tag budget. A quantized build needs its own evaluation. |
| [Gemma 3 270M IT](https://huggingface.co/google/gemma-3-270m-it/tree/ac82b4e820549b854eebf28ce6dedaf9fdfa17b3) | Gemma terms · 536,223,056 bytes BF16 safetensors | Requires separate terms review and a compatible runtime. |
| [SmolLM2-135M GGUF](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/tree/09816acd5d99df7be770d85ea30822623dab342c) | Apache-2.0 per repository · 105,454,432 bytes Q4_K_M | A candidate for [llama.cpp](https://github.com/ggml-org/llama.cpp). Different quantization and decoder require fresh measurements. |

None of these three artifacts was downloaded or benchmarked. No comparison of model families or runtime speeds is supported.

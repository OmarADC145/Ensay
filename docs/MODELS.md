# Local inference experiment

The dashboard's Model Hub discovers local Ollama tags only after an explicit action and probes a fixed intent question. It uses numeric loopback and limits tag size to 768 MiB. A tag size is not a memory guarantee. Do not run untrusted model services. Live Ollama inference remains BLOCKED in the test environment. Its API adapter has fixture tests.

## Separate CPU experiment · VERIFIED measurement, EXPERIMENTAL use

[SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/tree/12fd25f77366fa6b3b4b768ec3050bf629380bac) is marked Apache-2.0. The quantized ONNX file used 137,147,981 bytes. The evaluated inputs were eight short intent questions and eight structured navigation choices under each decoder. No recorded private content was used. The evaluation does not drive a live browser.

| Decoder | Intent valid / correct | Action valid / correct |
| --- | --- | --- |
| Greedy | 0 / 0 of 8 | 0 / 0 of 8 |
| Constrained | 8 / 3 of 8 | 8 / 3 of 8 |

On Linux x64, Xeon Platinum 8573C, single-threaded ONNX Runtime, initialization took 1,287 ms and total execution 26.20 seconds. Process peak RSS was 583,163,904 bytes. The constrained action decoder repeatedly chose A. Formatting success does not establish useful decision quality. Keep browser actions and verification under deterministic control. These prompts and measurements cannot rank model families.

[Evaluation code](../packages/model-adapters/evaluate.py) · [Inputs, outputs, revisions, hashes and environment](../packages/model-adapters/evaluation.json). To reproduce on Linux, create an isolated Python 3.12 environment with numpy 2.5.5, tokenizers 0.23.3 and onnxruntime 1.32.0. Obtain the exact matching onnx/model_quantized.onnx and tokenizer from the linked revision, name them model.onnx and tokenizer.json and run `python packages/model-adapters/evaluate.py /path/to/files`. Both digests are checked. No download runs during installation.

[Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) is a larger Apache-2.0 candidate. [Gemma 3 270M](https://huggingface.co/google/gemma-3-270m-it) has separate Gemma terms. Neither was installed or benchmarked. ONNX Runtime and tokenizers are evaluation-only tools. No weights or extra Python dependencies ship with the app.

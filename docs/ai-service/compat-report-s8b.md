# S8b compatibility report (G-D9, 2026-12-18)

Scope: the separate environments approved under G-D9 / G-DEP-TRAIN / G-DEP-INF (owner, 2026-12-18; `docs/plans/S8.md` §10 seventh record). Versions were read from PyPI with `pip index versions` on 2026-12-18, resolved with `pip install --dry-run` and then installed. **None of these packages enters `apps/ai-service/requirements.lock`** (the service lock); `FasterWhisperTranscriber` / `OnnxIncidentExtractor` will add their inference pins later, in B7/B8 service work.

## 1. Environments

| Environment | Where | Python | Lock / pins | Purpose |
|---|---|---|---|---|
| Service (unchanged) | `apps/ai-service/.venv` | 3.13.17 | `requirements.lock`, `requirements-dev.lock` | Service, tests, gates; no ML package |
| **speech-bench** | `%USERPROFILE%\istigaba-ai-data\venvs\speech-bench` (outside git) | 3.13 | `apps/ai-service/eval/speech/requirements-bench.lock` (pip-compile, hashes) | Whisper benchmark (B8), local RTX 4050 only |
| **train-local** | `%USERPROFILE%\istigaba-ai-data\venvs\train-local` (outside git) | 3.13 | torch 2.16.0 CPU + `apps/ai-service/training/requirements-train.in` | Local smoke run, resume check, ONNX export parity |
| **Colab training** | Google Colab GPU runtime | Colab's (2026.01 runtime listed Python 3.12.12, PyTorch 2.9.0 [web]; the current runtime is logged in every run manifest) | Colab's preinstalled CUDA torch + `transformers==5.27.1 onnx==1.23.2 onnxruntime==1.32.0` | Real fine-tuning (B6) |

## 2. Pins and findings

| Package | Pin | Finding |
|---|---|---|
| faster-whisper | 1.2.1 | Current release. Model map `large-v3-turbo` now resolves to `dropbox-dash/faster-whisper-large-v3-turbo` (the former `mobiuslabsgmbh` repo redirects there) |
| ctranslate2 | 4.9.4 | Windows cp313 wheel; CUDA 12 build; `get_cuda_device_count() = 1`; compute types on the RTX 4050 include float16, int8_float16, int8, bfloat16 |
| nvidia-cublas-cu12 / nvidia-cudnn-cu12 / nvidia-cuda-nvrtc-cu12 | 12.9.2.10 / 9.29.0.40 / 12.9.86 | Windows wheels exist; DLLs in `site-packages/nvidia/*/bin` must be added with `os.add_dll_directory` (done in `bench.add_cuda_dll_dirs`). cuDNN ≈ 1.1 GB on disk |
| **av (PyAV)** | **16.1.0** (not 19.1.0) | **Incompatibility found:** PyAV 19.1.0 removed `av.open(metadata_errors=…)`, which faster-whisper 1.2.1 still passes → `TypeError` on every transcription. 16.1.0 works (GPU smoke test on synthetic audio passed) |
| jiwer | 4.0.0 | Installed for cross-checks only; the reported WER/CER come from the pure-Python `eval/speech/wer.py` with the approved M-WER normalization |
| pyarrow / soundfile / huggingface-hub | 26.0.1 / 0.14.0 / 2.8.0 | SYRA Parquet metadata and audio; synthetic non-speech clips |
| torch | 2.16.0 (local CPU) | Local smoke and export only; Colab uses its own CUDA build (version logged) |
| transformers / onnx / onnxruntime / numpy | 5.27.1 / 1.23.2 / 1.32.0 / 2.5.5 | Training, ONNX export (opset 18, TorchScript exporter `dynamo=False`) and parity check |

`pip check` passes in every environment; `pip-audit` on the benchmark lock: no known vulnerabilities.

## 3. Licenses verified before download (G-DL condition, M-LIC)

| Item | Revision | License | Use allowed here | Production |
|---|---|---|---|---|
| faster-whisper large-v3-turbo | `0a363e9161cb…` | MIT | Yes | Yes |
| faster-whisper large-v3 | `edaa852ec7e1…` | MIT | Yes | Yes |
| faster-whisper medium | `08e178d48790…` | MIT | Yes | Yes |
| SYRA dataset | `caefe540a784…` | SYRA Research Dataset License v1.0 — **accepted by the owner on 2026-12-18** for academic evaluation; no re-upload, mirror or redistribution; attribution required | Evaluation and benchmarking, local only | n/a (no model trained on it) |
| CAMeLBERT-Mix / CAMeLBERT-DA | `9be352797bdf…` / `231698eab9eb…` | Apache-2.0 | Yes | Yes |
| MARBERTv2 | `fe88db9db8cc…` | No license file; README: "exclusively for research", commercial use by permission | Research evaluation only | **No** without permission (U-2) |
| XLM-R base | `e73636d4f797…` | MIT | Yes | Yes |
| AraBERT v0.2-Twitter / v0.2-base | — | **No license** on card, API, model README or GitHub (LICENSE → 404): all rights reserved by default | **Not downloaded; excluded** | No |

## 4. Sources

- PyPI version listings via `pip index versions` (2026-12-18).
- Colab past runtime versions: https://research.google.com/colaboratory/runtime-version-faq.html ; release notes: https://developers.google.com/colab/release-notes
- faster-whisper GPU requirements (cuBLAS for CUDA 12, cuDNN 9): https://github.com/SYSTRAN/faster-whisper
- Hugging Face model and dataset APIs and cards for each item in §3 (read 2026-12-18); MARBERT README: https://github.com/UBC-NLP/marbert ; SYRA LICENSE and card: https://huggingface.co/datasets/Overtech/syrian-arabic-speech-dataset

## 2026-12-20 service inference environment

B7/B8 use a separate Python 3.13 venv in `AI_DATA_DIR/venvs/inference`. Install from `apps/ai-service` with `python -m pip install --require-hashes -r requirements.lock -r requirements-inference.lock`. The overlay is compiled from `requirements-inference.in` against the service lock. Windows install and pip check passed. Verified local CUDA large-v3 on one second of synthetic silence and ONNX Runtime with the existing CPU fixture export. The benchmark lock was regenerated to match the tested PyAV 16.1.0 pin. The base service and CI locks are unchanged.

The optional STT adapter loads `stt/faster-whisper-large-v3@edaa852ec7e1` once, after SHA-256 checks. `AI_STT_DEVICE` defaults to the benchmark choice cuda (float16). The cpu option is int8 and auto selects by CUDA availability. CPU missed the 18 s diagnostic budget. No production flags changed.

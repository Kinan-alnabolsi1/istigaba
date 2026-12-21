# S8b training (Colab GPU) — runbook

> **Historical S8 runbook.** Training, selection, export and the single [GP-7 run](../../../docs/ai-service/gp7-results.md) are complete. Keep Attempt 2 permanently frozen. Do not repeat these steps or open restricted data. For a local demonstration use the [launcher instructions](../../../docs/ai-service/s8-expo-demo.md).

Code only. Data, weights and checkpoints never enter git (root `CLAUDE.md` §8; `docs/plans/S8b-synth.md` §6, §14.6). Plan: `docs/plans/S8b-colab-whisper.md`.

| File | Role |
|---|---|
| `train.py` | Multi-task fine-tuning (type 13, severity 4, location BIO), resumable checkpoints, best-on-dev (type macro-F1) |
| `export.py` | Best checkpoint → ONNX (opset 18) + PyTorch/ONNX Runtime parity + manifest with SHA-256 |
| `checkpoints.py`, `manifest.py`, `labels.py`, `fixture.py` | Resume selection, run manifest, label vocabularies and span alignment, synthetic smoke fixture |
| `upload_guard.py` | Run locally before every Drive upload; refuses anything but train/dev `kept.jsonl` and configs |
| `smoke.py` | Local CPU smoke run: interruption → resume → identical weights → export parity |
| `build_notebook.py` → `notebooks/colab_train.ipynb` | Generated Colab notebook (embeds the files above); a test keeps it in sync |
| `requirements-train.in` | Pins (training environment, G-D9) |

## Encoder candidates (M-LIC checked 2026-12-18)

CAMeLBERT-Mix and CAMeLBERT-DA (Apache-2.0), MARBERTv2 (research only, not production-eligible without the authors' permission), XLM-R base (MIT). CAMeLBERT and MARBERTv2 publish legacy pickle weights on `main`; the pinned revisions are the official Hugging Face SFconvertbot safetensors conversions (same weights), loaded with `use_safetensors=True`, so no pickle from the internet is ever unpickled. AraBERT is excluded (no license found).

## Owner steps on Colab (account actions)

1. Open https://colab.research.google.com, **File → Upload notebook** → `apps/ai-service/training/notebooks/colab_train.ipynb`; **Runtime → Change runtime type → GPU**.
2. **Smoke test (no data upload):** keep `MODE = "smoke"`, run all cells and approve the Drive mount. Expected: the first training cell stops at step 12, the second prints `resumed_from: 10` and finishes at 30, and the export cell prints `"passed": true`. Everything lands in `MyDrive/istigaba-s8b/` (configs, `runs/smoke-<candidate>/`).
3. **Real training (after B3 has frozen train and dev):**
   - Locally: `python -m training.upload_guard "%USERPROFILE%\istigaba-ai-data\syr-synth-v1" train/kept.jsonl dev/kept.jsonl` must pass; it prints the SHA-256 of each file.
   - Upload only those two files to `MyDrive/istigaba-s8b/data/train/kept.jsonl` and `.../data/dev/kept.jsonl`. **Never** the test split, the supplementary examples, speech data, `.env` or tokens.
   - Set `MODE = "train"` and `CANDIDATE`, run all cells except the smoke-only one; after a disconnect, re-run the training cell and it resumes from Drive. Repeat per candidate.
4. Bring each `runs/<run_id>/export/` and `manifest-<run_id>.json` back to `%USERPROFILE%\istigaba-models\nlp\` for the dev comparison (G-D2) and later the local, frozen test run (GP-7). The test split is never evaluated on Colab.

The notebook requires a hosted GPU and saves `runs/smoke-camelbert-mix/smoke-proof.json` only after checking the interruption, resume, and 65-row parity. Start with CAMeLBERT-Mix. For real runs the loader checks both frozen byte hashes, records maximum token counts, chooses 128 or 256 tokens and stops on overflow. Checkpoints bind to the exact config and data. The new weights-only resume format requires a fresh run directory for any older pickle-based smoke experiments. Do not remove old results.

An export is an evaluation artifact. Before a service bundle can be loaded, compare the pinned candidates on dev, verify export hashes and parity, then record the selected aggregation, temperatures and thresholds from dev. The shared-encoder adapter supports `mean_logits` as one candidate. It reads `calibration.json` with `aggregation`, `max_len`, `type_temperature` and `severity_temperature`, plus `model.onnx`, `labels.json` and `tokenizer/tokenizer.json`. Include these paths and hashes in the service registry manifest, with `source.repo`, `source.revision`, `name`, `version`, `dataset_version` of `syr-synth-v1` and both `thresholds`. Use `AI_MODELS_DIR/nlp/istigaba-incident@<AI_MODEL_VERSION>`. Never substitute the smoke model or a research-only model. Keep both service flags off until authorized.

## Local dev bundle

The four cloud runs are complete. See `docs/plans/S8b-colab-whisper.md` §9 for dev metrics and the critical severity limitation. The live notebook has an extra aggregate comparison cell after export. Avoid rerunning completed jobs or overwriting exports.

To reproduce the Mix dev bundle in a fresh external models directory, use the inference environment from `apps/ai-service`. Set `RUN` to the local copy of `s8b-camelbert-mix-v1`, including its export folder and run manifest. The final argument is a new output root.

```bash
python -m eval.dev "$RUN/export" "$RUN/manifest-s8b-camelbert-mix-v1.json" \
    "$AI_DATA_DIR/syr-synth-v1" "$OUTPUT_MODELS_DIR"
```

This checks the revision, split hashes, step counts, selected checkpoint, parity and export hashes before loading ONNX. It reads only the frozen dev file for calibration and writes aggregate curves to `dev.json`. It refuses to overwrite an existing dev bundle. No model training, restricted evaluation or service activation occurs.

The baseline omits `thresholds.critical`. The separate `s8b-camelbert-mix-v1-critical-dev` version uses the same files and sets this optional manifest value to 0.20. A high suggestion that clears 0.50 can change to critical only when the type clears 0.45, critical outranks low and medium and its own calibrated probability reaches 0.20. Abstentions stay unchanged. See the two dev attempts in S8b-colab-whisper §9 before any freeze decision.

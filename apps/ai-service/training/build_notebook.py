"""Build ``training/notebooks/colab_train.ipynb`` from the training sources (deterministic).

The notebook embeds the training package with ``%%writefile`` cells, so Colab needs no git
clone and no token. Re-run after any change to the training code:
``python -m training.build_notebook``.
"""

from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
EMBEDDED = [
    "__init__.py",
    "fixture.py",
    "labels.py",
    "checkpoints.py",
    "manifest.py",
    "upload_guard.py",
    "train.py",
    "export.py",
]
COLAB_PINS = "transformers==5.27.1 onnx==1.23.2 onnxruntime==1.32.0"
CANDIDATES = [
    # (short name, HF repo, pinned revision with safetensors weights, license); M-LIC verified
    # 2026-12-18. CAMeLBERT and MARBERTv2 ship legacy pickle weights on main, so the pinned
    # revision is the official SFconvertbot safetensors PR (same weights; never unpickled).
    # AraBERT is excluded (no license found).
    (
        "camelbert-mix",
        "CAMeL-Lab/bert-base-arabic-camelbert-mix",
        "c0404c182edd81ebeda5340198fd0202fd308d57",
        "apache-2.0",
    ),
    (
        "camelbert-da",
        "CAMeL-Lab/bert-base-arabic-camelbert-da",
        "2c78fb2a77a4f5ce4421ad84b9a2300b613a24e3",
        "apache-2.0",
    ),
    ("marbertv2", "UBC-NLP/MARBERTv2", "6f218da63c9249f14dedc87cde07fdb374bf7094", "research-only"),
    ("xlmr-base", "FacebookAI/xlm-roberta-base", "e73636d4f797dec63c3081bb6ed5c7b0bb3f2089", "mit"),
]


def md(text: str) -> dict[str, object]:
    return {"cell_type": "markdown", "metadata": {}, "source": text.strip().splitlines(True)}


def code(text: str) -> dict[str, object]:
    return {
        "cell_type": "code",
        "metadata": {},
        "execution_count": None,
        "outputs": [],
        "source": text.strip().splitlines(True),
    }


def build() -> dict[str, object]:
    cells = [
        md("""
# Istigaba S8b — encoder fine-tuning on Colab (generated; do not edit by hand)

**Rules (S8b-synth §6, §14.6):** Drive holds only `data/train/kept.jsonl`, `data/dev/kept.jsonl`,
`configs/`, checkpoints and run manifests. **Never** the test split, the supplementary
examples, speech data, Istigaba production data, secrets, tokens or `.env` files. Test
evaluation never runs here (GP-7). Runs are interruption-safe: re-run the training cell after a
disconnect and it resumes from the newest complete checkpoint on Drive.

Set `MODE = "smoke"` for the synthetic-fixture smoke test (no data upload needed), or
`MODE = "train"` once the train/dev files are on Drive (upload them only after the local upload
guard: `python -m training.upload_guard`).
"""),
        code("""
MODE = "smoke"            # "smoke" or "train"
CANDIDATE = "camelbert-mix"  # camelbert-mix | camelbert-da | marbertv2 | xlmr-base
DRIVE_ROOT = "/content/drive/MyDrive/istigaba-s8b"
"""),
        code("""
import pathlib, subprocess, sys, torch
if MODE not in ("smoke", "train") or not torch.cuda.is_available():
    raise RuntimeError("Choose smoke or train and a hosted Colab GPU")
from google.colab import drive
drive.mount("/content/drive")
pathlib.Path("/content/training").mkdir(exist_ok=True)
!nvidia-smi --query-gpu=name,memory.total --format=csv
"""),
        code(f"""subprocess.run([sys.executable, "-m", "pip", "install", "-q",
                *"{COLAB_PINS}".split()], check=True)"""),
    ]
    for name in EMBEDDED:
        source = (HERE / name).read_text(encoding="utf-8")
        cells.append(code(f"%%writefile /content/training/{name}\n{source}"))
    candidates = json.dumps(
        {c[0]: {"repo": c[1], "revision": c[2], "license": c[3]} for c in CANDIDATES}, indent=1
    )
    cells += [
        code(f"""
import json
sys.path.insert(0, "/content")
CANDIDATES = {candidates}
root = pathlib.Path(DRIVE_ROOT)
from training.manifest import check_smoke, validate_training_inputs
data = root / "data"
if data.exists():
    allowed = {{"train/kept.jsonl", "dev/kept.jsonl"}}
    if any(p.is_file() and p.relative_to(data).as_posix() not in allowed
           for p in data.rglob("*")):
        raise ValueError("Unexpected files in the Drive data folder")
def run_module(name, *args):
    subprocess.run([sys.executable, "-m", "training." + name, *args],
                   cwd="/content", check=True)
"""),
        code("""
from training.fixture import make_fixture
if MODE == "smoke":
    fx = pathlib.Path("/content/fixture"); fx.mkdir(exist_ok=True)
    for split, seed, n in (("train", 1, 260), ("dev", 2, 65)):
        with open(fx / f"{split}.jsonl", "w", encoding="utf-8") as f:
            for row in make_fixture(n=n, seed=seed):
                f.write(json.dumps(row, ensure_ascii=False) + "\\n")
    train_file, dev_file = fx / "train.jsonl", fx / "dev.jsonl"
    run_id = f"smoke-{CANDIDATE}"
    extra = {"max_steps": 30, "save_every": 10, "eval_every": 10, "batch_size": 16,
             "max_len": 32}
elif MODE == "train":
    evidence = json.loads((root / "runs/smoke-camelbert-mix/smoke-proof.json").read_text())
    check_smoke(evidence["partial"], evidence["done"], evidence["parity"])
    train_file, dev_file = data / "train" / "kept.jsonl", data / "dev" / "kept.jsonl"
    validate_training_inputs(train_file, dev_file, colab=True, cuda=torch.cuda.is_available())
    run_id = f"s8b-{CANDIDATE}-v1"
    extra = {"max_len": 0}
    if CANDIDATE == "xlmr-base":
        extra.update(batch_size=16, grad_accum=2)
else:
    raise ValueError("Unknown mode")
cfg = {"run_id": run_id, "model_name_or_path": CANDIDATES[CANDIDATE]["repo"],
       "model_revision": CANDIDATES[CANDIDATE]["revision"],
       "train_file": str(train_file), "dev_file": str(dev_file),
       "out_dir": str(root / "runs" / run_id), **extra}
(root / "configs").mkdir(parents=True, exist_ok=True)
cfg_path = root / "configs" / f"{run_id}.json"
cfg_path.write_text(json.dumps(cfg, indent=2))
print(cfg)
out = pathlib.Path(cfg["out_dir"])
partial_file = out / f"manifest-{run_id}-partial.json"
done_file = out / f"manifest-{run_id}.json"
"""),
        md("""
**Smoke test of interruption and resume:** the next cell stops after 12 steps (simulating a
disconnect after the step-10 checkpoint); the cell after it resumes and finishes. In `train`
mode, skip the first cell and just (re-)run the second one until it reports `finished_step`.
"""),
        code("""
if MODE == "smoke" and not partial_file.exists():
    run_module("train", cfg_path, "--stop-after-steps", "12")
"""),
        code("""
if not done_file.exists():
    run_module("train", cfg_path)
"""),
        code("""
done = json.loads(done_file.read_text())
if done["finished_step"] != done["total_steps"]:
    raise RuntimeError("Training is incomplete")
run_module("export", out, cfg["dev_file"])
export = json.loads((out / "export" / "manifest.json").read_text())
parity = export["parity"]
if not parity["passed"] or parity["rows"] != done["dev_rows"]:
    raise RuntimeError("ONNX parity failed")
if MODE == "smoke":
    partial = json.loads(partial_file.read_text())
    check_smoke(partial, done, parity)
    (out / "smoke-proof.json").write_text(json.dumps(
        {"partial": partial, "done": done, "parity": parity}, indent=2))
print({"run": run_id, "device": done["device"], "resumed_from": done["resumed_from"],
       "finished_step": done["finished_step"], "parity": parity, "dev": export["dev_metrics"]})
"""),
    ]
    return {
        "cells": cells,
        "metadata": {
            "accelerator": "GPU",
            "colab": {"provenance": []},
            "kernelspec": {"display_name": "Python 3", "name": "python3"},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def main() -> None:
    target = HERE / "notebooks" / "colab_train.ipynb"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

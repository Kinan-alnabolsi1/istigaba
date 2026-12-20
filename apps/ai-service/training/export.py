"""Export the best dev checkpoint to ONNX and check parity with PyTorch (S8b B7 preparation).

Usage: ``python -m training.export <out_dir> <dev_or_fixture.jsonl> [--target <dir>]``

Writes ``model.onnx``, the tokenizer, ``labels.json`` and ``manifest.json`` (SHA-256 per file,
dev metrics, parity results) to ``<target>`` (default ``<out_dir>/export``). Parity: max absolute
logit difference per head and argmax agreement on the given rows (dev or the smoke fixture, never
the test split). The service-side ``OnnxIncidentExtractor`` is a later B7 step.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from pathlib import Path
from typing import Any

import numpy as np
import torch
from transformers import AutoConfig, AutoModel, AutoTokenizer

from training.train import MultiTaskModel, read_rows

PARITY_ATOL = 1e-3
OPSET = 18


def load_best(best: Path) -> tuple[MultiTaskModel, Any]:
    config = AutoConfig.from_pretrained(best / "encoder_config")
    model = MultiTaskModel(AutoModel.from_config(config))
    model.load_state_dict(torch.load(best / "model.pt", map_location="cpu", weights_only=True))
    model.eval()
    return model, AutoTokenizer.from_pretrained(best / "tokenizer")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def export(out_dir: Path, rows_file: Path, target: Path) -> dict[str, Any]:
    import onnxruntime as ort

    best = out_dir / "best"
    model, tokenizer = load_best(best)
    shutil.rmtree(target, ignore_errors=True)
    target.mkdir(parents=True)
    sample = tokenizer(["نص للتصدير"], return_tensors="pt")
    onnx_path = target / "model.onnx"
    torch.onnx.export(
        model,
        (sample["input_ids"], sample["attention_mask"]),
        str(onnx_path),
        input_names=["input_ids", "attention_mask"],
        output_names=["type_logits", "severity_logits", "span_logits"],
        dynamic_axes={
            "input_ids": {0: "batch", 1: "seq"},
            "attention_mask": {0: "batch", 1: "seq"},
            "type_logits": {0: "batch"},
            "severity_logits": {0: "batch"},
            "span_logits": {0: "batch", 1: "seq"},
        },
        opset_version=OPSET,
        dynamo=False,
    )
    tokenizer.save_pretrained(target / "tokenizer")
    shutil.copy(best / "labels.json", target / "labels.json")

    rows = read_rows(rows_file)
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    max_diff = {"type": 0.0, "severity": 0.0, "span": 0.0}
    agree = {"type": 0, "severity": 0, "span_tokens": 0}
    total_tokens = 0
    for row in rows:
        enc = tokenizer([row["text"]], return_tensors="pt")
        with torch.no_grad():
            ref = [t.numpy() for t in model(enc["input_ids"], enc["attention_mask"])]
        got = session.run(
            None,
            {
                "input_ids": enc["input_ids"].numpy().astype(np.int64),
                "attention_mask": enc["attention_mask"].numpy().astype(np.int64),
            },
        )
        for name, r, g in zip(("type", "severity", "span"), ref, got, strict=True):
            max_diff[name] = max(max_diff[name], float(np.abs(r - g).max()))
        agree["type"] += int(ref[0].argmax() == got[0].argmax())
        agree["severity"] += int(ref[1].argmax() == got[1].argmax())
        agree["span_tokens"] += int((ref[2].argmax(-1) == got[2].argmax(-1)).sum())
        total_tokens += int(ref[2].shape[1])
    parity = {
        "rows": len(rows),
        "max_abs_diff": max_diff,
        "type_argmax_agreement": agree["type"] / len(rows),
        "severity_argmax_agreement": agree["severity"] / len(rows),
        "span_token_agreement": agree["span_tokens"] / total_tokens,
        "atol": PARITY_ATOL,
    }
    parity["passed"] = all(v <= PARITY_ATOL for v in max_diff.values()) and (
        parity["type_argmax_agreement"] == 1.0
    )
    best_info = json.loads((best / "best.json").read_text(encoding="utf-8"))
    files = {
        p.relative_to(target).as_posix(): sha256(p)
        for p in sorted(target.rglob("*"))
        if p.is_file()
    }
    manifest = {
        "format": "onnx",
        "opset": OPSET,
        "source_model": best_info["config"]["model_name_or_path"],
        "run_id": best_info["config"]["run_id"],
        "best_step": best_info["step"],
        "dev_metrics": best_info["dev_metrics"],
        "parity": parity,
        "sha256": files,
        "thresholds": None,  # C6: tuned on dev later (B6), never on test
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("out_dir")
    parser.add_argument("rows")
    parser.add_argument("--target", default="")
    args = parser.parse_args()
    out_dir = Path(args.out_dir)
    result = export(out_dir, Path(args.rows), Path(args.target or out_dir / "export"))
    print(json.dumps(result["parity"]))  # noqa: T201 - numbers only


if __name__ == "__main__":
    main()

"""Local smoke run of the training scaffold (train-local venv, CPU): interruption, resume, export.

Usage: ``python -m training.smoke <encoder_dir_or_repo> <work_dir>``

1. Writes the synthetic fixture (train 260 / dev 65 rows; never real data).
2. Run A: uninterrupted, 30 steps.
3. Run B: same config, stopped after 12 steps (checkpoint at step 10), then resumed to 30.
4. Checks: B resumed from step 10, finished at 30, and its final weights equal A's (CPU,
   deterministic); exports B's best checkpoint to ONNX and checks parity on the fixture dev rows.
Writes ``smoke-report.json`` (numbers only).
"""

from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path
from typing import Any

import torch

from training.checkpoints import newest_complete_checkpoint
from training.export import export
from training.fixture import make_fixture
from training.train import TrainConfig, train


def write_fixture(path: Path, n: int, seed: int) -> None:
    with path.open("w", encoding="utf-8") as handle:
        for row in make_fixture(n=n, seed=seed):
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")


def config(encoder: str, work: Path, run_id: str) -> TrainConfig:
    return TrainConfig(
        run_id=run_id,
        model_name_or_path=encoder,
        train_file=str(work / "train.jsonl"),
        dev_file=str(work / "dev.jsonl"),
        out_dir=str(work / run_id),
        max_len=32,
        batch_size=16,
        max_steps=30,
        save_every=10,
        eval_every=10,
        fp16=False,
    )


def final_weights(out_dir: Path) -> dict[str, Any]:
    latest = newest_complete_checkpoint(out_dir / "checkpoints")
    if latest is None:
        raise SystemExit(f"no complete checkpoint in {out_dir}")
    state = torch.load(latest / "state.pt", map_location="cpu", weights_only=False)
    return dict(state["model"])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("encoder")
    parser.add_argument("work_dir")
    args = parser.parse_args()
    work = Path(args.work_dir)
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    write_fixture(work / "train.jsonl", 260, 1)
    write_fixture(work / "dev.jsonl", 65, 2)

    run_a = train(config(args.encoder, work, "smoke-a"))
    partial = train(config(args.encoder, work, "smoke-b"), stop_after_steps=12)
    run_b = train(config(args.encoder, work, "smoke-b"))

    weights_a = final_weights(work / "smoke-a")
    weights_b = final_weights(work / "smoke-b")
    max_diff = max(
        float((weights_a[k].float() - weights_b[k].float()).abs().max()) for k in weights_a
    )
    exported = export(work / "smoke-b", work / "dev.jsonl", work / "smoke-b" / "export")
    report = {
        "run_a_finished": run_a["finished_step"],
        "run_b_stopped_at": partial["stopped_early_at"],
        "run_b_resumed_from": run_b["resumed_from"],
        "run_b_finished": run_b["finished_step"],
        "resume_weights_max_abs_diff_vs_uninterrupted": max_diff,
        "best_dev_metrics": exported["dev_metrics"],
        "export_parity": exported["parity"],
        "packages": run_b["packages"],
    }
    (work / "smoke-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))  # noqa: T201 - numbers only


if __name__ == "__main__":
    main()

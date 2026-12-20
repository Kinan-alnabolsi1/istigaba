"""Interruption-safe multi-task fine-tuning (S8b B5/B6; Colab GPU or local CPU smoke run).

One shared encoder with three heads: type (13), severity (4, ``insufficient`` ignored) and
location BIO tags (G-D1 may later choose task-specific encoders; the config allows one run per
candidate). Checkpoints go to ``<out_dir>/checkpoints/step-XXXXXXXX`` every ``save_every``
steps (written to ``.tmp`` and renamed; ``COMPLETE.json`` last); a rerun with the same config
resumes from the newest complete checkpoint, including the data order. The best dev checkpoint
(type macro-F1, G-D2) is kept in ``<out_dir>/best``. Dev only: the test split never reaches
this code (GP-7).

Usage: ``python -m training.train <config.json> [--stop-after-steps N]``
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import random
import shutil
import sys
import time
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import numpy as np
import torch
from torch import nn
from transformers import AutoModel, AutoTokenizer, get_linear_schedule_with_warmup

from training.checkpoints import (
    COMPLETE_MARKER,
    check_resume,
    checkpoint_name,
    newest_complete_checkpoint,
)
from training.labels import (
    IGNORE,
    SEVERITY_LABELS,
    SPAN_TAGS,
    TYPE_LABELS,
    bio_tags,
    char_span,
    decode_span,
    severity_id,
    type_id,
)
from training.manifest import build_run_manifest, validate_training_inputs


@dataclass
class TrainConfig:
    run_id: str
    model_name_or_path: str
    train_file: str
    dev_file: str
    out_dir: str
    max_len: int = 128
    batch_size: int = 32
    grad_accum: int = 1
    lr: float = 3e-5
    weight_decay: float = 0.01
    epochs: int = 4
    warmup_ratio: float = 0.06
    seed: int = 20261218
    save_every: int = 200
    eval_every: int = 200
    keep_last: int = 2
    fp16: bool = True
    max_steps: int = 0  # 0 = epochs decide
    model_revision: str | None = None  # pinned commit (safetensors conversion where needed)

    @classmethod
    def load(cls, path: Path) -> TrainConfig:
        return cls(**json.loads(path.read_text(encoding="utf-8")))


class MultiTaskModel(nn.Module):  # type: ignore[misc]
    def __init__(self, encoder: Any) -> None:
        super().__init__()
        self.encoder = encoder
        hidden = int(encoder.config.hidden_size)
        self.dropout = nn.Dropout(0.1)
        self.type_head = nn.Linear(hidden, len(TYPE_LABELS))
        self.severity_head = nn.Linear(hidden, len(SEVERITY_LABELS))
        self.span_head = nn.Linear(hidden, len(SPAN_TAGS))

    def forward(
        self, input_ids: torch.Tensor, attention_mask: torch.Tensor
    ) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        hidden = self.encoder(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state
        pooled = self.dropout(hidden[:, 0])
        tokens = self.dropout(hidden)
        return self.type_head(pooled), self.severity_head(pooled), self.span_head(tokens)


# --- data ------------------------------------------------------------------------------------


def read_rows(path: Path) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8") as handle:
        return [json.loads(line) for line in handle if line.strip()]


def encode(rows: Sequence[dict[str, Any]], tokenizer: Any, max_len: int) -> dict[str, Any]:
    enc = tokenizer(
        [r["text"] for r in rows],
        max_length=max_len,
        truncation=True,
        padding="max_length",
        return_offsets_mapping=True,
    )
    offsets = [[tuple(o) for o in row] for row in enc["offset_mapping"]]
    spans = [char_span(r["text"], r.get("location_span")) for r in rows]
    return {
        "input_ids": torch.tensor(enc["input_ids"]),
        "attention_mask": torch.tensor(enc["attention_mask"]),
        "type": torch.tensor([type_id(r["type"]) for r in rows]),
        "severity": torch.tensor([severity_id(r.get("severity"), r["type"]) for r in rows]),
        "span": torch.tensor([bio_tags(o, s) for o, s in zip(offsets, spans, strict=True)]),
        "offsets": offsets,
        "truncated": sum(len(tokenizer(r["text"])["input_ids"]) > max_len for r in rows),
    }


def macro_f1(gold: Sequence[int], pred: Sequence[int], n_classes: int) -> float:
    scores = []
    for c in range(n_classes):
        tp = sum(g == c and p == c for g, p in zip(gold, pred, strict=True))
        fp = sum(g != c and p == c for g, p in zip(gold, pred, strict=True))
        fn = sum(g == c and p != c for g, p in zip(gold, pred, strict=True))
        if tp + fp + fn:
            scores.append(2 * tp / (2 * tp + fp + fn))
    return sum(scores) / len(scores) if scores else 0.0


def evaluate(
    model: MultiTaskModel,
    data: dict[str, Any],
    rows: Sequence[dict[str, Any]],
    device: torch.device,
    batch_size: int,
) -> dict[str, float]:
    model.eval()
    grad_was = torch.is_grad_enabled()
    torch.set_grad_enabled(False)
    types, sevs, span_tags = [], [], []
    for start in range(0, len(rows), batch_size):
        ids = data["input_ids"][start : start + batch_size].to(device)
        mask = data["attention_mask"][start : start + batch_size].to(device)
        t, s, sp = model(ids, mask)
        types += t.argmax(-1).tolist()
        sevs += s.argmax(-1).tolist()
        span_tags += sp.argmax(-1).tolist()
    gold_type = data["type"].tolist()
    gold_sev = data["severity"].tolist()
    sev_pairs = [(g, p) for g, p in zip(gold_sev, sevs, strict=True) if g != IGNORE]
    span_ok = 0
    for row, offsets, tags in zip(rows, data["offsets"], span_tags, strict=True):
        predicted = decode_span(row["text"], offsets, tags)
        span_ok += predicted == (row.get("location_span") or None)
    model.train()
    torch.set_grad_enabled(grad_was)
    return {
        "type_accuracy": sum(g == p for g, p in zip(gold_type, types, strict=True)) / len(rows),
        "type_macro_f1": macro_f1(gold_type, types, len(TYPE_LABELS)),
        "severity_accuracy": (
            sum(g == p for g, p in sev_pairs) / len(sev_pairs) if sev_pairs else 0.0
        ),
        "span_exact": span_ok / len(rows),
    }


# --- checkpoints -----------------------------------------------------------------------------


def _rng_state() -> dict[str, Any]:
    algorithm, keys, pos, has_gauss, cached = np.random.get_state()
    state: dict[str, Any] = {
        "python": random.getstate(),
        "numpy": (algorithm, keys.tolist(), pos, has_gauss, cached),
        "torch": torch.get_rng_state(),
    }
    if torch.cuda.is_available():
        state["cuda"] = torch.cuda.get_rng_state_all()
    return state


def _set_rng_state(state: dict[str, Any]) -> None:
    random.setstate(state["python"])
    np.random.set_state(state["numpy"])
    torch.set_rng_state(state["torch"])
    if "cuda" in state and torch.cuda.is_available():
        torch.cuda.set_rng_state_all(state["cuda"])


def save_checkpoint(ckpt_dir: Path, step: int, payload: dict[str, Any], keep_last: int) -> None:
    final = ckpt_dir / checkpoint_name(step)
    tmp = ckpt_dir / f"{checkpoint_name(step)}.tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    torch.save(payload, tmp / "state.pt")
    (tmp / COMPLETE_MARKER).write_text(json.dumps({"step": step}), encoding="utf-8")
    shutil.rmtree(final, ignore_errors=True)
    tmp.rename(final)
    complete = sorted(p for p in ckpt_dir.glob("step-????????") if (p / COMPLETE_MARKER).exists())
    for old in complete[:-keep_last]:
        shutil.rmtree(old, ignore_errors=True)


def save_best(
    *,
    out_dir: Path,
    model: MultiTaskModel,
    tokenizer: Any,
    cfg: TrainConfig,
    metrics: dict[str, float],
    step: int,
) -> None:
    tmp = out_dir / "best.tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    torch.save(model.state_dict(), tmp / "model.pt")
    model.encoder.config.save_pretrained(tmp / "encoder_config")
    tokenizer.save_pretrained(tmp / "tokenizer")
    (tmp / "labels.json").write_text(
        json.dumps(
            {
                "type": list(TYPE_LABELS),
                "severity": list(SEVERITY_LABELS),
                "span": list(SPAN_TAGS),
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    (tmp / "best.json").write_text(
        json.dumps(
            {
                "step": step,
                "dev_metrics": metrics,
                "config": asdict(cfg),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    shutil.rmtree(out_dir / "best", ignore_errors=True)
    tmp.rename(out_dir / "best")


# --- loop ------------------------------------------------------------------------------------


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def package_versions() -> dict[str, str]:
    import transformers

    return {
        "python": sys.version.split()[0],
        "torch": torch.__version__,
        "transformers": transformers.__version__,
        "numpy": np.__version__,
    }


def checked_rows(cfg: TrainConfig) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    train_rows = read_rows(Path(cfg.train_file))
    dev_rows = read_rows(Path(cfg.dev_file))
    if cfg.run_id.startswith("smoke-") and 0 < cfg.max_steps <= 30:
        if any(row.get("split") != "fixture" for row in train_rows + dev_rows):
            raise ValueError("Smoke runs accept fixture data only")
    else:
        validate_training_inputs(
            Path(cfg.train_file),
            Path(cfg.dev_file),
            colab=sys.platform == "linux"
            and Path("/content/drive/MyDrive").is_dir()
            and importlib.util.find_spec("google.colab") is not None,
            cuda=torch.cuda.is_available(),
        )
    return train_rows, dev_rows


def train(cfg: TrainConfig, stop_after_steps: int = 0) -> dict[str, Any]:  # noqa: PLR0915
    train_rows, dev_rows = checked_rows(cfg)
    out_dir = Path(cfg.out_dir)
    ckpt_dir = out_dir / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    seed_everything(cfg.seed)

    tokenizer = AutoTokenizer.from_pretrained(cfg.model_name_or_path, revision=cfg.model_revision)
    model = MultiTaskModel(
        AutoModel.from_pretrained(
            cfg.model_name_or_path, revision=cfg.model_revision, use_safetensors=True
        )
    ).to(device)
    lengths = {
        split: max(len(tokenizer(row["text"])["input_ids"]) for row in rows)
        for split, rows in (("train", train_rows), ("dev", dev_rows))
    }
    cfg.max_len = cfg.max_len or (128 if max(lengths.values()) <= 128 else 256)
    if max(lengths.values()) > cfg.max_len:
        raise ValueError(f"Increase max_len before training. Longest inputs: {lengths}")
    train_data = encode(train_rows, tokenizer, cfg.max_len)
    dev_data = encode(dev_rows, tokenizer, cfg.max_len)

    batches_per_epoch = (len(train_rows) + cfg.batch_size - 1) // cfg.batch_size
    steps_per_epoch = (batches_per_epoch + cfg.grad_accum - 1) // cfg.grad_accum
    total_steps = cfg.max_steps or steps_per_epoch * cfg.epochs
    no_decay = ("bias", "LayerNorm.weight", "layer_norm")
    groups = [
        {
            "params": [p for n, p in model.named_parameters() if not any(k in n for k in no_decay)],
            "weight_decay": cfg.weight_decay,
        },
        {
            "params": [p for n, p in model.named_parameters() if any(k in n for k in no_decay)],
            "weight_decay": 0.0,
        },
    ]
    optimizer = torch.optim.AdamW(groups, lr=cfg.lr)
    scheduler = get_linear_schedule_with_warmup(
        optimizer, int(total_steps * cfg.warmup_ratio), total_steps
    )
    use_amp = cfg.fp16 and device.type == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)
    loss_ce = nn.CrossEntropyLoss(ignore_index=IGNORE)

    state: dict[str, Any] = {
        "step": 0,
        "epoch": 0,
        "batch_in_epoch": 0,
        "best": -1.0,
        "resumed_from": None,
        "history": [],
    }
    manifest = build_run_manifest(
        run_id=cfg.run_id,
        seed=cfg.seed,
        config=asdict(cfg),
        data_files={"train": Path(cfg.train_file), "dev": Path(cfg.dev_file)},
        packages=package_versions(),
        device=torch.cuda.get_device_name(0) if device.type == "cuda" else "cpu",
    )
    latest = newest_complete_checkpoint(ckpt_dir)
    if latest is not None:
        # Keep RNG states on CPU. load_state_dict moves model/optimizer buffers as needed.
        saved = torch.load(latest / "state.pt", map_location="cpu", weights_only=True)
        check_resume(saved, manifest)
        model.load_state_dict(saved["model"])
        optimizer.load_state_dict(saved["optimizer"])
        scheduler.load_state_dict(saved["scheduler"])
        scaler.load_state_dict(saved["scaler"])
        _set_rng_state(saved["rng"])
        state.update(saved["trainer"])
        state["resumed_from"] = saved["trainer"]["step"]
        del saved

    manifest.update(
        {
            "max_tokens": lengths,
            "total_steps": total_steps,
            "train_rows": len(train_rows),
            "dev_rows": len(dev_rows),
            "train_truncated": train_data["truncated"],
            "dev_truncated": dev_data["truncated"],
        }
    )

    model.train()
    started = time.time()
    steps_this_session = 0
    while state["step"] < total_steps:
        order = torch.randperm(
            len(train_rows), generator=torch.Generator().manual_seed(cfg.seed + state["epoch"])
        ).tolist()
        batches = [order[i : i + cfg.batch_size] for i in range(0, len(order), cfg.batch_size)]
        for b_index in range(state["batch_in_epoch"], len(batches)):
            idx = torch.tensor(batches[b_index])
            ids = train_data["input_ids"][idx].to(device)
            mask = train_data["attention_mask"][idx].to(device)
            with torch.autocast(device_type=device.type, enabled=use_amp):
                t, s, sp = model(ids, mask)
                gold_sev = train_data["severity"][idx].to(device)
                loss = loss_ce(t, train_data["type"][idx].to(device)) + loss_ce(
                    sp.reshape(-1, len(SPAN_TAGS)), train_data["span"][idx].to(device).reshape(-1)
                )
                if bool((gold_sev != IGNORE).any()):  # a batch can hold only no_type rows
                    loss = loss + loss_ce(s, gold_sev)
                loss = loss / cfg.grad_accum
            scaler.scale(loss).backward()
            state["batch_in_epoch"] = b_index + 1
            if (b_index + 1) % cfg.grad_accum and b_index + 1 != len(batches):
                continue
            scaler.unscale_(optimizer)
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(optimizer)
            scaler.update()
            scheduler.step()
            optimizer.zero_grad(set_to_none=True)
            state["step"] += 1
            steps_this_session += 1
            step = state["step"]
            epoch_end = b_index + 1 == len(batches) and not cfg.max_steps
            if step % cfg.eval_every == 0 or step == total_steps or epoch_end:
                metrics = evaluate(model, dev_data, dev_rows, device, cfg.batch_size * 2)
                state["history"].append({"step": step, **metrics, "loss": float(loss.detach())})
                if metrics["type_macro_f1"] > state["best"]:
                    state["best"] = metrics["type_macro_f1"]
                    save_best(
                        out_dir=out_dir,
                        model=model,
                        tokenizer=tokenizer,
                        cfg=cfg,
                        metrics=metrics,
                        step=step,
                    )
            if step % cfg.save_every == 0 or step == total_steps or epoch_end:
                save_checkpoint(
                    ckpt_dir,
                    step,
                    {
                        "config": manifest["config"],
                        "data": manifest["data"],
                        "model": model.state_dict(),
                        "optimizer": optimizer.state_dict(),
                        "scheduler": scheduler.state_dict(),
                        "scaler": scaler.state_dict(),
                        "rng": _rng_state(),
                        "trainer": dict(state),
                    },
                    cfg.keep_last,
                )
            if stop_after_steps and steps_this_session >= stop_after_steps:
                manifest.update({"stopped_early_at": step, "state": state})
                (out_dir / f"manifest-{cfg.run_id}-partial.json").write_text(
                    json.dumps(manifest, indent=2, default=str), encoding="utf-8"
                )
                return manifest
            if step >= total_steps:
                break
        else:
            state["epoch"] += 1
            state["batch_in_epoch"] = 0
            continue
        break
    manifest.update(
        {
            "finished_step": state["step"],
            "resumed_from": state["resumed_from"],
            "best_type_macro_f1": state["best"],
            "history": state["history"],
            "seconds_this_session": time.time() - started,
        }
    )
    (out_dir / f"manifest-{cfg.run_id}.json").write_text(
        json.dumps(manifest, indent=2, default=str), encoding="utf-8"
    )
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("config")
    parser.add_argument("--stop-after-steps", type=int, default=0)
    args = parser.parse_args()
    result = train(TrainConfig.load(Path(args.config)), args.stop_after_steps)
    print(  # noqa: T201
        json.dumps(
            {
                k: result.get(k)
                for k in (
                    "finished_step",
                    "stopped_early_at",
                    "resumed_from",
                    "best_type_macro_f1",
                )
            }
        )
    )


if __name__ == "__main__":
    main()

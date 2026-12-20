"""One run manifest per training run: seed, config, package versions, device and data hashes."""

from __future__ import annotations

import hashlib
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

FROZEN = {
    "train": "53a852ad016cd58dec7c01f9e87665101b5a6f8a13b3d94a4ce27d47b3881b5c",
    "dev": "4d157946ef8a8db6a4787b7337a8c284d93d24c802dfef6fe1052ffa6a6ce266",
}


def validate_training_inputs(
    train: Path, dev: Path, *, colab: bool, cuda: bool, expected: Mapping[str, str] = FROZEN
) -> None:
    if not colab or not cuda:
        raise ValueError("S8b training requires a hosted Colab GPU")
    for name, path in (("train", train), ("dev", dev)):
        if _sha256(path) != expected[name]:
            raise ValueError(f"Wrong frozen {name} split")


def check_smoke(
    partial: Mapping[str, Any], done: Mapping[str, Any], parity: Mapping[str, Any]
) -> None:
    if (
        partial.get("stopped_early_at") != 12
        or done.get("resumed_from") != 10
        or done.get("finished_step") != 30
        or parity.get("passed") is not True
        or parity.get("rows") != 65
    ):
        raise ValueError("Incomplete smoke run or failed parity")


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build_run_manifest(
    *,
    run_id: str,
    seed: int,
    config: Mapping[str, Any],
    data_files: Mapping[str, Path],
    packages: Mapping[str, str],
    device: str,
) -> dict[str, Any]:
    return {
        "run_id": run_id,
        "created_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "seed": seed,
        "config": dict(config),
        "packages": dict(packages),
        "device": device,
        "data": {
            name: {"file": path.name, "size": path.stat().st_size, "sha256": _sha256(path)}
            for name, path in data_files.items()
        },
    }

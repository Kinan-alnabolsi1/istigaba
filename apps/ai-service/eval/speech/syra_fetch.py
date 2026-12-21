"""SYRA access for the S8b B8 benchmark (license accepted by the owner on 2026-12-18).

SYRA Research Dataset License v1.0: academic research, evaluation and benchmarking only; no
re-upload, mirror or redistribution. Data stays in ``AI_DATA_DIR/speech-syra/`` (outside git, never
on Drive). Only aggregates are published, with the attribution
"SYRA — Syrian Arabic Speech Dataset for ASR & TTS" (Overtech/syrian-arabic-speech-dataset).

Commands (speech-bench venv):
  meta     read the metadata columns of every shard (no audio) -> meta/shard-XXXXX.jsonl
  shards   download only the shards that hold the selected subset rows
"""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path
from typing import Any

REPO = "Overtech/syrian-arabic-speech-dataset"
REVISION = "caefe540a784514f11677093075894cb8e79f298"
N_SHARDS = 26
META_COLUMNS = ["id", "duration", "speaker_id", "source"]


def shard_name(index: int) -> str:
    return f"data/train-{index:05d}-of-{N_SHARDS:05d}.parquet"


def _retry(fn: Any, attempts: int = 8) -> Any:
    for attempt in range(attempts):
        try:
            return fn()
        except Exception:
            if attempt == attempts - 1:
                raise
            time.sleep(min(60, 2**attempt))
    return None


def fetch_meta(data_dir: Path) -> None:
    import pyarrow.parquet as pq
    from huggingface_hub import HfFileSystem

    out_dir = data_dir / "meta"
    out_dir.mkdir(parents=True, exist_ok=True)
    fs = HfFileSystem()
    for index in range(N_SHARDS):
        out = out_dir / f"shard-{index:05d}.jsonl"
        if out.exists():
            continue

        def read(i: int = index) -> list[dict[str, Any]]:
            with fs.open(f"datasets/{REPO}@{REVISION}/{shard_name(i)}", "rb") as handle:
                table = pq.ParquetFile(handle).read(columns=META_COLUMNS)
            return list(table.to_pylist())

        rows = _retry(read)
        tmp = out.with_suffix(".tmp")
        with tmp.open("w", encoding="utf-8") as handle:
            for row in rows:
                row["shard"] = index
                handle.write(json.dumps(row, ensure_ascii=False) + "\n")
        tmp.replace(out)


def fetch_shards(data_dir: Path, indices: list[int]) -> None:
    from huggingface_hub import hf_hub_download

    target = data_dir / "shards"
    for index in indices:
        _retry(
            lambda i=index: hf_hub_download(
                repo_id=REPO,
                repo_type="dataset",
                filename=shard_name(i),
                revision=REVISION,
                local_dir=str(target),
            )
        )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["meta", "shards"])
    parser.add_argument("indices", nargs="*", type=int)
    default_dir = Path(os.environ.get("AI_DATA_DIR", str(Path.home() / "istigaba-ai-data")))
    parser.add_argument("--data-dir", default=str(default_dir / "speech-syra"))
    args = parser.parse_args()
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    data_dir = Path(args.data_dir)
    if args.command == "meta":
        fetch_meta(data_dir)
    else:
        fetch_shards(data_dir, args.indices)


if __name__ == "__main__":
    main()

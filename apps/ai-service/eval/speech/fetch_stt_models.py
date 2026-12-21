"""Fetch the pinned faster-whisper weights for the S8b B8 benchmark (G-DL, owner 2026-12-18).

Run with the speech-bench venv. Weights go to ``AI_MODELS_DIR/stt/<name>@<revision>/`` with a
``manifest.json`` (source repo, revision, license, SHA-256 per file). Never into git.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from datetime import UTC, datetime
from pathlib import Path

# License verified on the Hugging Face model card / API on 2026-12-18 (all MIT).
MODELS: dict[str, dict[str, str]] = {
    "large-v3-turbo": {
        "repo": "dropbox-dash/faster-whisper-large-v3-turbo",  # was mobiuslabsgmbh/... (redirect)
        "revision": "0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf",
        "license": "mit",
    },
    "large-v3": {
        "repo": "Systran/faster-whisper-large-v3",
        "revision": "edaa852ec7e145841d8ffdb056a99866b5f0a478",
        "license": "mit",
    },
    "medium": {
        "repo": "Systran/faster-whisper-medium",
        "revision": "08e178d48790749d25932bbc082711ddcfdfbc4f",
        "license": "mit",
    },
}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(name: str, models_dir: Path) -> Path:
    from huggingface_hub import snapshot_download

    spec = MODELS[name]
    target = models_dir / "stt" / f"faster-whisper-{name}@{spec['revision'][:12]}"
    target.mkdir(parents=True, exist_ok=True)
    snapshot_download(repo_id=spec["repo"], revision=spec["revision"], local_dir=str(target))
    files = {
        p.relative_to(target).as_posix(): sha256_file(p)
        for p in sorted(target.rglob("*"))
        if p.is_file() and ".cache" not in p.parts and p.name != "manifest.json"
    }
    manifest = {
        "name": f"faster-whisper-{name}",
        "source_repo": spec["repo"],
        "revision": spec["revision"],
        "license": spec["license"],
        "fetched_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "sha256": files,
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return target


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("names", nargs="+", choices=sorted(MODELS))
    default_dir = os.environ.get("AI_MODELS_DIR", str(Path.home() / "istigaba-models"))
    parser.add_argument("--models-dir", default=default_dir)
    args = parser.parse_args()
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    for name in args.names:
        path = fetch(name, Path(args.models_dir))
        print(f"{name}: {path}")  # noqa: T201 - CLI output, no data


if __name__ == "__main__":
    main()

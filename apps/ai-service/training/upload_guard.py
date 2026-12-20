"""Drive upload guard (S8b-synth §6, §14.6): run locally before every manual upload to Drive.

Only ``train/kept.jsonl``, ``dev/kept.jsonl`` and ``configs/*.json|*.yaml`` may pass. Restricted
folders (test, supplementary), secret-looking files and any file whose bytes equal a restricted
file are refused. The result lists exactly what may be uploaded, with sizes and SHA-256.
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Sequence
from pathlib import Path, PurePosixPath
from typing import Any

ALLOWED = (
    re.compile(r"^train/kept\.jsonl$"),
    re.compile(r"^dev/kept\.jsonl$"),
    re.compile(r"^configs/[A-Za-z0-9_.-]+\.(json|ya?ml)$"),
)
SECRET = re.compile(
    r"(^\.env)|(token)|(secret)|(credential)|(password)|(\.key$)|(\.pem$)|(^id_rsa)|(^id_ed25519)",
    re.IGNORECASE,
)
RESTRICTED_MARK = "restricted"


class UploadRefusedError(ValueError):
    """A requested path may not leave this machine."""


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _restricted_hashes(root: Path) -> set[str]:
    return {
        _sha256(p)
        for folder in root.iterdir()
        if folder.is_dir() and RESTRICTED_MARK in folder.name
        for p in folder.rglob("*")
        if p.is_file()
    }


def plan_upload(root: Path, requested: Sequence[str]) -> dict[str, Any]:
    root = root.resolve()
    restricted = _restricted_hashes(root)
    files: list[dict[str, Any]] = []
    for raw in requested:
        rel = PurePosixPath(raw.replace("\\", "/"))
        text = rel.as_posix()
        if rel.is_absolute() or ".." in rel.parts:
            raise UploadRefusedError(f"outside the data root: {text}")
        if any(RESTRICTED_MARK in part for part in rel.parts):
            raise UploadRefusedError(f"restricted folder: {text}")
        if SECRET.search(rel.name):
            raise UploadRefusedError(f"secret-like file: {text}")
        if not any(pattern.match(text) for pattern in ALLOWED):
            raise UploadRefusedError(f"not on the allowlist: {text}")
        path = (root / rel).resolve()
        if root not in path.parents or not path.is_file():
            raise UploadRefusedError(f"missing or outside the data root: {text}")
        digest = _sha256(path)
        if digest in restricted:
            raise UploadRefusedError(f"same content as a restricted file: {text}")
        files.append({"path": text, "size": path.stat().st_size, "sha256": digest})
    return {"root": str(root), "files": files}


def main() -> None:
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Check files before a manual Drive upload.")
    parser.add_argument("root", help="the syr-synth-v1 data root")
    parser.add_argument("paths", nargs="+", help="relative paths, e.g. train/kept.jsonl")
    args = parser.parse_args()
    plan = plan_upload(Path(args.root), args.paths)
    print(json.dumps(plan, indent=2))  # noqa: T201 - paths, sizes and hashes only


if __name__ == "__main__":
    main()

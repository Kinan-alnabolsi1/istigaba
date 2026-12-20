"""Model registry (S8 plan §3.1).

Layout: AI_MODELS_DIR/{stt,nlp}/<name>@<version>/manifest.json.

A model is loaded once at startup, and only after every file listed in its manifest matches
its SHA-256.
Nothing is downloaded at runtime.
"""

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

from app.services.interfaces import Thresholds

MANIFEST = "manifest.json"


class RegistryError(Exception):
    """The model directory or its manifest is unusable; the model is not loaded."""


@dataclass(frozen=True)
class Manifest:
    name: str
    version: str
    source_repo: str
    source_revision: str
    dataset_version: str | None
    files: dict[str, str]
    thresholds: Thresholds | None


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _str(data: dict[str, object], key: str) -> str:
    value = data.get(key)
    if not isinstance(value, str) or not value:
        raise RegistryError(f"manifest field {key} is missing")
    return value


def _thresholds(data: object) -> Thresholds | None:
    if data is None:
        return None
    if not isinstance(data, dict):
        raise RegistryError("manifest thresholds must be an object")
    type_t, severity_t = data.get("type"), data.get("severity")
    if not isinstance(type_t, int | float) or not isinstance(severity_t, int | float):
        raise RegistryError("manifest thresholds are incomplete")
    critical = data.get("critical")
    if "critical" in data and (
        isinstance(critical, bool)
        or not isinstance(critical, int | float)
        or not 0 < critical <= severity_t <= 1
    ):
        raise RegistryError("manifest critical threshold is invalid")
    return Thresholds(type=float(type_t), severity=float(severity_t), critical=critical)


def load_manifest(model_dir: Path) -> Manifest:
    path = model_dir / MANIFEST
    if not path.is_file():
        raise RegistryError("manifest.json is missing")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RegistryError("manifest.json is unreadable") from error
    if not isinstance(data, dict):
        raise RegistryError("manifest.json must be an object")

    # B8 download manifests predate the nested service manifest shape.
    if "source" not in data and "sha256" in data:
        data["source"] = {"repo": data.get("source_repo"), "revision": data.get("revision")}
        data["files"] = data["sha256"]
        data["version"] = model_dir.name
    source = data.get("source")
    files = data.get("files")
    if not isinstance(source, dict) or not isinstance(files, dict) or not files:
        raise RegistryError("manifest source or files are missing")

    root = model_dir.resolve()
    checked: dict[str, str] = {}
    for name, expected in files.items():
        if not isinstance(name, str) or not isinstance(expected, str):
            raise RegistryError("manifest files must map names to SHA-256 digests")
        target = (model_dir / name).resolve()
        if not target.is_relative_to(root):
            raise RegistryError("manifest lists a file outside the model directory")
        if not target.is_file() or _sha256(target) != expected.lower():
            raise RegistryError("model file checksum mismatch")
        checked[name] = expected.lower()

    dataset = data.get("dataset_version")
    return Manifest(
        name=_str(data, "name"),
        version=_str(data, "version"),
        source_repo=_str(source, "repo"),
        source_revision=_str(source, "revision"),
        dataset_version=dataset if isinstance(dataset, str) else None,
        files=checked,
        thresholds=_thresholds(data.get("thresholds")),
    )

"""Single authorized offline S8 classification run. No user-supplied paths or text output."""

import argparse
import hashlib
import importlib.metadata
import json
import logging
import os
import platform
import shutil
import subprocess
import sys
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.api.routes.extract import _response
from app.core.config import Settings
from app.services.incident_onnx import OnnxIncidentExtractor, load_extractor
from eval.dev import digest
from eval.scoring import Sample, aggregate, tokens

SERVICE = Path(__file__).resolve().parents[1]
REPO = SERVICE.parents[1]
DOCS = REPO / "docs/ai-service"
DRAFT = DOCS / "gp7-attempt2.draft.json"
PLAN = DOCS / "test-plan.md"
LOCK = DOCS / "gp7-attempt2.freeze.json"
LOG = DOCS / "gp7-runs.json"
REPORT = DOCS / "gp7-syr-synth-v1-run-1.json"
TAG = "s8b-gp7-syr-synth-v1-mix-a2"
DATA = Path.home() / "istigaba-ai-data" / "syr-synth-v1"
MODELS = Path.home() / "istigaba-models"
MARKER = DATA.parent / "gp7" / "syr-synth-v1-run-1.json"
PARTITION = "abc54fc564bfde84db239ffb04b85d379fd25137582112edc93e1257f59039ee"
SPLITS = {
    "train": (2026121803, 3000, "47fafd383852a811838e68090416f2ce291f21fcf00605a7ae0c9771efbcd0c8"),
    "dev": (2026121802, 500, "a5db5a26327fa04334fec7efc1560cb8aa3aeeedc7badcc3c5f59626fe5b7bf9"),
    "test": (2026121801, 600, "93bc02bff667794502cbf1b6b1ba543bf7f055dcc01be97c46740c7b09435fe2"),
}
VARIANTS = {
    "train": {*range(1, 8), *range(17, 22)},
    "dev": set(range(13, 17)),
    "test": set(range(8, 13)),
}
Row = dict[str, Any]


def require(ok: bool, code: str) -> None:
    if not ok:
        raise ValueError(code)


def checked_bytes(path: Path, expected: str) -> bytes:
    raw = path.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == expected, "integrity")
    return raw


def check_budget(prior: int, number: int) -> None:
    require(0 <= prior < 3 and number == prior + 1 == 1, "budget")


def exclusive(path: Path, obj: Row) -> None:
    content = json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    with path.open("x", encoding="utf8", newline="\n") as f:
        f.write(content)
        f.flush()
        os.fsync(f.fileno())


def reserve(path: Path, checks: Row | None = None) -> None:
    path.parent.mkdir(exist_ok=True)
    exclusive(
        path,
        {"reserved_utc": datetime.now(UTC).isoformat(), "tag": TAG, "run": 1, "checks": checks},
    )


def check_identity(rows: list[Row], split: str, partition: Row, seen: set[str]) -> None:
    for row in rows:
        gov = row["governorate"]
        place = row["place"]
        require(
            row["split"] == split
            and row["card_id"] not in seen
            and row["variant"] in {f"V{v:02}" for v in VARIANTS[split]}
            and (not place or place in partition["places"][gov][split])
            and (split == "test" or row["persona"]["role"] not in partition["test_only_roles"]),
            "isolation",
        )
        seen.add(row["card_id"])


def check_duplicates(current: list[str], prior: list[str]) -> None:
    known = [set(tokens(t, fold=True)) for t in prior]
    raw = set(prior)
    for text in current:
        a = set(tokens(text, fold=True))
        require(bool(a) and text not in raw, "exact overlap")
        for b in known:
            if 5 * min(len(a), len(b)) < 4 * max(len(a), len(b)):
                continue
            # Jaccard >= 4/5 iff 9 times intersection >= 4 times the summed sizes.
            require(9 * len(a & b) < 4 * (len(a) + len(b)), "near overlap")
        known.append(a)
        raw.add(text)


def check_selection(summary: Row, split: str, size: int, counts: dict[str, int]) -> None:
    approved = {"escalated:health_hazard": 1} if split == "dev" else {}
    require(
        summary["items"] == size
        and summary["by_type"] == counts
        and summary["shortfalls"] == approved
        and summary.get("accepted_shortfalls_owner", {}) == approved,
        "selection",
    )


def load_split(split: str, ds: Row) -> list[Row]:
    seed, n, key = SPLITS[split]
    metadata = json.loads(checked_bytes(DATA / "manifests" / f"{split}.manifest.json", key))
    require(
        metadata["seed"] == seed
        and metadata["split"] == split
        and metadata["partition_sha256"] == PARTITION,
        "seed",
    )
    folder = DATA / ("test-restricted" if split == "test" else split)
    expected = metadata["split_manifest_sha256"]
    if split == "test":
        require(expected == ds["expected_split_manifest_sha256"], "split manifest")
        expected_data = ds["expected_test_sha256"]
    else:
        expected_data = ds["verified_unrestricted_sha256"][split]
    index = checked_bytes(folder / "MANIFEST.sha256", expected).decode().splitlines()
    require(
        len(index) == metadata["files"] and f"{expected_data}  kept.jsonl" in index, "inventory"
    )
    require(expected_data == metadata["kept_sha256"], "split hash")
    inventory = {line[66:]: line[:64] for line in index}
    selected = "report/selection.json"
    check_selection(
        json.loads(checked_bytes(folder / selected, inventory[selected])),
        split,
        n,
        metadata["final_by_type"],
    )
    rows = [
        json.loads(line)
        for line in checked_bytes(folder / "kept.jsonl", expected_data).splitlines()
        if line.strip()
    ]
    require(len(rows) == n == metadata["final"], "composition")
    for field in ("governorate", "type", "severity"):
        require(Counter(r[field] for r in rows) == metadata["final_by_" + field], "composition")
    require(
        all(r["rubric"] == "v0.5" and r["keep"] is True and r["synthetic"] is True for r in rows),
        "rubric",
    )
    return rows


def integrity(ds: Row) -> tuple[list[Row], Row]:
    partition = json.loads(checked_bytes(DATA / "partition.json", PARTITION))
    require(partition["seed"] == 2026121800, "partition")
    for group in partition["places"].values():
        require(
            not set(group["test"]).intersection(group["train"] + group["dev"]), "place isolation"
        )
    seen: set[str] = set()
    prior: list[str] = []
    for split in ("train", "dev"):
        rows = load_split(split, ds)
        check_identity(rows, split, partition, seen)
        prior.extend(r["text"] for r in rows)
    test = load_split("test", ds)
    check_identity(test, "test", partition, seen)
    check_duplicates([r["text"] for r in test], prior)
    hard = Counter(tag for r in test for tag in set(r["hard_tags"]))
    require(
        set(hard)
        <= {
            "negation",
            "past_event",
            "ambiguity",
            "missing_info",
            "spelling_variants",
            "two_incidents",
        },
        "tags",
    )
    return test, {
        "hard_tag_counts": dict(sorted(hard.items())),
        "hard_items": sum(bool(r["hard_tags"]) for r in test),
        "split_hashes_and_counts": True,
        "seed_variant_role_place_id_isolation": True,
        "exact_or_near_duplicates": 0,
    }


def score(rows: list[Row], engine: OnnxIncidentExtractor, gazetteer: set[str]) -> Row:
    results = []
    try:
        for r in rows:
            require(0 < engine.window_count(r["text"]) <= 48, "window count")
            response = _response(engine.extract(r["text"]), engine)
            require(response.nlp_model_version == engine.version, "version")
            results.append(
                Sample(
                    r["governorate"],
                    r["type"],
                    response.type.label,
                    r["severity"],
                    response.severity.label,
                    r.get("location_span") or None,
                    response.location_text,
                )
            )
        return aggregate(results, gazetteer)
    except Exception:
        raise ValueError("inference failed") from None


def git(*args: str) -> str:
    executable = shutil.which("git")
    if executable is None:
        raise ValueError("git unavailable")
    # Only read-only Git commands with fixed arguments or Git's resolved object ID.
    return subprocess.run(  # noqa: S603
        [executable, *args], cwd=REPO, check=True, capture_output=True, text=True
    ).stdout.strip()


def verify_freeze() -> Row:
    require(git("cat-file", "-t", f"refs/tags/{TAG}") == "tag", "missing tag")
    annotation = git("tag", "--list", TAG, "--format=%(contents)")
    require(annotation == f"GP-7 Attempt 2 SHA-256 {digest(LOCK)}", "freeze digest")
    lock: Row = json.loads(LOCK.read_bytes())
    commit = git("rev-parse", TAG + "^{commit}")
    require(
        lock["code_commit"] == commit and lock["tag"] == TAG and lock["authorized_runs"] == 1,
        "freeze",
    )
    require(
        not git(
            "diff",
            "--name-only",
            commit,
            "--",
            "apps/ai-service",
            "docs/ai-service/test-plan.md",
            "docs/ai-service/gp7-attempt2.draft.json",
        ),
        "source drift",
    )
    require(
        not git(
            "status",
            "--porcelain",
            "--",
            "apps/ai-service/app",
            ":(glob)apps/ai-service/eval/*.py",
            "apps/ai-service/training",
            "docs/ai-service/gp7*",
            "docs/ai-service/test-plan.md",
        ),
        "uncommitted evaluation files",
    )
    require(
        lock["plan_sha256"] == digest(PLAN)
        and lock["draft_sha256"] == digest(DRAFT)
        and lock["ledger_sha256"] == digest(LOG),
        "protocol drift",
    )
    for name, sha in lock["evaluation_files_sha256"].items():
        require(digest(SERVICE / name) == sha, "code drift")
    check_budget(len(json.loads(LOG.read_bytes())["runs"]), lock["run_number"])
    require(not REPORT.exists() and not MARKER.exists(), "already reserved")
    return lock


def candidate(draft: Row) -> tuple[OnnxIncidentExtractor, set[str]]:
    runtime = draft["preparation_only"]["runtime"]
    require(platform.python_version() == runtime["python"], "python version")
    for k, v in runtime.items():
        if k not in ("python", "provider"):
            require(importlib.metadata.version(k) == v, "package version")
    for file, h in draft["preparation_only"]["working_files_sha256_lf"].items():
        require(
            hashlib.sha256((SERVICE / file).read_bytes().replace(b"\r\n", b"\n")).hexdigest() == h,
            "candidate source",
        )
    c = draft["candidate"]
    version = c["version"]
    folder = MODELS / "nlp" / f"istigaba-incident@{version}"
    manifest = json.loads(checked_bytes(folder / "manifest.json", c["manifest_sha256"]))
    require(
        manifest["files"] == c["files_sha256"] and manifest["thresholds"] == c["thresholds"],
        "model metadata",
    )
    for file, h in draft["normalization"]["comparison_tools_sha256"].items():
        require(digest(DATA / "tools/tools" / file) == h, "tools")
    gaz = json.loads((DATA / "tools/tools/gazetteer.json").read_bytes())
    names = {" ".join(tokens(name)) for entries in gaz["places"].values() for name, _ in entries}
    settings = Settings(
        models_dir=MODELS, model_version=version, extraction_enabled=True, stt_enabled=False
    )
    engine = load_extractor(settings)
    if not isinstance(engine, OnnxIncidentExtractor) or engine.session.get_providers() != [
        runtime["provider"]
    ]:
        raise ValueError("model unavailable")
    return engine, names


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-once", action="store_true", required=True)
    parser.parse_args()
    logging.disable(logging.CRITICAL)
    stage = "freeze"
    try:
        lock = verify_freeze()
        draft = json.loads(DRAFT.read_bytes())
        stage = "candidate"
        engine, names = candidate(draft)
        stage = "integrity and isolation"
        rows, checks = integrity(draft["dataset"])
        stage = "reservation"
        reserve(MARKER, checks)
        stage = "scoring"
        result = score(rows, engine, names)
        require(result["type"]["n"] == 600 and result["severity"]["n"] == 540, "incomplete")
        stage = "report"
        exclusive(
            REPORT,
            {
                "run": 1,
                "custodian": "Codex",
                "utc": datetime.now(UTC).isoformat(),
                "code_commit": lock["code_commit"],
                "tag": TAG,
                "freeze_sha256": digest(LOCK),
                "candidate_manifest_sha256": draft["candidate"]["manifest_sha256"],
                "test_sha256": draft["dataset"]["expected_test_sha256"],
                "plan_sha256": digest(PLAN),
                "checks": checks,
                "metrics": result,
            },
        )
    except (Exception, KeyboardInterrupt):
        sys.exit(f"GP-7 stopped at {stage}. Check reservation status. No automatic retry.")


if __name__ == "__main__":
    main()

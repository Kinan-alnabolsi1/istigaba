"""One bounded local SYRA development diagnostic. No emergency labels or gold inputs."""

import hashlib
import json
import os
import re
import secrets
import sys
import unicodedata
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from typing import Any

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import app
from app.services.whisper import MODEL
from eval.speech.bench import MODELS, SYRA, bench_clips, read_jsonl
from eval.speech.normalize import normalize_text
from eval.speech.stats import latency_summary
from eval.speech.wer import corpus_cer, corpus_wer

type Row = dict[str, Any]
type Fields = tuple[str | None, str | None, str | None]
POOL = SYRA / "subsets"
REPORT = SYRA.parent / "s8-local-paired-v1.json"
VERSION = "s8b-camelbert-mix-v1-critical-dev"
MANIFEST = "d3128971d7834adef15d4eacc76a9df65c0fce25f1b8a0f4cba1fbeb7436a1fc"


def select(rows: list[Row], used: list[Row]) -> list[Row]:
    excluded = {i for row in used for i in [row["id"], *row.get("parts", [])]}
    if len({r["id"] for r in rows}) != len(rows) or any(
        r["shard"] not in {2, 3} or not re.fullmatch(r"[A-Za-z0-9_-]+", r["id"]) for r in rows
    ):
        raise ValueError("invalid dev pool")
    eligible = sorted(
        (r for r in rows if r["id"] not in excluded),
        key=lambda r: hashlib.sha256(("s8-pair-v1/" + r["id"]).encode()).digest(),
    )
    sample = []
    for low, high in [(4, 9), (12, 18), (24, 34)]:
        group = [r for r in eligible if low <= r["duration"] <= high]
        if len(group) < 5:
            raise ValueError("insufficient clips")
        if low == 4:
            integration = group[4]
        sample.extend(group[:4])
    return [*sample, integration]


def local_rows() -> list[Row]:
    for name, sha in [
        ("dev.jsonl", "846e3a4e639b9374dd379aaf07c69aa0245acc99aae3570afb7cdf08c1c19ff1"),
        ("dev-concat60.jsonl", "f7add9447b5f62e3c35c9499134e316327c56dcfa8f5846332568b309d57a8af"),
    ]:
        if hashlib.sha256((POOL / name).read_bytes()).hexdigest() != sha:
            raise ValueError("dev manifest changed")
    used = bench_clips()
    if len(used) != 24:
        raise ValueError("unexpected benchmark inventory")
    return select(read_jsonl(POOL / "dev.jsonl"), used)


def compare(pairs: list[tuple[Fields, Fields | None]]) -> Row:
    result = {}
    for i, key in enumerate(("type", "severity", "location")):
        shown = [(a[i], b[i]) for a, b in pairs if b is not None]
        result[key] = {
            "equal": sum(x == y for x, y in shown),
            "both_null": sum(x is None and y is None for x, y in shown),
            "both_shown": sum(x is not None and y is not None for x, y in shown),
        }
    return result


def extract(client: TestClient, text: str) -> Fields:
    # Mirror Laravel SourceText cleanup before inference. No WER folding here.
    clean = " ".join(
        "".join(
            c for c in text if c.isspace() or unicodedata.category(c) not in {"Cc", "Cf"}
        ).split()
    )
    response = client.post("/extract", json={"text": clean})
    if response.status_code != 200 or response.json()["nlp_model_version"] != VERSION:
        raise ValueError("extraction unavailable")
    data = response.json()
    return data["type"]["label"], data["severity"]["label"], data["location_text"]


def measure(client: TestClient, rows: list[Row]) -> Row:
    refs, hyps, voice, text, duration = [], [], [], [], []
    pairs: list[tuple[Fields, Fields | None]] = []
    fingerprint = hashlib.sha256()
    for row in rows:
        folder = POOL / "dev-audio"
        audio = (folder / (row["id"] + ".wav")).read_bytes()
        ref = (folder / (row["id"] + ".txt")).read_text(encoding="utf-8")
        for part in (audio, ref.encode()):
            fingerprint.update(hashlib.sha256(part).digest())
        duration.append(row["duration"])
        start = perf_counter()
        response = client.post("/transcribe", files={"audio": ("voice.wav", audio, "audio/wav")})
        hyp = ""
        if response.status_code == 200 and response.json()["stt_model_version"] == MODEL:
            hyp = response.json()["text"]
        elif response.status_code != 422 or response.json().get("code") != "no_speech":
            raise ValueError("transcription unavailable")
        heard = extract(client, hyp) if hyp else None
        voice.append(perf_counter() - start)
        start = perf_counter()
        pairs.append((extract(client, ref), heard))
        text.append(perf_counter() - start)
        refs.append(normalize_text(ref))
        hyps.append(normalize_text(hyp))
    text_stats = latency_summary(text, duration)
    del text_stats["rtf"]
    return {
        "scope": "SYRA dev diagnostic only",
        "sample_sha256": fingerprint.hexdigest(),
        "nlp": VERSION,
        "stt": MODEL,
        "clips": len(rows),
        "seconds": sum(duration),
        "no_speech": sum(b is None for _, b in pairs),
        "wer": corpus_wer(refs, hyps),
        "cer": corpus_cer(refs, hyps),
        "agreement": compare(pairs),
        "voice": latency_summary(voice, duration),
        "reference_text": text_stats,
    }


def main() -> None:
    if REPORT.exists():
        raise ValueError("report already exists")
    candidate = MODELS / "nlp" / f"istigaba-incident@{VERSION}" / "manifest.json"
    if hashlib.sha256(candidate.read_bytes()).hexdigest() != MANIFEST:
        raise ValueError("unexpected model")
    rows = local_rows()[:12]
    key = secrets.token_urlsafe(32)
    with TemporaryDirectory() as temp:
        Settings.model_config["env_file"] = None
        os.environ.update(
            AI_INTERNAL_KEY=key,
            AI_STT_ENABLED="true",
            AI_STT_DEVICE="cuda",
            AI_EXTRACTION_ENABLED="true",
            AI_MODEL_VERSION=VERSION,
            AI_MODELS_DIR=str(MODELS),
            AI_AUDIO_TMP_DIR=temp,
        )
        get_settings.cache_clear()
        with TestClient(app, headers={"X-Internal-Key": key}) as client:
            report = measure(client, rows)
        if any(Path(temp).iterdir()):
            raise ValueError("audio cleanup failed")
    with REPORT.open("x", encoding="utf-8") as output:
        json.dump(report, output, indent=2)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("Local diagnostic stopped. No example details disclosed.")
